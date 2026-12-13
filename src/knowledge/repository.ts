import { operationBudget } from '../resources/transaction-admission';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { isWellFormedText } from '../contracts/identities';
import type { RecordType } from '../contracts/models';
import { readBytes, MAX_FILE_BYTES } from '../infrastructure/filesystem';
import { DirectoryObservationIndex, normalizeRelative, resolveProjectRoot, resolveRelative, type ProjectRoot } from '../infrastructure/paths';
import { parseYaml } from '../infrastructure/yaml';
import { PersistenceLimitError, validateKnowledgeRecordType } from '../validation/validator';
import { createKnowledgeIndex, type KnowledgeIndex, type LocatedRecord } from './index';
import { InfrastructureError } from '../infrastructure/errors';
import { candidateKnowledgeRecords, resourceRegistry, ResourceLimitError, type ResourceDiagnostic } from '../resources/policy';

export const KNOWLEDGE_MAX_ENTRIES = resourceRegistry['knowledge.directory_entries'].legacy;
export const KNOWLEDGE_MAX_RECORDS = resourceRegistry['knowledge.records'].legacy;
export const KNOWLEDGE_MAX_BYTES = resourceRegistry['knowledge.raw_bytes'].legacy;
export const KNOWLEDGE_MAX_PATH_ENTRIES = resourceRegistry['knowledge.path_visits'].legacy;
const dirs: Readonly<Record<string, RecordType>> = Object.freeze({architecture:'architecture',capabilities:'capability',features:'feature',requirements:'requirement',decisions:'decision',apis:'api','database/entities':'entity','database/tables':'database_table','database/mappings':'database_mapping','database/migrations':'migration','database/procedures':'procedure'});
const secret = /^(?:\.env.*|\.npmrc|\.netrc|\.pypirc|credentials(?:\..*)?|id_(?:rsa|dsa|ecdsa|ed25519)(?:\..*)?|.*\.(?:pem|key|p12|pfx))$/i;
type Identity = {dev:number; ino:number; mtimeMs:number};
type FileIdentity = Identity & {size:number; ctimeMs:number};
export interface KnowledgeLoadHooks { beforeAbsentLookup?: (identity:string) => void | Promise<void>; beforeRead?: (identity:string) => void | Promise<void>; beforeFinish?: () => void | Promise<void> }
export type KnowledgeLoadResult = { status:'loaded'; index:KnowledgeIndex } |
 { status:'missing'|'incomplete'|'invalid'|'inaccessible'|'limit'; code:string; resource?: Readonly<ResourceDiagnostic> };
class Stop { constructor(readonly status: Exclude<KnowledgeLoadResult['status'],'loaded'>, readonly code:string) {} }
const stop = (status: Stop['status'], code:string): never => { throw new Stop(status,code); };
const cmp = (a:string,b:string) => a < b ? -1 : a > b ? 1 : 0;

/** Fixed-layout read-only load. No partial index is returned on any uncertainty. */
export async function loadKnowledgeRepository(callerRoot: ProjectRoot, hooks: KnowledgeLoadHooks = {}): Promise<KnowledgeLoadResult> {
 const budget = operationBudget('knowledge.load');
 const maximumImage = budget.policy.scaled ? budget.limit('storage.knowledge_record.bytes') : MAX_FILE_BYTES;
 const directoryIndex = budget.policy.scaled ? new DirectoryObservationIndex({budget,phase:'discovery'}) : undefined;
 let bytes = 0;
 const countPathEntry = () => budget.charge('knowledge.path_visits', 1, 'DIRECTORY_LIMIT', 'Directory inspection limit exceeded.');
 try {
  if (!callerRoot) return stop('inaccessible','root');
  const captured = callerRoot.canonical;
  if (typeof captured !== 'string') return stop('inaccessible','root');
  const resolved = await resolveProjectRoot(captured);
  if (resolved.canonical !== captured) return stop('inaccessible','root');
  const root = Object.freeze({canonical:resolved.canonical});
  // Observation imports this module's limits. Resolve the guard only after
  // this module has initialized and the repository has admitted the root.
  const { guardUpgradeMarker }: typeof import('../sync/observation') = require('../sync/observation');
  const checkUpgrade = () => guardUpgradeMarker(root)();
  await checkUpgrade();
  const tracked = new Map<string, Identity>();
  const listings = new Map<string, readonly string[]>();
  async function check(identity:string, expected?:Identity): Promise<Identity> {
   const absolute = identity ? await resolveRelative(root,identity,false,KNOWLEDGE_MAX_ENTRIES,countPathEntry,directoryIndex) : root.canonical;
   const stat = await fs.lstat(absolute);
   if (stat.isSymbolicLink() || !stat.isDirectory() || (expected && (stat.dev !== expected.dev || stat.ino !== expected.ino || stat.mtimeMs !== expected.mtimeMs)) || (!identity && await fs.realpath(absolute) !== root.canonical)) return stop('inaccessible','directory_changed');
   return {dev:stat.dev,ino:stat.ino,mtimeMs:stat.mtimeMs};
  }
  async function checkAll(): Promise<void> { for (const [p,id] of tracked) await check(p,id); }
  async function entries(identity:string): Promise<string[]> {
   await checkAll(); const absolute = identity ? await resolveRelative(root,identity,false,KNOWLEDGE_MAX_ENTRIES,countPathEntry,directoryIndex) : root.canonical;
   const names:string[] = []; const dir = await fs.opendir(absolute,{encoding:'buffer'} as any);
   for await (const entry of dir) {
    try { budget.charge('knowledge.directory_entries', 1, 'DIRECTORY_LIMIT', 'Directory inspection limit exceeded.'); }
    catch (error) { if (budget.policy.scaled && error instanceof ResourceLimitError) throw error; return stop('limit','entries'); }
    const raw = entry.name as unknown as Buffer;
    let name:string; try { name = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw); } catch { return stop('invalid','unsafe_name'); }
    if (!Buffer.from(name,'utf8').equals(raw) || !isWellFormedText(name)) return stop('invalid','unsafe_name');
    try { normalizeRelative(name); } catch { return stop('invalid','unsafe_name'); }
    names.push(name);
   }
   await checkAll(); names.sort(cmp);
   const folded = new Set<string>(); for (const name of names) { const key=name.toLowerCase(); if (folded.has(key)) return stop('invalid','case_collision'); folded.add(key); }
   const initial = listings.get(identity);
   if (initial) {
    if (names.length !== initial.length || names.some((name,i)=>name!==initial[i])) return stop('inaccessible','directory_changed');
   } else listings.set(identity,names);
   return names;
  }
  async function proveMissing(parent:string, name:string): Promise<void> {
   await checkAll();
   const absolute = parent ? await resolveRelative(root,parent,false,KNOWLEDGE_MAX_ENTRIES,countPathEntry,directoryIndex) : root.canonical;
   await hooks.beforeAbsentLookup?.(parent ? `${parent}/${name}` : name);
   let missing = false;
   try { await fs.lstat(path.join(absolute,name)); }
   catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') missing = true; }
   await checkUpgrade();
   await checkAll();
   if (!missing) return stop('inaccessible','absence_unproven');
  }
  tracked.set('',await check(''));
  const rootNames = await entries('');
  if (!rootNames.includes('project-knowledge')) {
   if (rootNames.some(x=>x.toLowerCase()==='project-knowledge')) return stop('invalid','case_mismatch');
   await proveMissing('','project-knowledge');
   return {status:'missing',code:'repository_missing'};
  }
  tracked.set('project-knowledge',await check('project-knowledge'));
  const base='project-knowledge'; const top=await entries(base);
  const allowedTop=['global.yaml','architecture','capabilities','features','requirements','decisions','apis','database','graph'];
  if (top.some(n=>!allowedTop.includes(n))) return stop('invalid','unexpected_entry');
  const missingTop=allowedTop.filter(n=>!top.includes(n));
  if (missingTop.length) { for (const n of missingTop) await proveMissing(base,n); return stop('incomplete','missing_location'); }
  tracked.set(`${base}/database`,await check(`${base}/database`));
  tracked.set(`${base}/graph`,await check(`${base}/graph`));
  const db=await entries(`${base}/database`); const expectedDb=['entities','tables','mappings','migrations','procedures'];
  if (db.some(n=>!expectedDb.includes(n))) return stop('invalid','unexpected_entry');
  const missingDb=expectedDb.filter(n=>!db.includes(n));
  if (missingDb.length) { for (const n of missingDb) await proveMissing(`${base}/database`,n); return stop('incomplete','missing_location'); }
  const candidates: Array<{identity:string; type:RecordType}> = [{identity:`${base}/global.yaml`,type:'project'}];
  for (const [dir,type] of Object.entries(dirs)) {
   const identity=`${base}/${dir}`; tracked.set(identity,await check(identity));
   for (const name of await entries(identity)) {
    if (secret.test(name) || !name.endsWith('.yaml') || name.startsWith('.')) return stop('invalid','unexpected_entry');
    candidates.push({identity:`${identity}/${name}`,type});
    if (budget.policy.scaled) budget.checkCeiling('knowledge.records', candidateKnowledgeRecords, candidates.length,
      'lower_bound', 'KNOWLEDGE_LIMIT', 'Managed Knowledge model records.');
    else if (candidates.length > KNOWLEDGE_MAX_RECORDS) return stop('limit','records');
   }
  }
  // Preflight sizes to avoid parsing a collection already known to exceed the budget.
  let declaredBytes=0;
  for (const c of candidates) {
   await checkAll();
   const file=await resolveRelative(root,c.identity,false,KNOWLEDGE_MAX_ENTRIES,countPathEntry,directoryIndex);
   const stat=await fs.lstat(file);
   if (!stat.isFile() || stat.isSymbolicLink()) return stop('invalid','unsafe_file');
   declaredBytes+=stat.size;
   if (stat.size > maximumImage || declaredBytes > KNOWLEDGE_MAX_BYTES) return stop('limit','bytes');
  }
  const records:LocatedRecord[]=[]; const observed = new Map<string,FileIdentity>();
  for (const c of candidates) {
   await checkAll();
   const file=await resolveRelative(root,c.identity,false,KNOWLEDGE_MAX_ENTRIES,countPathEntry,directoryIndex); const before=await fs.lstat(file);
   if (!before.isFile() || before.isSymbolicLink()) return stop('invalid','unsafe_file');
   if (before.size > maximumImage || before.size > KNOWLEDGE_MAX_BYTES-bytes) return stop('limit','bytes');
   await hooks.beforeRead?.(c.identity); await checkUpgrade(); await checkAll();
   const data=await readBytes(root,c.identity,{kind:'managed'},Math.min(maximumImage,KNOWLEDGE_MAX_BYTES-bytes),
    KNOWLEDGE_MAX_ENTRIES,countPathEntry,{dev:before.dev,ino:before.ino},undefined,directoryIndex,budget);
   budget.charge('knowledge.raw_bytes', data.length, 'FILE_TOO_LARGE', 'Knowledge collection exceeds its raw byte limit.');
   bytes+=data.length;
   const after=await fs.lstat(file); await checkAll();
   if (!after.isFile() || before.dev!==after.dev || before.ino!==after.ino || before.size!==after.size || before.mtimeMs!==after.mtimeMs || before.ctimeMs!==after.ctimeMs) return stop('inaccessible','file_changed');
   observed.set(c.identity,{dev:after.dev,ino:after.ino,size:after.size,mtimeMs:after.mtimeMs,ctimeMs:after.ctimeMs});
   let text:string; try { text=new TextDecoder('utf-8',{fatal:true}).decode(data); } catch { return stop('invalid','invalid_utf8'); }
   let record; try {
    record=validateKnowledgeRecordType(c.type,parseYaml(text,{artifact:'knowledge_record', budget:budget.child('artifact.parse')}),
     budget.child('artifact.validate'));
   } catch (e) { if (budget.policy.scaled && e instanceof ResourceLimitError) throw e; if (e instanceof InfrastructureError && e.code === 'YAML_LIMIT') return stop('limit','yaml'); return stop('invalid','record'); }
   records.push({path:c.identity,record});
  }
  await hooks.beforeFinish?.(); await checkUpgrade(); await checkAll();
  // The paths read above were chosen from physical listings. Confirm those
  // same namespaces once before loading an index, even if the stamps agree.
  for (const identity of listings.keys()) await entries(identity);
  for (const [identity,old] of observed) {
   const file=await resolveRelative(root,identity,false,KNOWLEDGE_MAX_ENTRIES,countPathEntry,directoryIndex); const now=await fs.lstat(file);
   if (!now.isFile() || now.isSymbolicLink() || now.dev!==old.dev || now.ino!==old.ino || now.size!==old.size || now.mtimeMs!==old.mtimeMs || now.ctimeMs!==old.ctimeMs) return stop('inaccessible','file_changed');
  }
  await checkAll();
  let index: KnowledgeIndex;
  try { index=createKnowledgeIndex(records,budget.child('knowledge.index')); } catch (e) {
   if (budget.policy.scaled && (e instanceof ResourceLimitError || e instanceof PersistenceLimitError) && e.resource) {
    return {status:'limit',code:'structured_data',resource:e.resource};
   }
   if (e instanceof PersistenceLimitError || (e instanceof InfrastructureError && e.code === 'KNOWLEDGE_LIMIT')) return stop('limit','structured_data');
   return stop('invalid','duplicate_or_invalid');
  }
  await checkAll();
  await checkUpgrade();
  return {status:'loaded',index};
 } catch (e) {
  if (e instanceof Stop) return {status:e.status,code:e.code};
  if (budget.policy.scaled && e instanceof ResourceLimitError) return {status:'limit',code:e.code,resource:e.resource};
  if (e instanceof InfrastructureError && e.code === 'RECOVERY_REQUIRED') return {status:'inaccessible',code:e.code};
  if (e instanceof InfrastructureError && (e.code === 'DIRECTORY_LIMIT' || e.code === 'FILE_TOO_LARGE')) return {status:'limit',code:'resource_limit'};
  return {status:'inaccessible',code:'filesystem'};
 } finally { directoryIndex?.clear(); }
}
