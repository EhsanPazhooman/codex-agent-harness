import { InfrastructureError } from '../infrastructure/errors';
import { INDEX_MAX_BYTES, INDEX_MAX_PATH_BYTES, INDEX_MAX_RECORDS } from '../knowledge/index';
import { YAML_MAX_BYTES, YAML_MAX_NODES } from '../infrastructure/yaml';

// NodeBudget and buildNodeIndex enforce the graph and observation limits.
export const constructionLimits = Object.freeze({
 nodes: 10000, observations: 1000, knowledge: INDEX_MAX_RECORDS,
 identityBytes: YAML_MAX_BYTES, decodedBytes: YAML_MAX_BYTES,
 titleDescriptionBytes: INDEX_MAX_BYTES, scopeBytes: YAML_MAX_BYTES,
 projectBytes: 128 + 256 + 64,
});

export function constructionLimit(): never {
 throw new InfrastructureError('CONTEXT_LIMIT', 'Query context construction exceeds its limit.');
}

/** UTF-8 needs at least one byte per code unit. Return a new total only on admission. */
export function chargeConstructionText(value: string, used: number, ceiling: number): number {
 if (value.length > ceiling - used) return constructionLimit();
 const bytes = Buffer.byteLength(value, 'utf8');
 if (bytes > ceiling - used) return constructionLimit();
 return used + bytes;
}

export const ownerCopyLimits = Object.freeze({
 nodeIdentityBytes: constructionLimits.identityBytes,
 knowledgeCanonicalBytes: INDEX_MAX_BYTES,
 knowledgePathBytes: INDEX_MAX_PATH_BYTES,
 inventoryYamlBytes: YAML_MAX_BYTES,
 inventoryTreeNodes: YAML_MAX_NODES,
});
