import { createHash } from 'node:crypto';
import { types } from 'node:util';
import { InfrastructureError } from '../infrastructure/errors';

const MiB = 1024 * 1024;
const legacyUnmetered = Number.MAX_SAFE_INTEGER - 1;
const kib = 1024;
export const yamlArtifacts = [
  'yaml', 'inventory', 'snapshot', 'knowledge_record', 'knowledge_index',
  'semantic_graph', 'structural_graph', 'configuration', 'installation_metadata',
  'transaction_metadata', 'recovery_metadata', 'schema_asset', 'evidence',
] as const;
export type YamlArtifact = typeof yamlArtifacts[number];
export type Artifact = YamlArtifact | 'source_file' | 'transaction_image';
export type ArtifactMetric = 'bytes' | 'structured_nodes' | 'depth' | 'scalar_bytes' | 'encoded_scalar_bytes' |
  'entries' | 'mapping_entries' | 'parser_tokens' | 'parser_nodes';
export type ArtifactResource = `storage.${YamlArtifact}.${ArtifactMetric}` |
  'storage.source_file.bytes' | 'storage.transaction_image.bytes';
type CollectionResource = 'knowledge.records' | 'knowledge.canonical_bytes' | 'knowledge.path_bytes' |
  'knowledge.directory_entries' | 'knowledge.path_visits' | 'knowledge.raw_bytes';
type AnalyzerResource = 'analysis.files' | 'analysis.source_bytes' | 'analysis.directory_entries' | 'analysis.ast_nodes' |
  'analysis.symbols' | 'analysis.occurrences' | 'analysis.diagnostics' | 'analysis.result_bytes' |
  'analysis.import_edges' | 'analysis.resolver_callbacks' | 'analysis.sfc_units' | 'analysis.sfc_blocks' | 'analysis.sfc_characters' |
  'analysis.resolver_bytes' | 'analysis.test_fact_bytes' | 'analysis.test_bindings' | 'analysis.test_calls' | 'analysis.resolutions';
type InventoryResource = 'discovery.directory_entries' | 'discovery.hash_bytes' | 'discovery.rows';
type GraphResource = 'graph.observations' | 'graph.nodes' | 'graph.node_identity_bytes' | 'graph.merged_edges' |
  'graph.edge_identity_bytes' | 'graph.evidence_occurrences' | 'graph.evidence_key_bytes';
type WorkResource = 'work.structured_visits' | 'work.parser_tokens' | 'work.codec_bytes' |
  'work.transaction_actions' | 'work.transaction_visits' | 'work.transaction_read_bytes' | 'work.transaction_hash_bytes';
const candidateResources = ['work.candidate_evidence', 'transaction.image_set_bytes',
  'review.report_bytes', 'proposal.wire_bytes', 'proposal.nodes'] as const;
type CandidateResource = typeof candidateResources[number];
const laboratoryDirectoryResources = [
  'directory.entries', 'work.directory_lookups', 'retained.directory_listings',
  'retained.directory_entries', 'retained.directory_name_bytes',
] as const;
type DirectoryResource = typeof laboratoryDirectoryResources[number];
type RetainedResource = 'retained.codec_input_bytes' | 'retained.codec_emission_bytes';
export type ResourceId = ArtifactResource | CollectionResource | AnalyzerResource | InventoryResource | GraphResource | WorkResource | RetainedResource | DirectoryResource | CandidateResource;
type Enforcement = 'artifact' | 'cumulative' | 'retained';
type Unit = 'bytes' | 'structured_nodes' | 'levels' | 'entries' | 'characters' | 'tokens' | 'actions';
type Subsystem = 'storage' | 'knowledge' | 'analysis' | 'structured_data' | 'transaction' | 'graph' | 'discovery' | 'directory' | 'evidence' | 'review' | 'proposal';
export type Profile = 'Legacy' | 'Standard' | 'Large' | 'Extended';
export type ResourceOperation = 'artifact.validate' | 'artifact.parse' | 'artifact.serialize' |
  'artifact.publish' | 'knowledge.index' | 'knowledge.load' | 'transaction.io' | 'storage.experiment' | 'analysis.structure' | 'analysis.resolve' | 'analysis.graph';

export interface ResourceDefinition {
  readonly unit: Unit;
  readonly purpose: string;
  readonly subsystem: Subsystem;
  readonly enforcement: Enforcement;
  readonly legacy: number;
  /** Compiled bound for this build, including explicit lab use where enabled. */
  readonly ceiling: number;
  readonly laboratoryCeiling?: number;
  readonly consumers: readonly string[];
  readonly dependencies: readonly ResourceId[];
}

const expandable = new Set<YamlArtifact>([
  'inventory', 'snapshot', 'knowledge_record', 'knowledge_index', 'semantic_graph', 'structural_graph', 'evidence',
]);
const supervisedComposerNodeCeiling = 1_250_000;
const v2JournalNodes = 64_000;
const v2TransactionActions = 4_000_000;
const v2TransactionBytes = 1024 * MiB;
const artifactConsumers: Record<Artifact, readonly string[]> = {
  yaml: ['legacy YAML and canonical DTOs'],
  inventory: ['source inventory validation', 'Bootstrap', 'Sync', 'coverage'],
  snapshot: ['accepted source snapshot', 'Bootstrap', 'Sync', 'coverage'],
  knowledge_record: ['Knowledge validation', 'repository', 'Knowledge index'],
  knowledge_index: ['derived index publication and readback'],
  semantic_graph: ['semantic graph validation', 'Bootstrap', 'Sync'],
  structural_graph: ['structural graph validation', 'Bootstrap', 'Sync'],
  configuration: ['Core config and Bootstrap configuration read'],
  installation_metadata: ['installation manifest'],
  transaction_metadata: ['Sync lease and state'],
  recovery_metadata: ['Bootstrap and incremental recovery plan'],
  schema_asset: ['trusted package schema loading'],
  evidence: ['evidence DTO laboratory sizing'],
  source_file: ['guarded source reads and hashing'],
  transaction_image: ['managed reads and writes', 'staging and recovery'],
};

const byMetric: Record<ArtifactMetric, {unit: Unit; purpose: string; legacy: number; lab: number}> = {
  bytes: {unit: 'bytes', purpose: 'Exact YAML UTF-8 envelope and logical serialization precharge.', legacy: MiB, lab: 32 * MiB},
  structured_nodes: {unit: 'structured_nodes', purpose: 'Mapping keys, values and containers in one artifact.', legacy: 10_000, lab: 1_600_000},
  depth: {unit: 'levels', purpose: 'Maximum structural depth with root at zero.', legacy: 64, lab: 64},
  scalar_bytes: {unit: 'bytes', purpose: 'Decoded scalar safety bound.', legacy: MiB, lab: MiB},
  encoded_scalar_bytes: {unit: 'bytes', purpose: 'Bound one lexical scalar before composition.', legacy: MiB, lab: 4 * MiB},
  entries: {unit: 'entries', purpose: 'Maximum items in an individual sequence.', legacy: 9_999, lab: 120_000},
  mapping_entries: {unit: 'entries', purpose: 'Maximum properties per map, including the duplicate-key comparison workload.', legacy: 4_999, lab: 4_999},
  parser_tokens: {unit: 'tokens', purpose: 'Maximum lexical tokens reaching the laboratory composer.', legacy: MiB, lab: 8_000_000},
  parser_nodes: {unit: 'structured_nodes', purpose: 'Separate coarse composer allocation guard for the bounded laboratory process.',
    legacy: 10_000, lab: 150_000},
};
export const artifactResource = <A extends Artifact, M extends ArtifactMetric>(artifact: A, metric: M) =>
  `storage.${artifact}.${metric}` as Extract<ArtifactResource, `storage.${A}.${M}`>;

const definitions = Object.create(null) as Record<ResourceId, ResourceDefinition>;
function define(id: ResourceId, subsystem: Subsystem, enforcement: Enforcement, unit: Unit,
  legacy: number, ceiling: number, purpose: string, consumers: readonly string[], dependencies: readonly ResourceId[] = [],
  laboratoryCeiling?: number): void {
  if (!Number.isSafeInteger(legacy) || !Number.isSafeInteger(ceiling) || legacy < 0 || ceiling < legacy ||
      (laboratoryCeiling !== undefined && (!Number.isSafeInteger(laboratoryCeiling) || laboratoryCeiling <= 0 ||
        laboratoryCeiling > ceiling))) {
    throw new Error('Invalid compiled resource definition.');
  }
  definitions[id] = Object.freeze({subsystem, enforcement, unit, legacy, ceiling, laboratoryCeiling, purpose,
    consumers: Object.freeze([...consumers]), dependencies: Object.freeze([...dependencies])});
}
for (const artifact of yamlArtifacts) {
  for (const [metric, spec] of Object.entries(byMetric) as [ArtifactMetric, typeof byMetric[ArtifactMetric]][]) {
    const dependencies: ResourceId[] = metric === 'bytes' ? ['work.codec_bytes', 'retained.codec_input_bytes'] :
      metric === 'parser_tokens' ? ['work.parser_tokens', artifactResource(artifact, 'bytes')] :
      ['work.structured_visits', artifactResource(artifact, 'structured_nodes')];
    define(artifactResource(artifact, metric), 'storage', 'artifact', spec.unit, spec.legacy,
      expandable.has(artifact) ? (metric === 'parser_nodes' ? supervisedComposerNodeCeiling : spec.lab) :
        artifact === 'recovery_metadata' && (metric === 'structured_nodes' || metric === 'parser_nodes') ? v2JournalNodes : spec.legacy,
      spec.purpose, artifactConsumers[artifact], dependencies,
      expandable.has(artifact) && metric !== 'depth' && metric !== 'scalar_bytes' ?
        (metric === 'mapping_entries' ? 128 : spec.lab) : undefined);
  }
}
for (const artifact of ['source_file', 'transaction_image'] as const) {
  define(artifactResource(artifact, 'bytes'), 'storage', 'artifact', 'bytes', MiB, artifact === 'transaction_image' ? 8 * MiB : MiB,
    'Guarded per-file read and image limit.', artifactConsumers[artifact]);
}
define('knowledge.records', 'knowledge', 'cumulative', 'entries', 1000, 10_000, 'Records indexed or discovered.', ['repository', 'Knowledge index'], ['knowledge.canonical_bytes'], 10_000);
define('knowledge.canonical_bytes', 'knowledge', 'cumulative', 'bytes', 16 * MiB, 96 * MiB, 'Canonical bytes across indexed records.', ['Knowledge index'], ['storage.knowledge_record.bytes'], 96 * MiB);
define('knowledge.path_bytes', 'knowledge', 'cumulative', 'bytes', MiB, 8 * MiB, 'UTF-8 bytes of indexed locations.', ['Knowledge index'], [], 8 * MiB);
define('knowledge.directory_entries', 'knowledge', 'cumulative', 'entries', 2000, 2000, 'Directory entries in a managed repository observation.', ['repository']);
define('knowledge.path_visits', 'knowledge', 'cumulative', 'entries', 250_000, 250_000, 'Repeated path entries visited during resolution.', ['repository']);
define('knowledge.raw_bytes', 'knowledge', 'cumulative', 'bytes', 16 * MiB, 16 * MiB, 'Raw bytes admitted by the repository reader.', ['repository'], ['storage.transaction_image.bytes']);
// Laboratory values are a coordinated, supervised engineering envelope derived
// from accepted 50k inventory evidence and the measured TS/Vue analyzer runs.
// Legacy values remain the public operation defaults.
const analyzerLimits: readonly [AnalyzerResource, Unit, number, string, number][] = [
  ['analysis.files','entries',500,'Eligible source files admitted to one structural analysis.',50_000],
  ['analysis.source_bytes','bytes',16*MiB,'Source bytes read and parsed across one structural analysis.',256*MiB],
  ['analysis.directory_entries','entries',250_000,'Directory entries returned during analyzer path validation.',1_600_000],
  ['analysis.ast_nodes','structured_nodes',250_000,'AST nodes visited across TypeScript and Vue script analysis.',16_000_000],
  ['analysis.symbols','entries',1000,'Symbol and test observations emitted by one analysis.',100_000],
  ['analysis.occurrences','entries',2000,'Import and related source occurrences retained for global resolution.',200_000],
  ['analysis.diagnostics','entries',1000,'Analyzer diagnostics retained across one operation.',50_000],
  ['analysis.result_bytes','bytes',MiB,'Compact analyzer result and graph projection output.',64*MiB],
  ['analysis.import_edges','entries',1000,'Unique import edges emitted after global resolution.',250_000],
  ['analysis.resolver_callbacks','entries',100_000,'TypeScript resolver host callbacks admitted across one operation.',16_000_000],
  ['analysis.sfc_units','entries',1000,'Vue SFC descriptor units processed across one operation.',50_000],
  ['analysis.sfc_blocks','entries',1000,'Vue script blocks processed across one operation.',100_000],
  ['analysis.sfc_characters','characters',16*MiB,'Vue UTF-16 code units processed across one operation.',256*MiB],
  ['analysis.resolver_bytes','bytes',16*MiB,'Logical resolver path and callback bytes.',256*MiB],
  ['analysis.test_fact_bytes','bytes',MiB,'Logical test recognition facts.',64*MiB],
  ['analysis.test_bindings','entries',1000,'Test framework bindings inspected in one operation.',100_000],
  ['analysis.test_calls','entries',1000,'Test framework calls inspected in one operation.',100_000],
  ['analysis.resolutions','entries',1000,'Resolved dependency outcomes retained in one operation.',200_000],
];
for (const [id,unit,limit,purpose,lab] of analyzerLimits) define(id,'analysis','cumulative',unit,limit,lab,purpose,['structural analyzer'],[],lab);
define('discovery.directory_entries','discovery','cumulative','entries',legacyUnmetered,legacyUnmetered,
  'Physical entries enumerated during laboratory discovery.', ['inventory'], [], 1_600_000);
define('discovery.hash_bytes','discovery','cumulative','bytes',legacyUnmetered,legacyUnmetered,
  'Bytes read for source hashing across laboratory discovery.', ['inventory'], [], 512*MiB);
define('discovery.rows','discovery','cumulative','entries',legacyUnmetered,legacyUnmetered,
  'Source rows retained during laboratory discovery.', ['inventory'], [], 120_000);
const graphLimits: readonly [GraphResource,Unit,number,number,string][] = [
  ['graph.observations','entries',1000,300_000,'Symbol and test observations admitted to node indexes.'],
  ['graph.nodes','entries',10_000,450_000,'Identities inserted across node index builds.'],
  ['graph.node_identity_bytes','bytes',MiB,64*MiB,'UTF-8 bytes of indexed identities.'],
  ['graph.merged_edges','entries',2000,120_000,'Unique merged graph edges.'],
  ['graph.edge_identity_bytes','bytes',2*MiB,64*MiB,'Input edge identity bytes across graph merges.'],
  ['graph.evidence_occurrences','entries',5000,100_000,'Evidence occurrences processed during graph merges.'],
  ['graph.evidence_key_bytes','bytes',2*MiB,64*MiB,'Canonical evidence identity bytes across graph merges.'],
];
for (const [id,unit,limit,lab,purpose] of graphLimits) define(id,'graph','cumulative',unit,limit,lab,purpose,['owned graph'],[],lab);
define('work.structured_visits', 'structured_data', 'cumulative', 'structured_nodes', legacyUnmetered, legacyUnmetered,
  'Visits across cloning and parser readback in one operation.', ['artifact codec'], [], 16_000_000);
define('work.parser_tokens', 'structured_data', 'cumulative', 'tokens', legacyUnmetered, legacyUnmetered,
  'Repeated lexical work in the operation.', ['laboratory YAML pre-admission'], [], 16_000_000);
define('work.codec_bytes', 'structured_data', 'cumulative', 'bytes', legacyUnmetered, legacyUnmetered,
  'Input and encoded output processed in one operation.', ['artifact codec'], [], 256 * MiB);
define('directory.entries', 'directory', 'artifact', 'entries', legacyUnmetered, legacyUnmetered,
  'Physical entries in a single laboratory directory listing.', ['guarded directory enumeration'], [], 120_000);
define('work.directory_lookups', 'directory', 'cumulative', 'entries', legacyUnmetered, legacyUnmetered,
  'Path components examined across guarded discovery and analysis, including cache hits.', ['directory observation index'], [], 16_000_000);
define('retained.directory_listings', 'directory', 'retained', 'entries', legacyUnmetered, legacyUnmetered,
  'Directory listings simultaneously retained by laboratory caches.', ['directory observation index'], [], 120_000);
define('retained.directory_entries', 'directory', 'retained', 'entries', legacyUnmetered, legacyUnmetered,
  'Name rows simultaneously retained by laboratory caches.', ['directory observation index'], [], 240_000);
define('retained.directory_name_bytes', 'directory', 'retained', 'bytes', legacyUnmetered, legacyUnmetered,
  'UTF-8 bytes of retained directory identities, exact names and folded-name keys.', ['directory observation index'], [], 64*MiB);
define('retained.codec_input_bytes', 'structured_data', 'retained', 'bytes', legacyUnmetered, legacyUnmetered,
  'Simultaneous wire or logical string bytes reserved by the codec. Heap allocations are measured separately.', ['artifact codec'], [], 64 * MiB);
define('retained.codec_emission_bytes', 'structured_data', 'retained', 'bytes', legacyUnmetered, legacyUnmetered,
  'Conservative canonical emission reservation including indentation, punctuation and escapes.', ['laboratory YAML serialization'], [], 96 * MiB);
define('work.transaction_actions', 'transaction', 'cumulative', 'actions', 500_000, v2TransactionActions, 'Actions during guarded transaction I/O.', ['TransactionBudget']);
define('work.transaction_visits', 'transaction', 'cumulative', 'entries', 250_000, v2TransactionActions, 'Directory visits during guarded transaction I/O.', ['TransactionBudget']);
for (const resource of ['read', 'hash'] as const) {
  define(`work.transaction_${resource}_bytes`, 'transaction', 'cumulative', 'bytes', 256 * MiB, v2TransactionBytes,
    `Cumulative bytes charged for transaction ${resource}.`, ['TransactionBudget']);
}
define('work.candidate_evidence', 'evidence', 'cumulative', 'bytes', 32 * MiB, 128 * MiB,
  'Logical lifecycle and evidence evaluation work.', ['Bootstrap and Sync candidate evaluation']);
define('transaction.image_set_bytes', 'transaction', 'artifact', 'bytes', 24 * MiB, 32 * MiB,
  'One complete old or new transaction image set.', ['transaction admission and recovery']);
define('review.report_bytes', 'review', 'artifact', 'bytes', 16 * MiB, 32 * MiB,
  'Complete reviewed candidate or preparation receipt.', ['CLI transaction']);
define('proposal.wire_bytes', 'proposal', 'artifact', 'bytes', 32 * MiB, 32 * MiB,
  'Exact proposal bytes supplied through standard input.', ['CLI transaction']);
define('proposal.nodes', 'proposal', 'artifact', 'structured_nodes', 250_000, 500_000,
  'Proposal keys, containers and values.', ['CLI transaction']);
export const resourceRegistry: Readonly<Record<ResourceId, ResourceDefinition>> = Object.freeze(definitions);
const resourceIds = Object.keys(definitions).sort() as ResourceId[];
for (const id of resourceIds) {
  if (definitions[id].dependencies.some(dependency => !Object.hasOwn(definitions, dependency))) {
    throw new Error('Unknown compiled resource dependency.');
  }
}

export interface EffectivePolicy {
  readonly version: 1;
  readonly profile: Profile;
  readonly laboratory: boolean;
  readonly scaled: boolean;
  readonly identity: string;
  readonly limits: Readonly<Record<ResourceId, number>>;
}
const genuine = new WeakSet<EffectivePolicy>();
function mint(profile: Profile, laboratory: boolean, limits: Record<ResourceId, number>, candidate = false): EffectivePolicy {
  const identity = 'sha256:' + createHash('sha256').update(JSON.stringify([
    candidate ? 'ip20-candidate-admission-policy' : 'ip20-admission-policy',
    candidate ? 2 : 1, laboratory, profile, resourceIds.filter(id =>
      candidate || (!candidateResources.some(newId => newId === id) &&
        (laboratory || !laboratoryDirectoryResources.some(newId => newId === id))))
      .map(id => [id, definitions[id].unit, limits[id]]),
  ])).digest('hex');
  const policy = Object.freeze({version: 1 as const, profile, laboratory, scaled: laboratory || candidate, identity, limits: Object.freeze(limits)});
  genuine.add(policy);
  return policy;
}
function legacyLimits(): Record<ResourceId, number> {
  return Object.assign(Object.create(null), Object.fromEntries(resourceIds.map(id => [id, definitions[id].legacy])));
}

const legacy = mint('Legacy', false, legacyLimits());
export function resolveEffectivePolicy(): EffectivePolicy { return legacy; }
const invalidPolicy = (): never => { throw new InfrastructureError('INVALID_RESOURCE_POLICY', 'Invalid laboratory resource policy.'); };
function dataObject(input: unknown, maximum: number): Record<string, unknown> {
  if (!input || typeof input !== 'object' || types.isProxy(input) ||
      ![null, Object.prototype].includes(Object.getPrototypeOf(input))) return invalidPolicy();
  const keys = Reflect.ownKeys(input);
  if (keys.length > maximum) return invalidPolicy();
  const output: Record<string, unknown> = Object.create(null);
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (typeof key !== 'string' || !descriptor?.enumerable || !('value' in descriptor)) return invalidPolicy();
    output[key] = descriptor.value;
  }
  return output;
}
/** Explicit trusted laboratory entry point. Production and project configuration never call this. */
export function resolveLaboratoryPolicy(input: unknown): EffectivePolicy {
  const request = dataObject(input, 3);
  if (Object.keys(request).some(field => !['version', 'profile', 'overrides'].includes(field)) || request.version !== 1 ||
      (request.profile !== 'Standard' && request.profile !== 'Large' && request.profile !== 'Extended')) return invalidPolicy();
  const overrides = dataObject(request.overrides, resourceIds.length);
  const limits = legacyLimits();
  for (const id of resourceIds) {
    if (id.startsWith('work.') || id.startsWith('retained.') || id === 'directory.entries' || id === 'discovery.directory_entries') limits[id] = definitions[id].laboratoryCeiling ?? limits[id];
  }
  for (const artifact of expandable) {
    // Narrow maps before invoking the YAML library's duplicate-key comparison.
    limits[artifactResource(artifact, 'mapping_entries')] = 128;
    limits[artifactResource(artifact, 'encoded_scalar_bytes')] = byMetric.encoded_scalar_bytes.lab;
    limits[artifactResource(artifact, 'parser_nodes')] = byMetric.parser_nodes.lab;
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(definitions, key)) return invalidPolicy();
    const id = key as ResourceId;
    const ceiling = definitions[id].laboratoryCeiling;
    if (ceiling === undefined || typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0 || value > ceiling) {
      return invalidPolicy();
    }
    limits[id] = value;
  }
  for (const artifact of expandable) {
    const bytes = limits[artifactResource(artifact, 'bytes')];
    const nodes = limits[artifactResource(artifact, 'structured_nodes')];
    if (bytes > limits['retained.codec_input_bytes'] || bytes > limits['work.codec_bytes'] ||
        nodes > limits['work.structured_visits'] ||
        limits[artifactResource(artifact, 'parser_tokens')] > limits['work.parser_tokens']) return invalidPolicy();
    if (limits[artifactResource(artifact, 'entries')] >= nodes &&
        Object.hasOwn(overrides, artifactResource(artifact, 'entries'))) return invalidPolicy();
  }
  return mint(request.profile, true, limits);
}

export function assertEffectivePolicy(policy: EffectivePolicy): void {
  if (!genuine.has(policy)) return invalidPolicy();
}

export const candidateImageLimit = 8 * MiB;
export const candidateImageSetLimit = 32 * MiB;
export const candidateJournalEntries = 2048;
export const candidateKnowledgeRecords = 1000;
export const candidateJournalBytes = MiB;
const candidateLimits = legacyLimits();
for (const id of resourceIds) {
  const definition = resourceRegistry[id];
  if (definition.laboratoryCeiling !== undefined) candidateLimits[id] = definition.laboratoryCeiling;
}
for (const id of candidateResources) candidateLimits[id] = definitions[id].ceiling;
for (const artifact of expandable) {
  candidateLimits[artifactResource(artifact, 'bytes')] = candidateImageLimit;
  candidateLimits[artifactResource(artifact, 'parser_nodes')] = 150_000;
}
candidateLimits['storage.transaction_image.bytes'] = candidateImageLimit;
candidateLimits['storage.recovery_metadata.structured_nodes'] = v2JournalNodes;
candidateLimits['storage.recovery_metadata.parser_nodes'] = v2JournalNodes;
candidateLimits['storage.recovery_metadata.mapping_entries'] = 128;
candidateLimits['knowledge.records'] = 10_000;
candidateLimits['work.codec_bytes'] = 1536 * MiB;
candidateLimits['work.structured_visits'] = 64_000_000;
candidateLimits['work.parser_tokens'] = 64_000_000;
candidateLimits['work.transaction_actions'] = v2TransactionActions;
candidateLimits['work.transaction_visits'] = v2TransactionActions;
candidateLimits['work.transaction_read_bytes'] = v2TransactionBytes;
candidateLimits['work.transaction_hash_bytes'] = v2TransactionBytes;
const candidate = mint('Large', false, candidateLimits, true);
// Experimental bounds. The accepted 50k image needs 10,026,114 bytes and
// at least 550,001 parser nodes. Keep the existing aggregate and journal gates.
export const expandedCandidateImageLimit = 16 * MiB;
const expandedLimits = {...candidateLimits};
for (const artifact of expandable) {
  expandedLimits[artifactResource(artifact, 'bytes')] = expandedCandidateImageLimit;
  expandedLimits[artifactResource(artifact, 'parser_nodes')] = 650_000;
}
expandedLimits['storage.transaction_image.bytes'] = expandedCandidateImageLimit;
// Prepare reads the inventory twice. Publication and recovery repeat guarded
// source barriers; admission still checks the measured work before staging.
expandedLimits['discovery.rows'] = 600_000;
const initialExpandedCandidate = mint('Large', false, {...expandedLimits}, true);
// The measured dense 50k model contains about 40,100 merged edges.
// Incremental Apply builds or reads the model five times, with room for
// one additional equivalent pass. This remains a cumulative work ceiling.
expandedLimits['graph.merged_edges'] = 240_600;
const expandedCandidate = mint('Large', false, expandedLimits, true);
const reportCandidate = mint('Large', false, {...expandedLimits, 'review.report_bytes': 40 * MiB}, true);
const recoveryContracts = Object.freeze([candidate, initialExpandedCandidate, expandedCandidate, reportCandidate]);
export function candidateRecoveryPolicy(): EffectivePolicy { return candidate; }
export function expandedCandidateRecoveryPolicy(): EffectivePolicy { return reportCandidate; }
export function isExpandedCandidatePolicy(policy: EffectivePolicy): boolean {
  return policy !== candidate && isCandidatePolicy(policy);
}
export function usesExpandedReportEnvelope(policy: EffectivePolicy): boolean { return policy === reportCandidate; }
export function recoveryContract(identity: unknown): EffectivePolicy | undefined {
  return recoveryContracts.find(policy => policy.identity === identity);
}
export function isCandidatePolicy(policy: EffectivePolicy): boolean { return recoveryContracts.includes(policy); }
export function usesBoundedArtifact(policy: EffectivePolicy, artifact: YamlArtifact): boolean {
  return policy.laboratory || (isCandidatePolicy(policy) && (expandable.has(artifact) || artifact === 'recovery_metadata'));
}

/** Separate laboratory capability for the externally supervised pinned composer. */
export function resolveSupervisedComposerPolicy(input: unknown): EffectivePolicy {
  const request = dataObject(input, 3);
  const resolved = resolveLaboratoryPolicy(request);
  const overrides = dataObject(request.overrides, resourceIds.length);
  const limits = Object.assign(legacyLimits(), resolved.limits);
  for (const artifact of expandable) {
    const id = artifactResource(artifact, 'parser_nodes');
    if (!Object.hasOwn(overrides, id)) {
      limits[id] = Math.min(resourceRegistry[id].ceiling, limits[artifactResource(artifact, 'structured_nodes')]);
    }
  }
  return mint(resolved.profile, true, limits);
}

export type MutationState = 'none' | 'rolled_back' | 'committed' | 'recovery_required' | 'unknown';
export interface ResourceDiagnostic {
  readonly id: ResourceId;
  readonly subsystem: Subsystem;
  readonly operation: ResourceOperation;
  readonly limit: number;
  readonly observed: number;
  readonly unit: Unit;
  readonly accuracy: 'exact' | 'lower_bound';
  readonly remediation: string;
  readonly policyIdentity: string;
  readonly mutationState: MutationState;
}
export class ResourceLimitError extends InfrastructureError {
  constructor(code: string, message: string, public readonly resource: Readonly<ResourceDiagnostic>) {
    super(code, message);
  }
  withCode(code: string, message: string): ResourceLimitError { return new ResourceLimitError(code, message, this.resource); }
}
export function resourceFailure(error: unknown, code: string, message: string): InfrastructureError {
  return error instanceof ResourceLimitError ? error.withCode(code, message) : new InfrastructureError(code, message);
}

const publicationDenied = 'Laboratory admission does not authorize persistent publication.';
export function assertPublicationPolicy(policy: EffectivePolicy): void {
  assertEffectivePolicy(policy);
  if (policy !== legacy) throw new InfrastructureError('NOT_PERSISTABLE', publicationDenied);
}
