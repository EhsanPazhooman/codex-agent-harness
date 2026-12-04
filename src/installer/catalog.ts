import { join } from 'node:path';
import type { AssetDestination } from './types';

export const PACKAGE_DIRECTORY = join(__dirname, '..', '..');
export const MANIFEST_PATH = '.harness/manifest.yaml';
export const CONFIG_PATH = 'harness.yaml';
export const IGNORE_PATH = '.gitignore';

export function pathOrder(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const skills = ['bootstrap', 'sync', 'requirements', 'develop', 'review']
  .map(name => `.agents/skills/project-${name}/SKILL.md`);
const native = ['.codex/hooks.json', '.codex/hooks/io.cjs', '.codex/hooks/session-start.cjs',
  '.codex/hooks/stop.cjs', '.codex/rules/harness.rules'];

export const CATALOG: readonly AssetDestination[] = Object.freeze(([
  {path: CONFIG_PATH, owner: 'shared', group: 'core', source: null},
  {path: IGNORE_PATH, owner: 'shared', group: 'core', source: null},
  {path: 'AGENTS.md', owner: 'shared', group: 'core', source: 'templates/AGENTS.md'},
  {path: '.harness/semantic-contract.md', owner: 'framework', group: 'core', source: 'docs/semantic-contract.md'},
  ...skills.map(path => ({path, owner: 'framework', group: 'core', source: `templates/${path}`} as const)),
  ...native.map(path => ({path, owner: 'framework', group: 'native', source: `templates/${path}`} as const)),
] satisfies AssetDestination[]).sort((a, b) => pathOrder(a.path, b.path)).map(asset => Object.freeze(asset)));

const derived = ['coverage.yaml', 'index.yaml', 'source-graph.yaml', 'source-inventory.yaml',
  'source-snapshot.yaml', 'sync-state.lock.yaml', 'sync-state.yaml'].map(leaf => `.harness/${leaf}`);
const staging = '.harness/sync-staging';
export const IGNORE_BLOCK = [...derived, staging + '/'].sort(pathOrder).map(path => '/' + path + '\n').join('');

export const MARKERS = Object.freeze([
  ...derived.map(path => ({path, directory: false})),
  {path: staging, directory: true},
  {path: 'project-knowledge', directory: true},
].sort((a, b) => pathOrder(a.path, b.path)).map(marker => Object.freeze(marker)));
