import * as ts from 'typescript';
import { TestRecognition } from './test-recognition';
import { InfrastructureError } from '../infrastructure/errors';
import type { OccurrenceKind, Unresolved } from './types';
import { chargeAnalysis } from './work-budget';
import type { OperationBudget } from '../resources/budget';

export interface Budget { operation?:OperationBudget; ast:number; occurrences:number; symbols:number; diagnostics:number; testBindings?:number; testCalls?:number; testFactBytes?:number; pendingTestBindings?:number; pendingTestCalls?:number }
export interface PrivateOccurrence { path:string; hash:string; kind:OccurrenceKind; position:number; specifier?:string }
export function limit():never { throw new InfrastructureError('ANALYZER_LIMIT','Analyzer resource limit exceeded.'); }
function diagnostic(b:Budget, output:Unresolved[], item:Unresolved):void { b.diagnostics=chargeAnalysis('analysis.diagnostics',b.diagnostics,1,b.operation); output.push(item); }
export function kindFor(path:string):ts.ScriptKind {
 const ext=path.slice(path.lastIndexOf('.')).toLowerCase();
 return ext === '.jsx' ? ts.ScriptKind.JSX : ext === '.tsx' ? ts.ScriptKind.TSX : ['.ts','.mts','.cts'].includes(ext) ? ts.ScriptKind.TS : ts.ScriptKind.JS;
}
/** Pure syntax projection: never emits observations or graph edges. */
export function parseStructure(path:string,hash:string,text:string,b:Budget,remainingOutputBytes=Infinity, options?:{kind?:ts.ScriptKind; offset?:number; prefix?:string; defer?:boolean; outputBudget?:{remaining:number}; recognizeTests?:boolean}): {details:string[]; unresolved:Unresolved[]; occurrences:PrivateOccurrence[]; failed:boolean; testDetails?:string[]; finalize?:()=>void; dispose?:()=>void} {
 const details:string[]=[]; const unresolved:Unresolved[]=[]; const occurrences:PrivateOccurrence[]=[]; const testDetails:string[]=[];
 let source:ts.SourceFile;
 try { source=ts.createSourceFile(path,text,ts.ScriptTarget.ES2022,true,options?.kind ?? kindFor(path)); }
 catch { throw new InfrastructureError('ANALYZER_PARSER','Unable to parse source.'); }
 // parseDiagnostics is an internal 5.9.3 SourceFile property. Version pinned in package.json.
 const diagnostics=(source as ts.SourceFile & {parseDiagnostics:readonly ts.Diagnostic[]}).parseDiagnostics;
 if (!Array.isArray(diagnostics)) throw new InfrastructureError('ANALYZER_PARSER','Parser diagnostics unavailable.');
 if (diagnostics.length) { diagnostic(b,unresolved,{path,reason:'syntax_error',position:(diagnostics[0].start ?? 0)+(options?.offset ?? 0)}); return {details,unresolved,occurrences,failed:true}; }
 const recognition=options?.recognizeTests ? new TestRecognition(source,path,options.offset??0,b,options.prefix??'') : undefined;
 type Candidate={parent:Candidate|null; name:string; encodedBytes:number; positions:number[]; children:Map<string,Candidate>};
 const roots=new Map<string,Candidate>(); const ordered:Candidate[]=[];
 // encodeURIComponent emits safe ASCII literally and percent-encodes UTF-8 bytes otherwise.
 function encodedLength(name:string):number {
  let length=0;
  for(const ch of name) length += /^[A-Za-z0-9_.!~*'()\-]$/.test(ch) ? 1 : Buffer.byteLength(ch,'utf8')*3;
  return length;
 }
 function add(name:ts.Node | undefined,parent:Candidate|null,pos:number):Candidate | undefined {
  if (!name || !ts.isIdentifier(name)) { diagnostic(b,unresolved,{path,reason:'unsupported_name',position:pos}); return; }
  const siblings=parent ? parent.children : roots; let entry=siblings.get(name.text);
  if (!entry) { entry={parent,name:name.text,encodedBytes:(parent ? parent.encodedBytes+1 : 0)+encodedLength(name.text),positions:[],children:new Map()}; siblings.set(name.text,entry); ordered.push(entry); }
  entry.positions.push(pos); return entry;
 }
 function occurrence(kind:OccurrenceKind,node:ts.Node,target:ts.Expression | undefined):void {
  b.occurrences=chargeAnalysis('analysis.occurrences',b.occurrences,1,b.operation);
  const position=node.getStart(source)+(options?.offset ?? 0); const literal=target && ts.isStringLiteral(target) ? target.text : undefined;
  occurrences.push({path,hash,kind,position,...(literal === undefined ? {} : {specifier:literal})});
  diagnostic(b,unresolved,{path,kind,position,reason:literal === undefined ? 'nonliteral_target' : kind === 'require_candidate' ? 'shadowable_require_not_attempted' : 'resolution_not_attempted'});
 }
 type Work={node:ts.Node; depth:number; qualification:Candidate|null; declarations:boolean};
 b.ast=chargeAnalysis('analysis.ast_nodes',b.ast,1,b.operation);
 const stack:Work[]=[{node:source,depth:0,qualification:null,declarations:true}];
 while(stack.length) {
  const {node,depth,qualification,declarations}=stack.pop()!;
  recognition?.visit(node);
  // These accessor parameter forms are grammar errors not included in parseDiagnostics.
  const modifiers=ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
  const accessibility=modifiers?.filter(m => m.kind===ts.SyntaxKind.PublicKeyword || m.kind===ts.SyntaxKind.PrivateKeyword || m.kind===ts.SyntaxKind.ProtectedKeyword).length ?? 0;
  if ((ts.isGetAccessorDeclaration(node) && node.parameters.length !== 0) || (ts.isSetAccessorDeclaration(node) && node.parameters.length !== 1) || accessibility > 1) {
   const errors:Unresolved[]=[]; diagnostic(b,errors,{path,reason:'unsupported_grammar',position:node.getStart(source)+(options?.offset ?? 0)});
   recognition?.dispose();return {details:[],unresolved:errors,occurrences:[],failed:true};
  }
  if (ts.isImportDeclaration(node)) occurrence(node.importClause?.isTypeOnly ? 'import_type' : node.importClause ? 'import' : 'import_side_effect',node,node.moduleSpecifier);
  else if (ts.isExportDeclaration(node) && node.moduleSpecifier) occurrence('export_from',node,node.moduleSpecifier);
  else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) occurrence('import_equals',node,node.moduleReference.expression);
  else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) occurrence('dynamic_import',node,node.arguments[0]);
  else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'require') occurrence('require_candidate',node,node.arguments[0]);
  let childQual=qualification; let childDeclarations=false;
  if (declarations && (ts.isClassDeclaration(node)||ts.isFunctionDeclaration(node)||ts.isInterfaceDeclaration(node)||ts.isTypeAliasDeclaration(node)||ts.isEnumDeclaration(node)||ts.isModuleDeclaration(node))) {
   const q=add(node.name,qualification,node.getStart(source)+(options?.offset ?? 0));
   if (q && (ts.isClassDeclaration(node)||ts.isModuleDeclaration(node))) { childQual=q; childDeclarations=true; }
  } else if (declarations && ts.isVariableDeclaration(node)) add(node.name,qualification,node.getStart(source)+(options?.offset ?? 0));
  else if (declarations && (ts.isMethodDeclaration(node)||ts.isPropertyDeclaration(node)||ts.isGetAccessorDeclaration(node)||ts.isSetAccessorDeclaration(node))) add(node.name,qualification,node.getStart(source)+(options?.offset ?? 0));
  else if (ts.isSourceFile(node)||ts.isModuleBlock(node)||ts.isVariableStatement(node)||ts.isVariableDeclarationList(node)) childDeclarations=declarations;
  const children:ts.Node[]=[]; ts.forEachChild(node,child=>{b.ast=chargeAnalysis('analysis.ast_nodes',b.ast,1,b.operation);if(depth+1>128)limit(); children.push(child);});
  for(let i=children.length-1;i>=0;i--) stack.push({node:children[i],depth:depth+1,qualification:childQual,declarations:childDeclarations});
 }
 const finalize=()=>{
 const admitted:Candidate[]=[];
 // Resolve all ambiguous occurrences before accounting or materializing success identities.
 for(const entry of ordered) {
  if(entry.positions.length!==1) { for(const position of entry.positions) diagnostic(b,unresolved,{path,reason:'ambiguous_declaration',position}); continue; }
  b.symbols=chargeAnalysis('analysis.symbols',b.symbols,1,b.operation);
  admitted.push(entry);
 }
 const base=Buffer.byteLength(`SYM:${path.replace(/%/g,'%25').replace(/#/g,'%23')}#`,'utf8');
 let minimum=0;
 for(const entry of admitted) {
  // Every emitted symbol identity occurs once in a node and once in an edge.
  minimum+=2*(base+entry.encodedBytes+(options?.prefix ? options.prefix.length+1 : 0));
  if(minimum>(options?.outputBudget?.remaining ?? remainingOutputBytes)) limit();
 }
 if(options?.outputBudget) options.outputBudget.remaining-=minimum;
 for(const entry of admitted) {
  const parts:string[]=[]; for(let cursor:Candidate|null=entry;cursor;cursor=cursor.parent) parts.push(cursor.name);
  details.push((options?.prefix ? options.prefix+'.' : '')+parts.reverse().join('.'));
 }
 if(recognition) testDetails.push(...recognition.finish(unresolved,options?.outputBudget??{remaining:remainingOutputBytes-minimum}));
 };
 if (!options?.defer) finalize();
 return {details,unresolved,occurrences,failed:false,...(options?.recognizeTests?{testDetails}:{}),...(options?.defer ? {finalize,dispose:()=>recognition?.dispose()} : {})};
}
