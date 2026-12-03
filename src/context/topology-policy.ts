import { types } from 'node:util';
import type { Relation } from '../contracts/relations';
import type { Direction } from '../graph/traversal-core';
import { InfrastructureError } from '../infrastructure/errors';
import { isKnownExotic } from './exotic';
import type { TopologyOptions, RelationClassification } from './topology-types';
import type { VerificationOptions } from './claim-types';

const numeric = Object.freeze({
 maxDepth: [3, 0, 64],
 maxNodes: [100, 1, 1000],
 maxExaminedEdges: [5000, 0, 10000],
 maxReturnedEdges: [1000, 0, 2000],
 maxResultBytes: [1048576, 0, 1048576],
} as const);

function invalid(): never {
 throw new InfrastructureError('INVALID_CONTRACT', 'Invalid context options.');
}

export function readContextOptions(input: unknown): Required<TopologyOptions>;
export function readContextOptions(input: unknown, claims: true): Required<TopologyOptions & VerificationOptions>;
export function readContextOptions(input: unknown, claims = false): Required<TopologyOptions> & VerificationOptions {
 const options: Required<TopologyOptions> & VerificationOptions = {
  maxDepth: numeric.maxDepth[0], maxNodes: numeric.maxNodes[0],
  maxExaminedEdges: numeric.maxExaminedEdges[0], maxReturnedEdges: numeric.maxReturnedEdges[0],
  maxResultBytes: numeric.maxResultBytes[0], includeDrafts: false,
 };
 if (claims) Object.assign(options, {includeVerification: true, maxVerificationAttempts: 8, maxVerificationReferences: 2000});
 if (input === undefined) return options;
 if (input === null || typeof input !== 'object' || types.isProxy(input) || Array.isArray(input)) return invalid();
 const prototype = Object.getPrototypeOf(input);
 if ((prototype !== Object.prototype && prototype !== null) || isKnownExotic(input)) return invalid();
 const keys = Reflect.ownKeys(input);
 if (keys.length > (claims ? 9 : 6)) return invalid();
 for (const key of keys) {
  if (typeof key !== 'string' || key.length > (claims ? 25 : 16) || !Object.hasOwn(options, key)) return invalid();
  const field = Object.getOwnPropertyDescriptor(input, key);
  if (!field?.enumerable || !('value' in field)) return invalid();
  const value: unknown = field.value;
  if (key === 'includeDrafts' || key === 'includeVerification') {
   if (typeof value !== 'boolean') return invalid();
   options[key] = value;
  } else if (key === 'maxVerificationAttempts' || key === 'maxVerificationReferences') {
   const max = key === 'maxVerificationAttempts' ? 32 : 10000;
   if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > max) return invalid();
   options[key] = value;
  } else {
   const name = key as keyof typeof numeric;
   const [, low, high] = numeric[name];
   if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < low || value > high) return invalid();
   options[name] = value;
  }
 }
 return options;
}

const policy = Object.freeze({
 CONTAINS: 'review', SPECIFIED_BY: 'review', EXPOSED_BY: 'review', IMPLEMENTED_AT: 'review',
 DEFINED_AT: 'review', DECLARED_IN: 'review', IMPORTS: 'dependency', DEPENDS_ON: 'dependency',
 MAPS_TO: 'review', MAPPING_OF: 'review', MAPS_COLUMN_IN: 'review', MODIFIES: 'review',
 VERIFIED_BY: 'review', TESTED_BY: 'review', READS: 'review', WRITES: 'review',
} as const satisfies Record<Relation, 'review' | 'dependency'>);

export function classifyRelation(mode: 'context' | 'impact', relation: Relation, direction: Direction):
 RelationClassification | undefined {
 if (policy[relation] === 'review') return 'traceability_review';
 if (mode === 'context') return 'dependency_context';
 return direction === 'reverse' ? 'dependency_candidate' : undefined;
}
