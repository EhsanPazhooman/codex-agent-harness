import { InfrastructureError } from '../infrastructure/errors';
/** Internal accounting is charged before deduplication for input identities and evidence. */
export class MergeBudget {
 private edges=0; private occurrences=0; private identityBytes=0; private keyBytes=0;
 private limit(): never {throw new InfrastructureError('GRAPH_LIMIT','Combined graph exceeds its resource limit.');}
 edge():void {if (++this.edges>2000)this.limit();}
 identity(bytes:number):void {this.identityBytes+=bytes;if(this.identityBytes>2097152)this.limit();}
 evidence():void {if(++this.occurrences>5000)this.limit();}
 key(bytes:number):void {this.keyBytes+=bytes;if(this.keyBytes>2097152)this.limit();}
}
