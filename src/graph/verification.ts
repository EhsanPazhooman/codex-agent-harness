import type { Origin } from '../contracts/models';
import type { Relation } from '../contracts/relations';
import type { VerificationResult } from '../contracts/verification';
import { verifyGraphEdge } from '../evidence/verification';
import { InfrastructureError } from '../infrastructure/errors';
import { graphIndexContext, type GraphIndex } from './index';
import { ownedInventory } from './nodes';

export interface UnifiedEdgeVerification {
 readonly from:string; readonly relation:Relation; readonly to:string;
 readonly origins:readonly Origin[];
 readonly verification:VerificationResult;
 readonly evidenceOrigins:readonly {readonly evidence_index:number;readonly origins:readonly Origin[]}[];
}
/** Evaluates only an actual selected edge against its owned observation snapshot. */
export function verifyUnifiedEdge(index:GraphIndex,from:string,relation:Relation,to:string):UnifiedEdgeVerification | undefined {
 const context=graphIndexContext(index);
 if(!context)throw new InfrastructureError('INVALID_CONTRACT','Invalid graph index.');
 const edge=index.edge(from,relation,to);
 if(!edge)return undefined;
 const inventory=ownedInventory(context);
 if(!inventory)throw new InfrastructureError('INVALID_CONTRACT','Invalid graph context.');
 // The origin is a required compatibility field, not evidence of verification.
 const projected={from:edge.from,relation:edge.relation,to:edge.to,origin:edge.origins[0],evidence:edge.evidence.map(c=>c.evidence)};
 const verification=verifyGraphEdge(projected,inventory);
 return {from:edge.from,relation:edge.relation,to:edge.to,origins:edge.origins,verification,evidenceOrigins:edge.evidence.map((c,evidence_index)=>({evidence_index,origins:c.origins}))};
}
