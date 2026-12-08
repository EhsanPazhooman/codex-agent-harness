
import { InfrastructureError } from '../infrastructure/errors';
import { activeCandidateBudget, assertCandidateBinding } from '../resources/transaction-admission';
import type { ProjectRoot } from '../infrastructure/paths';
import { serializePublishedYaml } from '../infrastructure/yaml';
import { createKnowledgeIndex } from '../knowledge';
import { incrementalFramework, incrementalTargets, originalImages, verifyOriginals } from './incremental-layout';
import { checkLock } from './journal';
import { readIncrementalLease, type SyncLock } from './index';
import { sameIdentity, uncertain } from './observation';
import { HARNESS, LOCK, PLAN, STATE, SNAPSHOT, recordLeaf } from './paths';
import { INDEX, NEW, NEXT, OLD, RECOVERY_LOCK, WITNESS, TransactionBudget, TransactionFiles } from './transaction-fs';

export async function publishIndexUnderLease(root: ProjectRoot, lock: SyncLock) {
  const lease = readIncrementalLease(lock);
  const files = new TransactionFiles(root,new TransactionBudget(),true);
  const capacity = activeCandidateBudget();
  if (capacity) files.enableV2();
  await incrementalFramework(files,lease.rootStat);
  if (!sameIdentity(files.fact(HARNESS) ?? uncertain(),lease.harnessStat) ||
      [PLAN,NEXT,RECOVERY_LOCK,OLD,NEW,WITNESS].some(path => files.fact(path))) return uncertain();
  await checkLock(files,lease);
  if (!await files.derivedIndexTempAbsent()) {
    throw new InfrastructureError('INDEX_TEMP_CONFLICT','Derived index temporary file exists.');
  }
  if (!await files.discover(SNAPSHOT)) return uncertain();
  const paths = await incrementalTargets(files);
  const old = await originalImages(files,paths);
  if (capacity) assertCandidateBinding(root, old.model.snapshot.project_context, lease.rootStat, 'index');
  const originalIndex = old.originals.get(INDEX);
  const inputs = new Map(old.originals);
  inputs.delete(INDEX);
  const inputFingerprint = files.budget.hash(Buffer.from(JSON.stringify(['ip13-derived-input-v1',
    [...inputs].map(([path,{image}]) => [path,image.sha256,image.size_bytes]),
  ])));
  const records = createKnowledgeIndex(old.model.records).all().map(({path,record}) => {
    recordLeaf(path);
    return {id:record.id,type:record.type,path};
  });
  const doc = {schema_version:1,kind:'derived_knowledge_index',basis:'stored_model',input_fingerprint:inputFingerprint,records};
  const bytes = Buffer.from(serializePublishedYaml(doc, 'knowledge_index'));
  const sha256 = files.budget.hash(bytes);
  const changed = !originalIndex || !(await files.read(INDEX)).equals(bytes);

  async function verify(includeIndex: boolean) {
    await checkLock(files,lease);
    await verifyOriginals(files,includeIndex ? old.originals : inputs);
    if (old.stateBytes && !(await files.read(STATE)).equals(old.stateBytes)) return uncertain();
    await checkLock(files,lease);
    await files.guard(LOCK);
  }
  await verify(true);
  if (changed) {
    try { await files.publishDerivedIndex(lock,bytes,() => verify(true)); }
    catch (error) {
      if (error instanceof InfrastructureError) throw error;
      throw new InfrastructureError('INDEX_WRITE_FAILURE','Derived index publication failed.');
    }
    await verify(false);
    if (!(await files.read(INDEX)).equals(bytes)) return uncertain();
    await checkLock(files,lease);
  }
  return {basis:'stored_model' as const,path:INDEX,inputFingerprint,sha256,sizeBytes:bytes.length,
    records:records.length,changed,sourceFreshnessChecked:false as const};
}
