import * as ts from 'typescript';
import { preflightStructure } from '../graph/preflight';
import { InfrastructureError } from '../infrastructure/errors';

/** Internal config syntax projection. Filesystem authorization and hash binding belong to intake. */
export type ConfigProjection = {ok:true; compilerOptions:Record<string,unknown>} | {ok:false; reason:'invalid_config'|'unsupported_config'};
const MAX=1024*1024;
export function parseObservedConfig(text:string):ConfigProjection {
 if(typeof text!=='string') throw new InfrastructureError('INVALID_CONTRACT','Invalid configuration input.');
 if(text.length>MAX || Buffer.byteLength(text,'utf8')>MAX) throw new InfrastructureError('ANALYZER_LIMIT','Analyzer resource limit exceeded.');
 const source=ts.parseJsonText('config.json',text);
 const diagnostics=(source as ts.JsonSourceFile & {parseDiagnostics:readonly ts.Diagnostic[]}).parseDiagnostics;
 if(!Array.isArray(diagnostics)||diagnostics.length) return {ok:false,reason:'invalid_config'};
 const first=source.statements[0];
 if(source.statements.length!==1||!first||!ts.isExpressionStatement(first))return {ok:false,reason:'invalid_config'};
 let count=1; const pending:Array<{node:ts.Node;depth:number}>=[{node:first.expression,depth:0}];
 const admit=(node:ts.Node,depth:number):void=>{if(++count>10000||depth>64)throw new InfrastructureError('ANALYZER_LIMIT','Analyzer resource limit exceeded.');pending.push({node,depth});};
 while(pending.length){const {node,depth}=pending.pop()!;
  if(ts.isObjectLiteralExpression(node)){const keys=new Set<string>();for(const member of node.properties){if(!ts.isPropertyAssignment(member)||!ts.isStringLiteral(member.name))return {ok:false,reason:'invalid_config'};if(++count>10000||depth+1>64)throw new InfrastructureError('ANALYZER_LIMIT','Analyzer resource limit exceeded.');const key=member.name.text;if(keys.has(key))return {ok:false,reason:'invalid_config'};keys.add(key);admit(member.initializer,depth+1);}}
  else if(ts.isArrayLiteralExpression(node)){for(const child of node.elements)admit(child,depth+1);}
 }
 const parsed=ts.parseConfigFileTextToJson('config.json',text);
 if(parsed.error||!parsed.config||typeof parsed.config!=='object'||Array.isArray(parsed.config))return {ok:false,reason:'invalid_config'};
 try{preflightStructure(parsed.config,MAX);}catch(e){if(e instanceof InfrastructureError&&(e.code==='GRAPH_LIMIT'||e.code==='YAML_LIMIT'))throw new InfrastructureError('ANALYZER_LIMIT','Analyzer resource limit exceeded.');return {ok:false,reason:'invalid_config'};}
 const config=parsed.config as Record<string,unknown>;
 const allowedTop=new Set(['compilerOptions','files','include','exclude','compileOnSave']);
 if(Object.keys(config).some(k=>!allowedTop.has(k)))return {ok:false,reason:'unsupported_config'};
 for(const field of ['files','include','exclude'])if(config[field]!==undefined&&(!Array.isArray(config[field])||!(config[field] as unknown[]).every(x=>typeof x==='string')))return {ok:false,reason:'invalid_config'};
 if(config.compileOnSave!==undefined&&typeof config.compileOnSave!=='boolean')return {ok:false,reason:'invalid_config'};
 const raw=Object.hasOwn(config,'compilerOptions')?config.compilerOptions:{};if(!raw||typeof raw!=='object'||Array.isArray(raw))return {ok:false,reason:'invalid_config'};
 const options=raw as Record<string,unknown>;const allowed=new Set(['moduleResolution','module','baseUrl','paths']);
 if(Object.keys(options).some(k=>!allowed.has(k)))return {ok:false,reason:'unsupported_config'};
 if(options.moduleResolution!==undefined&&(typeof options.moduleResolution!=='string'||!['node','node10','bundler'].includes(options.moduleResolution.toLowerCase())))return {ok:false,reason:'unsupported_config'};
 if(options.module!==undefined&&(typeof options.module!=='string'||!['esnext','preserve','commonjs'].includes(options.module.toLowerCase())))return {ok:false,reason:'unsupported_config'};
 if(typeof options.moduleResolution==='string' && options.moduleResolution.toLowerCase()==='bundler' && typeof options.module==='string' && options.module.toLowerCase()==='commonjs')return {ok:false,reason:'unsupported_config'};
 if(options.baseUrl!==undefined&&typeof options.baseUrl!=='string')return {ok:false,reason:'invalid_config'};
 if(options.paths!==undefined){if(!options.paths||typeof options.paths!=='object'||Array.isArray(options.paths))return {ok:false,reason:'invalid_config'};const entries=Object.entries(options.paths as Record<string,unknown>);if(entries.length>128)throw new InfrastructureError('ANALYZER_LIMIT','Analyzer resource limit exceeded.');let targets=0;for(const [key,value] of entries){if((key.match(/\*/g)?.length??0)>1||!Array.isArray(value)||value.length===0||!value.every(x=>typeof x==='string'&&x.length>0))return {ok:false,reason:'unsupported_config'};targets+=value.length;if(targets>512)throw new InfrastructureError('ANALYZER_LIMIT','Analyzer resource limit exceeded.');if(value.some(x=>(x.match(/\*/g)?.length??0)>1))return {ok:false,reason:'unsupported_config'};}}
 return {ok:true,compilerOptions:options};
}
