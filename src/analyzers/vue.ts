import { parse, parseCache, type SFCScriptBlock } from '@vue/compiler-sfc';
import * as ts from 'typescript';
import { InfrastructureError } from '../infrastructure/errors';
import { parseStructure, type Budget, type PrivateOccurrence } from './typescript';
import { chargeAnalysis } from './work-budget';
import type { Unresolved } from './types';

export interface SfcBudget { units:number; blocks:number; characters:number }
/** Synchronous: parser cache may retain source, so no await may occur inside this boundary. */
export function parseSfc(path:string,hash:string,text:string,budget:Budget,sfc:SfcBudget,remaining:number,recognizeTests=false): {details:string[];testDetails?:string[];unresolved:Unresolved[];occurrences:PrivateOccurrence[];failed:boolean;noScript:boolean} {
 const failure=(reason:string)=>{budget.diagnostics=chargeAnalysis('analysis.diagnostics',budget.diagnostics,1,budget.operation);return {details:[],unresolved:[{path,reason}],occurrences:[],failed:true,noScript:false};};
 parseCache.clear();
 try {
  sfc.characters=chargeAnalysis('analysis.sfc_characters',sfc.characters,text.length,budget.operation);
  let parsed:ReturnType<typeof parse>;
  try {parsed=parse(text,{filename:'synthetic.vue',sourceMap:false,pad:false,ignoreEmpty:false});}
  catch {throw new InfrastructureError('ANALYZER_PARSER','Unable to parse SFC.');}
  const d=parsed.descriptor;
  const unitCount=(d.template?1:0)+(d.script?1:0)+(d.scriptSetup?1:0)+d.styles.length+d.customBlocks.length+parsed.errors.length;
  sfc.units=chargeAnalysis('analysis.sfc_units',sfc.units,unitCount,budget.operation);
  if(parsed.errors.length)return failure('sfc_syntax_error');
  const blocks: Array<{block:SFCScriptBlock;prefix:string;kind:ts.ScriptKind}>=[];
  for(const [block,prefix] of [[d.script,'script'],[d.scriptSetup,'setup']] as const) {
   if(!block)continue;
   sfc.blocks=chargeAnalysis('analysis.sfc_blocks',sfc.blocks,1,budget.operation);
   if(Object.hasOwn(block.attrs,'src'))return failure('external_script');
   const lang=block.lang;
   if(Object.hasOwn(block.attrs,'lang') && (typeof lang!=='string'||!lang))return failure('unsupported_script_language');
   const kind=lang===undefined||lang==='js'||lang==='javascript'?ts.ScriptKind.JS:lang==='ts'||lang==='typescript'?ts.ScriptKind.TS:lang==='jsx'?ts.ScriptKind.JSX:lang==='tsx'?ts.ScriptKind.TSX:undefined;
   if(kind===undefined)return failure('unsupported_script_language');
   const start=block.loc.start.offset,end=block.loc.end.offset;
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||end>text.length||text.slice(start,end)!==block.content)return failure('invalid_script_range');
   blocks.push({block,prefix,kind});
  }
  if(blocks.length===2 && blocks[0].block.loc.start.offset<blocks[1].block.loc.end.offset && blocks[1].block.loc.start.offset<blocks[0].block.loc.end.offset)return failure('invalid_script_range');
  const prepared=[];
  const outputBudget={remaining};
  for(const {block,prefix,kind} of blocks){
   const part=parseStructure(path,hash,block.content,budget,remaining,{kind,offset:block.loc.start.offset,prefix,defer:true,outputBudget,recognizeTests});
   if(part.failed){for(const prior of prepared)prior.dispose?.();return {...part,details:[],occurrences:[],noScript:false};}
   prepared.push(part);
  }
  const details:string[]=[],testDetails:string[]=[],unresolved:Unresolved[]=[],occurrences:PrivateOccurrence[]=[];
  for(const part of prepared){part.finalize!();details.push(...part.details);testDetails.push(...(part.testDetails??[]));unresolved.push(...part.unresolved);occurrences.push(...part.occurrences);}
  budget.diagnostics=chargeAnalysis('analysis.diagnostics',budget.diagnostics,1,budget.operation);
  unresolved.push({path,reason:blocks.length?'sfc_semantics_unsupported':'sfc_no_script'});
  return {details,...(recognizeTests?{testDetails}:{}),unresolved,occurrences,failed:false,noScript:blocks.length===0};
 } finally {parseCache.clear();}
}
