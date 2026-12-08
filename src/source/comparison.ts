import type { ProjectRoot } from '../infrastructure/paths';
import type { SourceScope } from '../infrastructure/scope';
import type { SourceInventory } from '../contracts/source';
import type { ProjectContext, SourceSnapshot } from '../contracts/snapshot';
import { canonicalSourceScope, sourceScopeFingerprint } from './scope-identity';
import { validateProjectContext, validateSourceSnapshot } from './snapshot';
import { validateSourceInventory } from './state-validation';
import { scanSourceInventory, type InventoryHooks } from './inventory';
import { captureRoot, checkRoot, probeAbsence } from './absence';
import { activeCandidateBudget } from '../resources/transaction-admission';

export type ChangeKind = 'added' | 'modified' | 'unchanged' | 'deleted' | 'unresolved';
export interface SourceChange { path: string; kind: ChangeKind; reason: string; old_hash?: string; new_hash?: string }
export interface SourceComparison { status: 'bootstrap_required' | 'rereview_required' | 'compared'; reason?: string; discovery_incomplete: boolean | null; changes: SourceChange[] }
/** An issue at an ancestor, descendant or unknown root makes this absence ambiguous. */
function hasRelevantGap(inventory: SourceInventory, path: string): boolean {
 return inventory.issues.some(issue => issue.path === undefined || issue.path === path || path.startsWith(`${issue.path}/`) || issue.path.startsWith(`${path}/`));
}
/** Baseline null is explicitly no baseline; invalid or inaccessible baseline must not be passed as null. */
export async function compareSourceSnapshot(callerRoot: ProjectRoot, inputScope: SourceScope, inputContext: unknown, inputBaseline: unknown | null, hooks: InventoryHooks = {}): Promise<SourceComparison> {
 return compare(callerRoot, inputScope, inputContext, inputBaseline, hooks);
}

/** Reuse the inventory returned by the lease-held source verifier in the same observation. */
export async function compareReobservedSource(callerRoot: ProjectRoot, inventory: SourceInventory, context: ProjectContext,
 baseline: SourceSnapshot): Promise<SourceComparison> {
 return compare(callerRoot, inventory.scope, context, baseline, {}, inventory);
}

async function compare(callerRoot: ProjectRoot, inputScope: SourceScope, inputContext: unknown, inputBaseline: unknown | null,
 hooks: InventoryHooks, reobserved?: SourceInventory): Promise<SourceComparison> {
 const scope = canonicalSourceScope(inputScope); const context: ProjectContext = validateProjectContext(inputContext);
 const baseline: SourceSnapshot | null = inputBaseline === null ? null : validateSourceSnapshot(inputBaseline);
 const session = await captureRoot(callerRoot);
 try {
  if (!baseline) return {status:'bootstrap_required', reason:'no_baseline', discovery_incomplete:null, changes:[]};
  if (baseline.scope_fingerprint !== sourceScopeFingerprint(scope)) return {status:'rereview_required', reason:'scope_changed', discovery_incomplete:null, changes:[]};
  if (baseline.project_context.project_id !== context.project_id || baseline.project_context.branch === null || context.branch === null || baseline.project_context.branch !== context.branch)
   return {status:'rereview_required', reason:'project_context_changed_or_unknown', discovery_incomplete:null, changes:[]};
  const inventory = reobserved ?? validateSourceInventory(await scanSourceInventory(session.root, scope, hooks, activeCandidateBudget()));
  await checkRoot(session.root, session.identity);
  const old = new Map(baseline.files.map(f => [f.path, f])); const current = new Map(inventory.files.map(f => [f.path, f]));
  const paths = [...new Set([...old.keys(), ...current.keys()])].sort(); const changes: SourceChange[] = [];
  for (const path of paths) {
   const a = old.get(path); const b = current.get(path); const hashes = {...(a ? {old_hash:a.hash} : {}), ...(b?.hash ? {new_hash:b.hash} : {})};
   if (b?.read_status === 'hashed') changes.push({path, ...hashes, kind:a ? (a.hash === b.hash ? 'unchanged' : 'modified') : 'added', reason:a ? (a.hash === b.hash ? 'hash_equal' : 'hash_changed') : 'not_in_baseline'});
   else if (b) changes.push({path, ...hashes, kind:'unresolved', reason:`current_${b.read_status}`});
   else if (a && !hasRelevantGap(inventory, path) && await probeAbsence(session.root, session.identity, scope, path)) changes.push({path, ...hashes, kind:'deleted', reason:'absent_at_probe'});
   else changes.push({path, ...hashes, kind:'unresolved', reason:'absence_unproven'});
  }
  return {status:'compared', discovery_incomplete:!inventory.complete, changes};
 } finally { await checkRoot(session.root, session.identity); }
}
