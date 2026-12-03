import { createCandidateEngine, type BootstrapCandidate } from './candidate';
import { isAbsolute, normalize, posix } from 'node:path';
import { isDeepStrictEqual, types } from 'node:util';
import { isKnownExotic } from '../context/exotic';
import { preflightContextInput } from '../context/preflight';
import { isWellFormedText } from '../contracts/identities';
import { validateProjectContext } from '../source/snapshot';
import { captureRoot, checkRoot, probeAbsence, type RootIdentity } from '../source/absence';
import { MAX_FILE_BYTES, readBytes } from '../infrastructure/filesystem';
import { hashBytes } from '../infrastructure/hashing';
import { validateGraphReferences } from '../graph/validation';
import { parseYaml } from '../infrastructure/yaml';
import { validateConfig } from '../config/validation';
import { scanSourceInventory } from '../source/inventory';
import { validateSourceInventoryForPersistence } from '../source/state-validation';
import { analyzeProjectStructure, buildAnalyzedGraph, type ProjectStructuralResult } from '../analyzers';
import { normalizeRelative, type ProjectRoot } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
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
async function configBytes(root: ProjectRoot, identity: RootIdentity): Promise<Buffer> {
 const name = 'harness.yaml';
 try {
  return await readBytes(root, name, {kind: 'configuration'}, MAX_FILE_BYTES, Infinity, undefined, undefined, {
   maxBytes: MAX_FILE_BYTES + 1,
   onRead: () => {},
   beforeContentRead: async () => {
    try { await checkRoot(root, identity); } catch { change(); }
   }
  });
 }
 catch (error) {
  if (!(error instanceof InfrastructureError) || error.code !== 'FILE_NOT_FOUND') throw error;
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
 async function ensureRoot(): Promise<void> {
  try { await checkRoot(captured.root, captured.identity); } catch { change(); }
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
 const readConfig = () => observe(() => configBytes(captured.root, captured.identity));
 const bytes = await readConfig();
 let text:string; try { text=new TextDecoder('utf-8',{fatal:true}).decode(bytes); } catch { throw new InfrastructureError('INVALID_UTF8','File is not valid UTF-8.'); }
 const config=validateConfig(parseYaml(text)); const configHash=hashBytes(bytes);
 const scan = () => observe(() => scanSourceInventory(captured.root, config.source));
 const firstScan = await scan();
 const inventory = validateSourceInventoryForPersistence(firstScan);
 const analysis = await observe(() => analyzeProjectStructure(captured.root, inventory, configPath === undefined ? undefined : {configPath}));
 if (analysis.files.some(file => file.status === 'changed' || file.reason === 'directory_changed') ||
     analysis.outcomes.some(outcome => outcome.reason === 'config_changed')) return change();
 const {nodes} = buildAnalyzedGraph(analysis, [], {schema_version: 1, edges: []});
 const graph = validateGraphReferences({schema_version: 1, edges: analysis.edges}, 'structural_analysis', nodes);
 if (!graph.ok) throw new InfrastructureError(graph.diagnostics[0]?.code ?? 'INVALID_CONTRACT', 'Structural graph validation failed.');
 const structuralGraph = graph.graph.document();
 const hashes=new Map(inventory.files.filter(f=>f.read_status==='hashed').map(f=>[f.path,f.hash]));
 if(analysis.candidates.some(c=>hashes.get(c.path)!==c.hash || c.levels.some(l=>l!=='structural'&&l!=='dependency'))) return invalid();
 const secondScan = await scan();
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
 owners.set(owner, {root: captured.root, identity: captured.identity, analysis, report});
 return owner;
}

export type {
 ApprovedBootstrapCandidate, BootstrapApprovalDecision, BootstrapArtifact, BootstrapCandidate, BootstrapCandidateInput,
 BootstrapCandidateReport, BootstrapEvidenceReceipt, BootstrapRequirementApproval, BootstrapReviewClaim, BootstrapStagingPlan
} from './candidate';

const candidateEngine = createCandidateEngine();
export const authorizeBootstrapCandidate = candidateEngine.authorize;

export async function validateBootstrapCandidate(preparation: BootstrapPreparation, input: unknown): Promise<BootstrapCandidate> {
 const state = owners.get(preparation);
 if (!state) return invalid();
 const recheck = async () => {
  const {root, identity, report} = state;
  try {
   await checkRoot(root, identity);
   if (hashBytes(await configBytes(root, identity)) !== report.configHash) return change();
   const current = validateSourceInventoryForPersistence(await scanSourceInventory(root, report.inventory.scope));
   if (!isDeepStrictEqual(current, report.inventory)) return change();
   if (hashBytes(await configBytes(root, identity)) !== report.configHash) return change();
   await checkRoot(root, identity);
  } catch { return change(); }
 };
 return candidateEngine.build(preparation, state, input, recheck);
}
