import * as ts from 'typescript';
import { limit, type Budget } from './typescript';
import type { Unresolved } from './types';
import { chargeAnalysis } from './work-budget';
import { resourceRegistry } from '../resources/policy';

interface CallFact {name:string; position:number; title?:string; valid:boolean; nameValid:boolean}
/** Per-block facts, collected during the same bounded syntax walk as structural extraction. */
export class TestRecognition {
 private readonly bindings=new Map<string,number>();
 private readonly conflicts=new Map<string,number>();
 private readonly calls:CallFact[]=[];
 private factBytes=0;
 private bindingFacts=0;
 private disposed=false;
 dispose():void {if(this.disposed)return;this.disposed=true;this.budget.pendingTestBindings=(this.budget.pendingTestBindings??0)-this.bindingFacts;this.budget.pendingTestCalls=(this.budget.pendingTestCalls??0)-this.calls.length;}
 private chargeName(name:string):void {if(name.length>4096)limit();const bytes=Buffer.byteLength(name,'utf8');if(bytes>4096||this.factBytes+bytes>1024*1024)limit();this.factBytes+=bytes;this.budget.testFactBytes=chargeAnalysis('analysis.test_fact_bytes',this.budget.testFactBytes??0,bytes,this.budget.operation);}
 private markConflict(node:ts.Identifier):void {
  if(this.conflicts.has(node.text))return;
  // One fixed-size location per admitted binding. The bounded parent walk is charged;
  // it finds obvious wrappers only and does not resolve aliases or semantic bindings.
  if(this.factBytes+8>1024*1024)limit();
  this.factBytes+=8;this.budget.testFactBytes=chargeAnalysis('analysis.test_fact_bytes',this.budget.testFactBytes??0,8,this.budget.operation);
  let current:ts.Node=node;let position=node.getStart(this.source)+this.offset;
  for(let i=0;i<8&&current.parent;i++){
   this.budget.ast=chargeAnalysis('analysis.ast_nodes',this.budget.ast,1,this.budget.operation);
   const parent:ts.Node=current.parent;
   if(ts.isCallExpression(parent)&&parent.expression===current){position=parent.getStart(this.source)+this.offset;break;}
   if(((ts.isPropertyAccessExpression(parent)||ts.isElementAccessExpression(parent))&&parent.expression===current)||ts.isParenthesizedExpression(parent)||ts.isNonNullExpression(parent)||ts.isAsExpression(parent)||ts.isTypeAssertionExpression(parent)||ts.isSatisfiesExpression(parent)||(ts.isBinaryExpression(parent)&&parent.operatorToken.kind===ts.SyntaxKind.CommaToken)){current=parent;continue;}
   break;
  }
  this.conflicts.set(node.text,position);
 }
 // The call is visited before its receiver in the existing preorder walk. Only a
 // contiguous member chain that is the callee of that call can have a call fact.
 private memberHasRecordedCall(node:ts.Identifier):boolean {
  let current:ts.Node=node;
  for(let i=0;i<128&&current.parent;i++){
   this.budget.ast=chargeAnalysis('analysis.ast_nodes',this.budget.ast,1,this.budget.operation);
   const parent:ts.Node=current.parent;
   if((ts.isPropertyAccessExpression(parent)||ts.isElementAccessExpression(parent))&&parent.expression===current){current=parent;continue;}
   return current!==node&&ts.isCallExpression(parent)&&parent.expression===current;
  }
  return false;
 }
 constructor(private readonly source:ts.SourceFile,private readonly path:string,private readonly offset:number,private readonly budget:Budget,private readonly prefix:string) {
  // Inspect top-level statements once for imported bindings; this additional pass is charged.
  for(const statement of source.statements) {
   budget.ast=chargeAnalysis('analysis.ast_nodes',budget.ast,1,budget.operation);
   if(!ts.isImportDeclaration(statement)||!ts.isStringLiteral(statement.moduleSpecifier))continue;
   const module=statement.moduleSpecifier.text,clause=statement.importClause;
   if(!clause||clause.isTypeOnly||(module!=='node:test'&&module!=='vitest'))continue;
   const admit=(node:ts.Identifier)=>{const name=node.text;this.chargeName(name);this.budget.testBindings=this.budget.operation?.policy.laboratory?chargeAnalysis('analysis.test_bindings',this.budget.testBindings??0,1,this.budget.operation):(this.budget.testBindings??0)+1;if((this.budget.pendingTestBindings=(this.budget.pendingTestBindings??0)+1)>(this.budget.operation?.limit('analysis.test_bindings')??resourceRegistry['analysis.test_bindings'].legacy))limit();this.bindingFacts++;if(!this.bindings.has(name)&&this.bindings.size>=(this.budget.operation?.limit('analysis.test_bindings')??resourceRegistry['analysis.test_bindings'].legacy))limit();if(this.bindings.has(name))this.markConflict(node);this.bindings.set(name,(this.bindings.get(name)??0)+1)};
   if(module==='node:test'&&clause.name)admit(clause.name);
   if(clause.namedBindings&&ts.isNamedImports(clause.namedBindings))for(const item of clause.namedBindings.elements){budget.ast=chargeAnalysis('analysis.ast_nodes',budget.ast,1,budget.operation);if(!item.isTypeOnly&&['test','it'].includes(item.propertyName?.text??item.name.text))admit(item.name);}
  }
 }
 visit(node:ts.Node):void {
  if(ts.isIdentifier(node)&&this.bindings.has(node.text)) {
   const p=node.parent;
   const decl=(ts.isVariableDeclaration(p)||ts.isParameter(p)||ts.isFunctionDeclaration(p)||ts.isFunctionExpression(p)||ts.isClassDeclaration(p)||ts.isClassExpression(p)||ts.isBindingElement(p)||ts.isCatchClause(p)||ts.isImportEqualsDeclaration(p)||ts.isEnumDeclaration(p)||ts.isModuleDeclaration(p)||ts.isInterfaceDeclaration(p)||ts.isTypeAliasDeclaration(p)) && 'name' in p && p.name===node;
   const importOther=(ts.isImportClause(p)&&p.name===node)||(ts.isImportSpecifier(p)&&p.name===node)||(ts.isNamespaceImport(p)&&p.name===node);
   const directUse=(ts.isCallExpression(p)&&p.expression===node)||(((ts.isPropertyAccessExpression(p)||ts.isElementAccessExpression(p))&&p.expression===node)&&this.memberHasRecordedCall(node));
   if(!importOther&&!directUse&&!(ts.isImportSpecifier(p)&&p.propertyName===node))this.markConflict(node);
   // Count relevant imports separately; any other imported binding with this name is uncertain.
   if(decl)this.markConflict(node);
   if(importOther){let root:ts.Node=p;while(root.parent&&!ts.isImportDeclaration(root))root=root.parent;if(ts.isImportDeclaration(root)&&ts.isStringLiteral(root.moduleSpecifier)){
    const supported=(root.moduleSpecifier.text==='node:test'&&ts.isImportClause(p)&&!p.isTypeOnly)||(ts.isImportSpecifier(p)&&!p.isTypeOnly&&['node:test','vitest'].includes(root.moduleSpecifier.text)&&['test','it'].includes(p.propertyName?.text??p.name.text)&&!root.importClause?.isTypeOnly);
    if(!supported)this.markConflict(node);
   }}
   let ancestor:ts.Node=node;while(ancestor.parent&&(ts.isObjectLiteralExpression(ancestor.parent)||ts.isArrayLiteralExpression(ancestor.parent)||ts.isPropertyAssignment(ancestor.parent)||ts.isShorthandPropertyAssignment(ancestor.parent)||ts.isSpreadAssignment(ancestor.parent)||ts.isSpreadElement(ancestor.parent)||ts.isParenthesizedExpression(ancestor.parent)))ancestor=ancestor.parent;
   if(ancestor.parent&&(ts.isForOfStatement(ancestor.parent)||ts.isForInStatement(ancestor.parent))&&ancestor.parent.initializer===ancestor)this.markConflict(node);
   if(ancestor.parent&&ts.isBinaryExpression(ancestor.parent)&&ancestor.parent.left===ancestor&&ancestor.parent.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&ancestor.parent.operatorToken.kind<=ts.SyntaxKind.LastAssignment)this.markConflict(node);
   if((ts.isBinaryExpression(p)&&p.left===node&&p.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&p.operatorToken.kind<=ts.SyntaxKind.LastAssignment)||((ts.isPrefixUnaryExpression(p)||ts.isPostfixUnaryExpression(p))&&[ts.SyntaxKind.PlusPlusToken,ts.SyntaxKind.MinusMinusToken].includes(p.operator)))this.markConflict(node);
  }
  if(!ts.isCallExpression(node))return;
  let callee:ts.Expression=node.expression;while(ts.isPropertyAccessExpression(callee)||ts.isElementAccessExpression(callee))callee=callee.expression;
  if(!ts.isIdentifier(callee)||!this.bindings.has(callee.text))return;
  if(!this.budget.operation?.policy.laboratory&&this.calls.length>=resourceRegistry['analysis.test_calls'].legacy)limit();
  this.chargeName(callee.text);this.budget.testCalls=this.budget.operation?.policy.laboratory?chargeAnalysis('analysis.test_calls',this.budget.testCalls??0,1,this.budget.operation):(this.budget.testCalls??0)+1;if((this.budget.pendingTestCalls=(this.budget.pendingTestCalls??0)+1)>(this.budget.operation?.limit('analysis.test_calls')??resourceRegistry['analysis.test_calls'].legacy))limit();
  const pos=node.getStart(this.source)+this.offset;
  const direct=ts.isIdentifier(node.expression)&&!node.questionDotToken&&ts.isExpressionStatement(node.parent)&&ts.isSourceFile(node.parent.parent);
  const title=node.arguments[0];const titleText=title&&ts.isStringLiteral(title)&&title.text.length<=128?title.text:undefined;
  const nameValid=titleText!==undefined&&/^[A-Za-z0-9](?:[A-Za-z0-9 _.(\)#%\-]*[A-Za-z0-9_.()#%\-])?$/.test(titleText);
  if(nameValid&&titleText!==undefined)this.chargeName(titleText);
  const valid=direct&&node.arguments.length===2&&!!node.arguments[1]&&(ts.isArrowFunction(node.arguments[1])||ts.isFunctionExpression(node.arguments[1]));
  this.calls.push({name:callee.text,position:pos,...(nameValid?{title:titleText}:{}),valid,nameValid});
 }
 finish(output:Unresolved[],remaining:{remaining:number}):string[] {
  const candidates=new Map<string,CallFact[]>();
  const diag=(reason:string,position:number)=>{this.budget.diagnostics=chargeAnalysis('analysis.diagnostics',this.budget.diagnostics,1,this.budget.operation);output.push({path:this.path,reason,position})};
  for(const call of this.calls){
   if(this.bindings.get(call.name)!==1||this.conflicts.has(call.name)){diag('ambiguous_test_binding',call.position);continue}
   if(!call.valid){diag('unsupported_test_call',call.position);continue}
   if(!call.nameValid||call.title===undefined){diag('unsupported_test_name',call.position);continue}
   const detail=this.prefix?`${this.prefix}.${call.title}`:call.title;let list=candidates.get(detail);if(!list)candidates.set(detail,list=[]);list.push(call);
  }
  for(const position of this.conflicts.values())diag('ambiguous_test_binding',position);
  const accepted:string[]=[];
  for(const [detail,calls] of candidates){if(calls.length!==1){for(const call of calls)diag('ambiguous_test_identity',call.position);continue}this.budget.symbols=chargeAnalysis('analysis.symbols',this.budget.symbols,1,this.budget.operation);let pathBytes=0;for(const c of this.path)pathBytes+=(c==='#'||c==='%')?3:Buffer.byteLength(c,'utf8');let detailBytes=0;for(const c of detail)detailBytes+=/^[A-Za-z0-9_.!~*'()\-]$/.test(c)?1:Buffer.byteLength(c,'utf8')*3;const bytes=2*(6+pathBytes+detailBytes);remaining.remaining-=bytes;if(remaining.remaining<0)limit();accepted.push(detail)}
  this.dispose();return accepted;
 }
}
