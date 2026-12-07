import { isDeepStrictEqual } from 'node:util';
import { approvedBootstrapHandoff, recheckBootstrapSource } from '../bootstrap';
import { isWellFormedText, makeIdentity, parseIdentity } from '../contracts/identities';
import type { ProjectContext } from '../contracts/snapshot';
import { validateDatabaseIntegrity } from '../database/integrity';
import { mergeGraphDocuments } from '../graph/merge';
import { buildNodeIndex, type NodeObservation } from '../graph/nodes';
import { validateGraphReferences } from '../graph/validation';
import { InfrastructureError } from '../infrastructure/errors';
import { MAX_FILE_BYTES } from '../infrastructure/filesystem';
import { canonicalJson } from '../infrastructure/yaml';
import { OperationBudget } from '../resources/budget';
import { calculateSourceCoverage, validateSourceCoverageForPersistence } from '../source/coverage';
import { validateSourceSnapshotForPersistence } from '../source/snapshot';
import { validateSourceInventoryForPersistence } from '../source/state-validation';
import { validateGraphDocument, validateKnowledgeRecord } from '../validation/validator';
import type { RecoveryPlan } from './contracts';
import { invalid, limit } from './intake';
import { bootstrapPlan, checkLock, cleanup, exactImage, framework, images, manifestBytes, publishState,
  slotLayout, stateFor, targetLayout, type ReadyLease } from './journal';
import { localIdentity, sameIdentity, uncertain } from './observation';
import { BOOTSTRAP_DIRECTORIES, HARNESS, INVENTORY, LOCK, PLAN, SNAPSHOT, STATE, STAGING, managedArtifact } from './paths';
import { INDEX, NEW, NEXT, OLD, RECOVERY_LOCK, TransactionBudget, TransactionFiles, decodeYaml, slot } from './transaction-fs';
import { readBootstrapLease, type SyncLock } from './index';

type Handoff = ReturnType<typeof approvedBootstrapHandoff>;
type Directory = RecoveryPlan['directories'][number];
const virtualIdentity = {dev: '1', ino: '1'};

export interface BootstrapApplyResult {
  transaction_id: string;
  approval_fingerprint: string;
  plan_hash: string;
  project_context: ProjectContext;
  counts: Handoff['counts'];
  phase: 'completed';
  outcome: 'committed';
  baselineAccepted: true;
  synced: false;
  status: 'pending';
}

function directoryIdentity(stamps: Handoff['exactStamps'], path: string) {
  const prior = stamps[path];
  return prior ? {dev: String(prior[0]), ino: String(prior[1])} : null;
}

/** Performs shape, exact image and journal admission before taking the lease. */
export function bootstrapProposal(handoff: Handoff, budget: TransactionBudget) {
  const approved = handoff.plan;
  const artifacts = new Map<string, Buffer>();
  const entries: RecoveryPlan['entries'] = [];
  let total = 0;
  for (const artifact of approved.artifacts) {
    if (artifact.content.length > MAX_FILE_BYTES || artifact.sizeBytes > MAX_FILE_BYTES) return limit('Bootstrap artifact bytes.');
    const size = Buffer.byteLength(artifact.content);
    if (size > MAX_FILE_BYTES || (total += size) > 24 * MAX_FILE_BYTES) return limit('Bootstrap artifact bytes.');
    if (size !== artifact.sizeBytes || !isWellFormedText(artifact.content) || artifacts.has(artifact.path)) return invalid();
    const bytes = Buffer.from(artifact.content);
    if (budget.hash(bytes) !== artifact.sha256) return invalid();
    artifacts.set(artifact.path, bytes);
    entries.push({path: artifact.path, before: null, after: {sha256: artifact.sha256, size_bytes: size}});
  }
  entries.sort((a, b) => a.path === b.path ? 0 : a.path === SNAPSHOT ? 1 : b.path === SNAPSHOT || a.path < b.path ? -1 : 1);
  const template = {
    schema_version: 1, transaction_id: '0'.repeat(32), mode: 'bootstrap',
    root_identity: {dev: String(handoff.exactIdentity.dev), ino: String(handoff.exactIdentity.ino)},
    project_context: approved.projectContext, config_hash: approved.configHash, scope_fingerprint: approved.scopeFingerprint,
    inventory_hash: approved.inventoryHash, approval_fingerprint: approved.fingerprint, approval_reason: approved.decision.reason,
    directories: BOOTSTRAP_DIRECTORIES.map(path => ({
      path, before_identity: directoryIdentity(handoff.exactStamps, path) ?? (path === HARNESS ? virtualIdentity : null),
    })),
    entries, acceptance_last: SNAPSHOT,
  };
  const plan = bootstrapPlan(template);
  manifestBytes(plan, !handoff.exactStamps[HARNESS]);
  verifyBootstrapArtifacts(plan, artifacts);
  return {handoff, artifacts, template};
}

export function verifyBootstrapArtifacts(plan: RecoveryPlan, artifacts: ReadonlyMap<string, Buffer>) {
  return verifyManagedArtifacts(artifacts, plan).inventory;
}

/** Pure validation of a complete managed image, including B-R01 declaration provenance. */
export function verifyManagedArtifacts(artifacts: ReadonlyMap<string, Buffer>,
    expected?: Pick<RecoveryPlan, 'project_context' | 'scope_fingerprint' | 'entries'>) {
  const budget = new OperationBudget('artifact.parse');
  const parse = (path: string) => decodeYaml(artifacts.get(path) ?? uncertain(), managedArtifact(path), budget);
  const inventory = validateSourceInventoryForPersistence(parse(INVENTORY));
  const snapshot = validateSourceSnapshotForPersistence(parse(SNAPSHOT));
  const coverage = validateSourceCoverageForPersistence(parse('.harness/coverage.yaml'));
  if ((expected && (!isDeepStrictEqual(snapshot.project_context, expected.project_context) ||
      inventory.scope_fingerprint !== expected.scope_fingerprint)) ||
      snapshot.scope_fingerprint !== inventory.scope_fingerprint ||
      !isDeepStrictEqual(canonicalJson(snapshot.scope), canonicalJson(inventory.scope))) return uncertain();
  const hashes = new Map(inventory.files.filter(file => file.read_status === 'hashed').map(file => [file.path, file.hash]));
  if (snapshot.files.some(file => hashes.get(file.path) !== file.hash) ||
      !isDeepStrictEqual(coverage, calculateSourceCoverage(inventory, snapshot.project_context, snapshot))) return uncertain();
  const structural = validateGraphDocument(parse('.harness/source-graph.yaml'), 'structural_analysis');
  const semantic = validateGraphDocument(parse('project-knowledge/graph/relationships.yaml'), 'semantic_review');
  const recordPaths = (expected ? expected.entries.map(entry => entry.path) : [...artifacts.keys()])
    .filter(path => path.startsWith('project-knowledge/') && path !== 'project-knowledge/graph/relationships.yaml');
  const records = recordPaths.map(path => ({path, record: validateKnowledgeRecord(parse(path))}));
  const observations = new Map<string, NodeObservation>();
  for (const edge of structural.edges) {
    if (edge.relation !== 'DECLARED_IN') continue;
    const {id, kind, path} = parseIdentity(edge.from);
    if ((kind !== 'symbol' && kind !== 'test') || path === undefined ||
        edge.to !== makeIdentity('source_file', path)) return uncertain();
    const source_hash = hashes.get(path) ?? uncertain();
    observations.set(id, {id, kind, source_hash});
  }
  const nodes = buildNodeIndex(records, inventory, [...observations.values()]);
  const sourceGraph = validateGraphReferences(structural, 'structural_analysis', nodes);
  const semanticGraph = validateGraphReferences(semantic, 'semantic_review', nodes);
  if (!sourceGraph.ok || !semanticGraph.ok || !validateDatabaseIntegrity(mergeGraphDocuments(sourceGraph.graph, semanticGraph.graph)).ok) return uncertain();
  return {inventory, snapshot, coverage, records, structural, semantic, nodes};
}

function matchesLegacy(legacy: number, exact: bigint): boolean {
  // An imprecise legacy observation never authorizes an identity comparison.
  return !Number.isSafeInteger(legacy) || BigInt(legacy) === exact;
}

function physicalLayout(fs: TransactionFiles, handoff: Handoff, lease: ReadyLease): Directory[] {
  if (lease.rootStat.dev !== handoff.exactIdentity.dev || lease.rootStat.ino !== handoff.exactIdentity.ino ||
      !matchesLegacy(handoff.identity.dev, lease.rootStat.dev) || !matchesLegacy(handoff.identity.ino, lease.rootStat.ino)) return uncertain();
  const harness = fs.fact(HARNESS);
  if (!harness || !sameIdentity(harness, lease.harnessStat)) return uncertain();
  const harnessNames = [...fs.names(HARNESS).values()].filter(name => HARNESS + '/' + name !== LOCK).sort();
  if ((!handoff.exactStamps[HARNESS] && !lease.createdHarness) ||
      !isDeepStrictEqual(harnessNames, handoff.harnessNames ?? [])) return uncertain();
  const result: Directory[] = [];
  for (const name of [...BOOTSTRAP_DIRECTORIES, STAGING]) {
    const before = handoff.exactStamps[name];
    const legacy = handoff.stamps[name];
    if (Boolean(before) !== Boolean(legacy)) return uncertain();
    const current = fs.fact(name);
    if (name !== HARNESS || before) {
      if (Boolean(before) !== Boolean(current)) return uncertain();
    }
    if (current) {
      if (current.dev !== lease.harnessStat.dev) return uncertain();
      if (before && (before[0] !== current.dev || before[1] !== current.ino ||
          !matchesLegacy(legacy[0], current.dev) || !matchesLegacy(legacy[1], current.ino) ||
          (name !== HARNESS && (before[2] !== current.mtimeNs || before[3] !== current.ctimeNs)))) return uncertain();
    }
    if (name !== STAGING) result.push({path: name, before_identity: current ? localIdentity(current) : null});
  }
  if (lease.rootStat.dev !== lease.harnessStat.dev) return uncertain();
  return result;
}

export async function publishBootstrap(proposal: ReturnType<typeof bootstrapProposal>, owner: SyncLock, budget: TransactionBudget,
    beginStaging: () => void): Promise<BootstrapApplyResult> {
  const lease = readBootstrapLease(owner, proposal);
  const fs = new TransactionFiles(proposal.handoff.root, budget);
  try { return await performBootstrap(proposal, fs, lease, beginStaging); }
  catch (error) {
    if (fs.has('') && fs.has(HARNESS)) await fs.guard();
    throw error;
  }
}

async function performBootstrap(proposal: ReturnType<typeof bootstrapProposal>, fs: TransactionFiles, lease: ReadyLease,
    beginStaging: () => void): Promise<BootstrapApplyResult> {
  const {handoff, artifacts, template} = proposal;
  const {budget} = fs;
  await framework(fs, lease.rootStat);
  const lock = await checkLock(fs, lease);
  if ([STATE, PLAN, NEXT, NEW, OLD, INDEX, RECOVERY_LOCK].some(name => fs.fact(name))) return uncertain();
  await targetLayout(fs, {...template, directories: []} as RecoveryPlan);
  if (template.entries.some(entry => fs.fact(entry.path))) return uncertain();
  const directories = physicalLayout(fs, handoff, lease);
  const plan = bootstrapPlan({...template, directories, transaction_id: lock.transaction_id, root_identity: lock.root_identity});
  await slotLayout(fs, plan);
  if (plan.entries.some((_, index) => fs.fact(slot(index)))) return uncertain();
  const manifest = manifestBytes(plan, !handoff.exactStamps[HARNESS]);
  const plan_hash = budget.hash(manifest);
  const fresh = async () => {
    // The source scanner counts each fixed excluded root directory once.
    const added = ['.harness', 'project-knowledge'].filter(name => !handoff.stamps[name] && fs.fact(name)).length;
    await recheckBootstrapSource(handoff.root, undefined, plan.config_hash, handoff.inventory,
      handoff.inventory.scope.include.length ? added : 0, () => fs.guard(), budget);
  };
  await fs.verify();
  await fresh();
  beginStaging();
  if (!fs.fact(STAGING)) await fs.mkdir(STAGING);
  await fs.create(PLAN, manifest);
  if (!isDeepStrictEqual(bootstrapPlan(decodeYaml(await fs.read(PLAN), 'recovery_metadata')), plan)) return uncertain();
  await fs.mkdir(NEW);
  for (const [index, entry] of plan.entries.entries()) await fs.create(slot(index), artifacts.get(entry.path)!, 'pair');
  await fs.verify();
  await images(fs, plan, null);
  let state = await publishState(fs, stateFor(plan, plan_hash, 'prepared'), null);
  await fresh();
  await fs.verify();
  const applying = stateFor(plan, plan_hash, 'applying');
  state = await publishState(fs, applying, state);
  await fresh();
  await fs.verify();
  if (!(await fs.read(PLAN)).equals(manifest) || !(await fs.read(STATE)).equals(state)) return uncertain();
  for (const directory of BOOTSTRAP_DIRECTORIES) if (!fs.fact(directory)) await fs.mkdir(directory);
  for (const [index, entry] of plan.entries.entries()) {
    if (entry.path === SNAPSHOT) {
      await fs.verify();
      const verified = await images(fs, plan, applying);
      if (verified.kinds.slice(0, -1).some(kind => kind !== 'published')) return uncertain();
      await fresh();
      if (!(await fs.read(PLAN)).equals(manifest) || !(await fs.read(STATE)).equals(state)) return uncertain();
    }
    await fs.link(slot(index), entry.path);
    await exactImage(fs, entry.path, entry.after!);
  }
  await fs.verify();
  const actual = await images(fs, plan, applying, true);
  if (actual.kinds.some(kind => kind !== 'published')) return uncertain();
  verifyBootstrapArtifacts(plan, actual.targets);
  await fresh();
  await fs.verify();
  const committed = stateFor(plan, plan_hash, 'completed', 'committed');
  state = await publishState(fs, committed, state);
  await cleanup(fs, plan);
  await images(fs, plan, committed);
  if (!(await fs.read(STATE)).equals(state)) return uncertain();
  await fresh();
  await fs.verify();
  return {
    transaction_id: lock.transaction_id, approval_fingerprint: plan.approval_fingerprint, plan_hash,
    project_context: plan.project_context, counts: handoff.counts, phase: 'completed', outcome: 'committed',
    baselineAccepted: true, synced: false, status: 'pending',
  };
}

export function bootstrapFailure(error: unknown): never {
  if (error instanceof InfrastructureError &&
      ['INVALID_CONTRACT', 'PREPARATION_CHANGED', 'INVALID_PROJECT_ROOT', 'SYNC_LIMIT', 'SYNC_LOCKED', 'RECOVERY_REQUIRED'].includes(error.code)) throw error;
  return uncertain();
}
