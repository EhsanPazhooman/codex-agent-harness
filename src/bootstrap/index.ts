import { activeCandidateBudget, assertCandidateBinding, hasCandidateWriter, operationBudget } from '../resources/transaction-admission';
import { candidatePhase } from '../sync/transaction-admission';
import { createCandidateEngine, type BootstrapCandidate } from './candidate';
import { isAbsolute, normalize, posix } from 'node:path';
import { lstat } from 'node:fs/promises';
import { isDeepStrictEqual, types } from 'node:util';
import { isKnownExotic } from '../context/exotic';
import { preflightContextInput } from '../context/preflight';
import { isWellFormedText } from '../contracts/identities';
import { validateProjectContext } from '../source/snapshot';
import { captureRoot, checkRoot, probeAbsence, type RootIdentity } from '../source/absence';
import { MAX_FILE_BYTES, readBytes } from '../infrastructure/filesystem';
import { hashBytes } from '../infrastructure/hashing';
import { graphResourceDiagnostic, validateGraphReferences } from '../graph/validation';
import { canonicalJson, parseYaml } from '../infrastructure/yaml';
import { validateConfig } from '../config/validation';
import { scanSourceInventory } from '../source/inventory';
import { validateSourceInventory, validateSourceInventoryForPersistence } from '../source/state-validation';
import { analyzeProjectStructure, buildAnalyzedGraph, type ProjectStructuralResult } from '../analyzers';
import { normalizeRelative, type ProjectRoot } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
import { ResourceLimitError } from '../resources/policy';
import { guardUpgradeMarker } from '../sync/observation';
import type { ProjectContext } from '../contracts/snapshot';
import type { SourceInventory } from '../contracts/source';
import type { GraphDocument } from '../contracts/relations';

export interface BootstrapOptions { configPath?: string }
export interface BootstrapPreparationReport {
 schema_version: 1; status: 'observed'; baselineAccepted: false; semanticReviewRequired: true; baselineState: 'not_checked';
 projectContext: ProjectContext; configHash: string; scopeFingerprint: string; inventory: SourceInventory;
 analysis: Omit<ProjectStructuralResult, 'edges'>; structuralGraph: GraphDocument;
 observationSummary: { eligibleCount: number; hashedCount: number; denominator: number | null; discoveryComplete: boolean; structuralCandidates: number; dependencyCandidates: number };
}
export interface BootstrapPreparation { report(): BootstrapPreparationReport }
const owners = new WeakMap<BootstrapPreparation, {
 root: ProjectRoot;
 identity: RootIdentity;
 exactIdentity: {dev: bigint; ino: bigint};
 candidatePolicy?: string;
 analysis: ProjectStructuralResult;
 report: BootstrapPreparationReport;
}>();
function invalid(): never { throw new InfrastructureError('INVALID_CONTRACT', 'Invalid bootstrap input.'); }
function change(): never { throw new InfrastructureError('PREPARATION_CHANGED', 'Project observation changed during preparation.'); }
function ownData(input: unknown, required: string[], optional: string[] = []): Record<string, unknown> {
 if (!input || typeof input !== 'object' || types.isProxy(input) || Array.isArray(input) || isKnownExotic(input)) return invalid();
 const fields: Record<string, unknown> = Object.create(null);
 const names = Object.getOwnPropertyNames(input);
 for (let i = 0; i < names.length; i++) {
  const key = names[i];
  if (!required.includes(key) && !optional.includes(key)) return invalid();
  const descriptor = Object.getOwnPropertyDescriptor(input, key)!;
  if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) return invalid();
  fields[key] = descriptor.value;
 }
 if (required.some(key => !Object.hasOwn(fields, key))) return invalid();
 return fields;
}
function pathText(value: unknown): string {
 if (typeof value !== 'string' || !value.length || value.length > 4096 ||
     Buffer.byteLength(value, 'utf8') > 4096 || !isWellFormedText(value) || value.includes('\0')) return invalid();
 return value;
}
function readProjectContext(input: unknown): ProjectContext {
 const fields = ownData(input, ['project_id', 'branch'], ['git_commit']);
 if (typeof fields.project_id !== 'string' ||
     (fields.branch !== null && typeof fields.branch !== 'string') ||
     (Object.hasOwn(fields, 'git_commit') && typeof fields.git_commit !== 'string')) return invalid();
 preflightContextInput(fields);
 return validateProjectContext(fields);
}
interface TransactionReadBudget {
 visit(): void;
 read(bytes: number): void;
 hash(bytes: Buffer): string;
}

async function configBytes(root: ProjectRoot, identity: RootIdentity | undefined, guard?: () => Promise<void>,
 budget?: TransactionReadBudget): Promise<Buffer> {
 const name = 'harness.yaml';
 const measured = !!activeCandidateBudget();
 try {
  return await readBytes(root, name, {kind: 'configuration'}, MAX_FILE_BYTES, budget ? 2000 : Infinity,
   budget ? () => budget.visit() : undefined, undefined, {
   maxBytes: MAX_FILE_BYTES + 1,
   onRead: bytes => { if (measured) budget?.read(bytes); },
   beforeContentRead: async () => {
    if (!measured) budget?.read(MAX_FILE_BYTES);
    if (identity) {
     try { await checkRoot(root, identity); } catch { change(); }
    }
    await guard?.();
   }
  });
 }
 catch (error) {
  if (!(error instanceof InfrastructureError) || error.code !== 'FILE_NOT_FOUND') throw error;
  if (!identity) throw new InfrastructureError('FILE_READ_FAILURE', 'Unable to confirm configuration availability.');
  // The reader also uses FILE_NOT_FOUND for an inaccessible parent.
  if (await probeAbsence(root, identity, {include: [name], exclude: []}, name)) {
   throw new InfrastructureError('MISSING_CONFIG', 'harness.yaml was not found.');
  }
  throw new InfrastructureError('FILE_READ_FAILURE', 'Unable to confirm configuration availability.');
 }
}
export async function prepareBootstrap(root:ProjectRoot, projectContext:unknown, options?:unknown):Promise<BootstrapPreparation> {
 // Shared validators iterate arrays. Reject unsafe inherited hooks before DTO intake.
 if (isKnownExotic([])) return invalid();
 const canonical = pathText(ownData(root, ['canonical']).canonical);
 if (!isAbsolute(canonical) || normalize(canonical) !== canonical) return invalid();
 const optionFields = options === undefined ? undefined : ownData(options, [], ['configPath']);
 const configPath = optionFields && Object.hasOwn(optionFields, 'configPath') ? pathText(optionFields.configPath) : undefined;
 if (configPath !== undefined) {
  try { normalizeRelative(configPath); } catch { return invalid(); }
  if (!['tsconfig.json', 'jsconfig.json'].includes(posix.basename(configPath)) ||
      configPath.split('/').some(part => part.toLowerCase() === 'node_modules')) return invalid();
 }
 const context = readProjectContext(projectContext);
 const captured = await captureRoot({canonical});
 const exactIdentity = await exactRoot(captured.root);
 const candidateBudget = activeCandidateBudget();
 if (hasCandidateWriter()) assertCandidateBinding(captured.root, context, exactIdentity);
 const guardUpgrade = guardUpgradeMarker(captured.root);
 async function ensureRoot(): Promise<void> {
  await guardUpgrade();
  try { await checkRoot(captured.root, captured.identity); await checkExactRoot(captured.root, exactIdentity); }
  catch { change(); }
 }
 async function observe<T>(operation: () => Promise<T>): Promise<T> {
  await ensureRoot();
  let result: T;
  try { result = await operation(); } catch (error) {
   await ensureRoot();
   throw error;
  }
  await ensureRoot();
  return result;
 }
 const readConfig = () => observe(() => configBytes(captured.root, captured.identity,
  () => checkExactRoot(captured.root, exactIdentity)));
 const bytes = await readConfig();
 let text:string; try { text=new TextDecoder('utf-8',{fatal:true}).decode(bytes); } catch { throw new InfrastructureError('INVALID_UTF8','File is not valid UTF-8.'); }
 const storage = operationBudget('artifact.validate');
 const config=validateConfig(parseYaml(text,{artifact:'configuration',budget:storage.child('artifact.parse')}));
 const configHash=hashBytes(bytes);
 const scan = () => observe(() => scanSourceInventory(captured.root, config.source, {}, candidateBudget));
 const firstScan = await candidatePhase('source.inventory.scan', scan);
 if (candidateBudget) {
  const minimumNodes = firstScan.files.reduce((sum, file) => sum + (file.read_status === 'hashed' ? 11 : 7), 1);
  candidateBudget.check('storage.inventory.parser_nodes', minimumNodes, 'lower_bound', 'NOT_PERSISTABLE',
   'Inventory exceeds the writer materialization envelope.');
 }
 const inventory = candidateBudget ? validateSourceInventory(firstScan, storage) : validateSourceInventoryForPersistence(firstScan, storage);
 const analysis = await candidatePhase('source.analyzer', () =>
  observe(() => analyzeProjectStructure(captured.root, inventory, configPath === undefined ? undefined : {configPath})));
 if (analysis.files.some(file => file.status === 'changed' || file.reason === 'directory_changed') ||
     analysis.outcomes.some(outcome => outcome.reason === 'config_changed')) return change();
 const {nodes} = buildAnalyzedGraph(analysis, [], {schema_version: 1, edges: []});
 const graph = validateGraphReferences({schema_version: 1, edges: analysis.edges}, 'structural_analysis', nodes);
 if (!graph.ok) {
  const code = graph.diagnostics[0]?.code ?? 'INVALID_CONTRACT';
  const resource = candidateBudget ? graphResourceDiagnostic(graph) : undefined;
  if (resource) throw new ResourceLimitError(code, 'Structural graph validation exceeded capacity.', resource);
  throw new InfrastructureError(code, 'Structural graph validation failed.');
 }
 const structuralGraph = graph.graph.document();
 const hashes=new Map(inventory.files.filter(f=>f.read_status==='hashed').map(f=>[f.path,f.hash]));
 if(analysis.candidates.some(c=>hashes.get(c.path)!==c.hash || c.levels.some(l=>l!=='structural'&&l!=='dependency'))) return invalid();
 const secondScan = await candidatePhase('source.inventory.scan', scan);
 let again: Buffer;
 try { again = await readConfig(); } catch { return change(); }
 // Both scans use the same canonical ordering. The first already passed persistence validation.
 if (!bytes.equals(again) || !isDeepStrictEqual(firstScan, secondScan)) return change();
 const {edges: _edges,...projection}=analysis;
 const report: BootstrapPreparationReport = {
  schema_version: 1, status: 'observed', baselineAccepted: false, semanticReviewRequired: true, baselineState: 'not_checked',
  projectContext: context, configHash, scopeFingerprint: inventory.scope_fingerprint,
  inventory, analysis: projection, structuralGraph,
  observationSummary: {
   eligibleCount: inventory.files.length,
   hashedCount: hashes.size,
   denominator: inventory.complete ? inventory.files.length : null,
   discoveryComplete: inventory.complete,
   structuralCandidates: analysis.candidates.filter(candidate => candidate.levels.includes('structural')).length,
   dependencyCandidates: analysis.candidates.filter(candidate => candidate.levels.includes('dependency')).length
  }
 };
 const owner: BootstrapPreparation = Object.freeze({report: () => structuredClone(owners.get(owner)!.report)});
 await ensureRoot();
 owners.set(owner, {root: captured.root, identity: captured.identity, exactIdentity, analysis, report,
  candidatePolicy: candidateBudget?.policy.identity});
 return owner;
}

export type {
 ApprovedBootstrapCandidate, BootstrapApprovalDecision, BootstrapArtifact, BootstrapCandidate, BootstrapCandidateInput,
 BootstrapCandidateReport, BootstrapEvidenceReceipt, BootstrapRequirementApproval, BootstrapReviewClaim, BootstrapStagingPlan
} from './candidate';

const candidateEngine = createCandidateEngine();
export const authorizeBootstrapCandidate = candidateEngine.authorize;

/** Internal read-only projection of the analyzer held by the genuine preparation owner. */
export function buildSyncObservation(preparation: BootstrapPreparation,
 records: Parameters<typeof buildAnalyzedGraph>[1], semantic: GraphDocument) {
 const state = owners.get(preparation);
 if (!state) return invalid();
 return buildAnalyzedGraph(state.analysis, records, semantic);
}

async function exactRoot(root: ProjectRoot) {
 const stat = await lstat(root.canonical, {bigint: true}).catch(() => change());
 if (!stat.isDirectory() || stat.isSymbolicLink()) return change();
 return {dev: stat.dev, ino: stat.ino};
}

async function checkExactRoot(root: ProjectRoot, expected: Awaited<ReturnType<typeof exactRoot>>): Promise<void> {
 const found = await exactRoot(root);
 if (found.dev !== expected.dev || found.ino !== expected.ino) return change();
}

/** Internal detached data for the production transaction boundary. */
export function approvedBootstrapHandoff(candidate: import('./candidate').ApprovedBootstrapCandidate) {
 const {preparation, ...candidateData} = candidateEngine.handoff(candidate);
 const state = owners.get(preparation);
 if (!state) return invalid();
 return {...candidateData, root: {...state.root}, identity: {...state.identity},
  exactIdentity: {...state.exactIdentity}, inventory: structuredClone(state.report.inventory)};
}

/** Re-observe the complete inventory under an already checked bootstrap root. */
export async function recheckBootstrapSource(root: ProjectRoot, identity: RootIdentity | undefined, configHash: string,
 expected: SourceInventory, extraManagedExclusions = 0, guard?: () => Promise<void>, budget?: TransactionReadBudget): Promise<SourceInventory> {
 const ensure = async () => { if (identity) await checkRoot(root, identity); await guard?.(); };
 const readHash = async () => {
  const bytes = await configBytes(root, identity, guard, budget);
  return budget ? budget.hash(bytes) : hashBytes(bytes);
 };
 try {
  await ensure();
  if (await readHash() !== configHash) return change();
  const capacity = activeCandidateBudget();
  const discovered = await candidatePhase('source.inventory.recheck', () => scanSourceInventory(root, expected.scope, {}, capacity));
  const current = capacity ? validateSourceInventory(discovered, capacity) : validateSourceInventoryForPersistence(discovered);
  const inventory = extraManagedExclusions === 0 ? expected : {
   ...expected, exclusions: {...expected.exclusions, mandatory: expected.exclusions.mandatory + extraManagedExclusions},
  };
  if (!isDeepStrictEqual(current, extraManagedExclusions || guard
   ? canonicalJson(inventory, capacity ? {artifact: 'inventory', budget: capacity} : undefined) : inventory)) return change();
  if (await readHash() !== configHash) return change();
  await ensure();
  return current;
 } catch (error) {
  if (error instanceof ResourceLimitError && activeCandidateBudget()) throw error;
  if (budget && error instanceof InfrastructureError && ['SYNC_LIMIT', 'RECOVERY_REQUIRED'].includes(error.code)) throw error;
  return change();
 }
}

export async function validateBootstrapCandidate(preparation: BootstrapPreparation, input: unknown): Promise<BootstrapCandidate> {
 const state = owners.get(preparation);
 if (!state) return invalid();
 const {root, identity, report, exactIdentity} = state;
 const budget = activeCandidateBudget();
 if (budget?.policy.identity !== state.candidatePolicy) return invalid();
 if (budget) assertCandidateBinding(root, report.projectContext, exactIdentity, 'bootstrap');
 let marker: ReturnType<typeof guardUpgradeMarker> | undefined;
 const guardUpgrade = () => (marker ??= guardUpgradeMarker(root))();
 const recheck = async () => {
  await guardUpgrade();
  try {
   await recheckBootstrapSource(root, identity, report.configHash, report.inventory,
    0, async () => { await guardUpgrade(); await checkExactRoot(root, exactIdentity); });
  } finally { await guardUpgrade(); }
 };
 // The engine guards its first managed read after synchronous proposal validation.
 const candidate = await candidateEngine.build(preparation, state, input, recheck);
 await guardUpgrade();
 return candidate;
}
