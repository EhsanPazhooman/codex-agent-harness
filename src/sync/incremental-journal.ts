import { isDeepStrictEqual } from 'node:util';
import { validateSyncState, type RecoveryPlan, type SyncState } from './contracts';
import { effectiveEntries, unchanged, type EffectiveEntry, type Image, type IncrementalEnvelope } from './incremental-envelope';
import { binding, exactImage, stateFor } from './journal';
import { sameStamp, uncertain } from './observation';
import { PLAN, SNAPSHOT, STATE, STAGING } from './paths';
import { NEW, NEXT, OLD, PROBE, PROBE_LINK, WITNESS, decodeYaml, oldSlot, slot, witnessSlot, type TransactionFiles } from './transaction-fs';

export type EntryState = 'unchanged' | 'original' | 'original_pair' | 'missing_new' | 'gap' | 'new_pair' |
  'restored_pair' | 'terminal_new' | 'terminal_old' | 'terminal_deleted';
export interface JournalImages {
  states: EntryState[];
  before: Map<string, Buffer>;
  after: Map<string, Buffer>;
}
export type JournalPhase = 'prestage' | 'prepared' | 'applying' | 'committed' | 'rolled_back';
const probeBytes = Buffer.from('codex-harness incremental hardlink capability\n');

export function incrementalState(plan: RecoveryPlan, hash: string, phase: SyncState['phase'],
    outcome: SyncState['outcome'] = null, synced = false): SyncState {
  const marker = stateFor(plan, hash, phase, outcome);
  return synced ? validateSyncState({...marker, status: 'synced'}) : marker;
}

export async function proveLinkCapability(fs: TransactionFiles): Promise<void> {
  await fs.create(PROBE, probeBytes, 'pair');
  await fs.link(PROBE, PROBE_LINK);
  await clearProbe(fs, 'prestage');
}

export async function verifyProbe(fs: TransactionFiles, phase: JournalPhase): Promise<void> {
  const probe = fs.fact(PROBE);
  const link = fs.fact(PROBE_LINK);
  if (!probe && !link) return;
  if (phase !== 'prestage' || !probe || (link ? probe.nlink !== 2n || !sameStamp(probe, link) : probe.nlink !== 1n) ||
      !(await fs.read(PROBE)).equals(probeBytes)) return uncertain();
}

export async function clearProbe(fs: TransactionFiles, phase: JournalPhase): Promise<void> {
  await verifyProbe(fs, phase);
  if (fs.fact(PROBE_LINK)) await fs.remove(PROBE_LINK, PROBE);
  if (fs.fact(PROBE)) await fs.remove(PROBE);
}

function originalIdentity(fs: TransactionFiles, name: string, entry: EffectiveEntry): boolean {
  const fact = fs.fact(name);
  return !!fact && !!entry.original && binding(entry.original, fact);
}

function linked(fs: TransactionFiles, a: string, b: string): boolean {
  const left = fs.fact(a);
  const right = fs.fact(b);
  return !!left && !!right && left.nlink === 2n && sameStamp(left, right);
}

function classify(fs: TransactionFiles, entry: EffectiveEntry, index: number, phase: JournalPhase): EntryState {
  const target = fs.fact(entry.path);
  const old = fs.fact(oldSlot(index));
  const next = fs.fact(slot(index));
  const witness = fs.fact(witnessSlot(index));
  const original = originalIdentity(fs, entry.path, entry);
  const oldPair = linked(fs, entry.path, oldSlot(index));
  const newPair = linked(fs, entry.path, slot(index));
  const witnessPair = linked(fs, entry.path, witnessSlot(index));
  if (unchanged(entry)) {
    if (!original || target?.nlink !== 1n || old || next || witness) return uncertain();
    return 'unchanged';
  }
  if ((old && (!entry.before || originalIdentity(fs, oldSlot(index), entry) || (old.nlink !== 1n && !oldPair))) ||
      (next && (!entry.after || originalIdentity(fs, slot(index), entry) || (next.nlink !== 1n && !newPair))) ||
      (witness && (!originalIdentity(fs, witnessSlot(index), entry) || (witness.nlink !== 1n && !witnessPair)))) return uncertain();
  if (phase === 'prestage' || phase === 'prepared') {
    if (witness || oldPair || newPair || (entry.before ? !original || target?.nlink !== 1n : !!target)) return uncertain();
    if (phase === 'prepared' && ((entry.before && !old) || (entry.after && !next))) return uncertain();
    return target ? 'original' : 'missing_new';
  }
  if (phase === 'applying' && ((entry.before && !old) || (entry.after && !next))) return uncertain();
  if (phase === 'committed') {
    if (entry.after && (!target || (next ? !newPair : target.nlink !== 1n) || original || oldPair || witnessPair)) return uncertain();
    if (!entry.after && target) return uncertain();
    return target ? newPair ? 'new_pair' : 'terminal_new' : 'terminal_deleted';
  }
  if (phase === 'rolled_back') {
    if (!entry.before) {
      if (target) return uncertain();
      return 'missing_new';
    }
    if (!target || newPair || (!oldPair && !original && (old || target.nlink !== 1n))) return uncertain();
    if (original && (witness ? !witnessPair : target.nlink !== 1n)) return uncertain();
    return original ? witnessPair ? 'original_pair' : 'original' : oldPair ? 'restored_pair' : 'terminal_old';
  }
  if (!entry.before) {
    if (target && !newPair) return uncertain();
    return target ? 'new_pair' : 'missing_new';
  }
  if (original) {
    if (witness ? !witnessPair : target?.nlink !== 1n) return uncertain();
    return witness ? 'original_pair' : 'original';
  }
  if (!witness || witness.nlink !== 1n) return uncertain();
  if (!target) return 'gap';
  if (newPair) return 'new_pair';
  if (oldPair) return 'restored_pair';
  return uncertain();
}

export function afterProved(entry: EffectiveEntry, state: EntryState): boolean {
  return state === 'unchanged' || (entry.after ? state === 'new_pair' || state === 'terminal_new' :
    state === 'gap' || state === 'terminal_deleted');
}

export function beforeProved(entry: EffectiveEntry, state: EntryState): boolean {
  return entry.before ? ['unchanged', 'original', 'original_pair', 'restored_pair', 'terminal_old'].includes(state) : state === 'missing_new';
}

export async function incrementalImages(fs: TransactionFiles, envelope: IncrementalEnvelope, phase: JournalPhase,
    retain = false): Promise<JournalImages> {
  await verifyProbe(fs, phase);
  const states: EntryState[] = [];
  const before = new Map<string, Buffer>();
  const after = new Map<string, Buffer>();
  const entries = effectiveEntries(envelope);
  for (const [index, entry] of entries.entries()) {
    const state = classify(fs, entry, index, phase);
    states.push(state);
    const targetsBefore = beforeProved(entry, state);
    const original = entry.before && fs.fact(oldSlot(index)) ? await exactImage(fs, oldSlot(index), entry.before) : null;
    const proposed = entry.after && fs.fact(slot(index)) ? await exactImage(fs, slot(index), entry.after) : null;
    if (entry.before && fs.fact(witnessSlot(index)) && state !== 'original_pair') await exactImage(fs, witnessSlot(index), entry.before);
    const targetImage = targetsBefore ? entry.before : entry.after;
    let target: Buffer | null = null;
    if (fs.fact(entry.path)) {
      if (!targetImage) return uncertain();
      target = state === 'new_pair' ? proposed : state === 'restored_pair' ? original : await exactImage(fs, entry.path, targetImage);
      if (!target) return uncertain();
      await fs.guard(entry.path);
    }
    if (retain) {
      const beforeImage = targetsBefore ? target : original;
      const afterImage = afterProved(entry, state) ? target : proposed;
      if (beforeImage) before.set(entry.path, beforeImage);
      if (afterImage) after.set(entry.path, afterImage);
    }
  }
  const last = entries.at(-1)!;
  if (last.path !== SNAPSHOT || (phase === 'applying' && !unchanged(last) && states.at(-1) === 'new_pair' &&
      entries.some((entry, index) => !afterProved(entry, states[index])))) return uncertain();
  return {states, before, after};
}

export async function publishEntry(fs: TransactionFiles, entry: EffectiveEntry, index: number): Promise<void> {
  if (unchanged(entry)) return;
  if (entry.after) await exactImage(fs, slot(index), entry.after);
  if (entry.before) {
    if (!originalIdentity(fs, entry.path, entry)) return uncertain();
    await exactImage(fs, entry.path, entry.before);
    await fs.link(entry.path, witnessSlot(index));
    await exactImage(fs, witnessSlot(index), entry.before);
    await exactImage(fs, oldSlot(index), entry.before);
    await fs.remove(entry.path, witnessSlot(index));
  }
  if (entry.after) {
    await fs.link(slot(index), entry.path);
    await exactImage(fs, entry.path, entry.after);
  }
}

export async function reverseEntries(fs: TransactionFiles, envelope: IncrementalEnvelope, states: EntryState[]): Promise<void> {
  const entries = effectiveEntries(envelope);
  // Remove the published snapshot first, then defer restoring its old bytes
  // until the other managed paths have been restored.
  const last = entries.length - 1;
  if (states[last] === 'new_pair') {
    await fs.remove(SNAPSHOT, slot(last));
    states[last] = 'gap';
  }
  for (let index = last - 1; index >= 0; index--) {
    const entry = entries[index];
    if (states[index] === 'new_pair') await fs.remove(entry.path, slot(index));
    if (entry.before && (states[index] === 'gap' || states[index] === 'new_pair')) {
      await exactImage(fs, oldSlot(index), entry.before);
      await fs.link(oldSlot(index), entry.path);
    }
  }
  if (states[last] === 'gap') {
    await exactImage(fs, oldSlot(last), entries[last].before!);
    await fs.link(oldSlot(last), SNAPSHOT);
  }
}

export async function clearIncrementalStage(fs: TransactionFiles, envelope: IncrementalEnvelope | null,
    phase: JournalPhase): Promise<void> {
  await clearProbe(fs, phase);
  for (const [index, entry] of (envelope ? effectiveEntries(envelope) : []).entries()) {
    for (const path of [witnessSlot(index), oldSlot(index), slot(index)]) {
      const stat = fs.fact(path);
      if (stat) await fs.remove(path, stat.nlink === 2n ? entry.path : undefined);
    }
  }
  if (fs.fact(NEXT)) return uncertain();
  for (const path of [WITNESS, OLD, NEW]) if (fs.fact(path)) await fs.rmdir(path);
  if (fs.fact(PLAN)) await fs.remove(PLAN);
  if (fs.fact(STAGING)) await fs.rmdir(STAGING);
  await fs.verify();
}

export async function verifyMarker(fs: TransactionFiles, expected: SyncState): Promise<void> {
  if (!isDeepStrictEqual(validateSyncState(decodeYaml(await fs.read(STATE))), expected)) return uncertain();
}
