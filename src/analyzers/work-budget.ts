import { InfrastructureError } from '../infrastructure/errors';
/** Inclusive B logical-work counter; callers charge each actual bounded unit. */
export function chargeLogical(current:number, bytes:number):number {
 if(!Number.isSafeInteger(current)||!Number.isSafeInteger(bytes)||current<0||bytes<0||bytes>16*1024*1024-current)throw new InfrastructureError('ANALYZER_LIMIT','Analyzer resource limit exceeded.');
 return current+bytes;
}
/** Inclusive B unique-edge admission, before storing a new conceptual edge. */
export function admitImportEdge(current:number):number {
 if(!Number.isSafeInteger(current)||current<0||current>=1000)throw new InfrastructureError('ANALYZER_LIMIT','Analyzer resource limit exceeded.');
 return current+1;
}
