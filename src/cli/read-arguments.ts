import { parseIdentity, isWellFormedText } from '../contracts/identities';
import { normalizeRelative } from '../infrastructure/paths';
import { QueryBudget } from '../context/budget';
import { validateTargetQuery, type TargetQuery } from '../context/query';
import { InfrastructureError } from '../infrastructure/errors';
import { profileFlags, selectCandidate, type SelectedCandidate } from './resource-profile';

type Scope = { root?: string; projectId?: string; branch?: string; candidate?: SelectedCandidate };
export type ReadCommand = ({ name: 'validate' | 'graph validate' | 'coverage' } & Scope)
  | ({ name: 'context' | 'impact'; query: TargetQuery; configPath?: string } & Scope);

export function withinReadLimits(args: readonly string[]): boolean {
  if (args.length > 16) return false;
  let bytes = 0;
  for (const arg of args) {
    if (!arg || arg.length > 4096 || /[\x00-\x1f\x7f-\x9f]/.test(arg) || !isWellFormedText(arg)) return false;
    const size = Buffer.byteLength(arg);
    bytes += size;
    if (size > 4096 || bytes > 24832) return false;
  }
  return true;
}

export function parseReadCommand(args: readonly string[]): ReadCommand | null {
  if (!withinReadLimits(args)) return null;
  const tokens = [...args];
  const json = tokens.indexOf('--json');
  if (json >= 0) {
    const previous = tokens[json - 1];
    if (json !== tokens.lastIndexOf('--json') || (json === 1 && previous === 'graph') ||
        (previous?.startsWith('--') && !['--candidate','--expanded-candidate'].includes(previous))) return null;
    tokens.splice(json, 1);
  }
  let name = tokens.shift();
  if (name === 'graph' && tokens.shift() === 'validate') name = 'graph validate';
  function value(): string {
    const token = tokens.shift();
    if (!token || token.startsWith('-')) throw new Error();
    return token;
  }
  try {
    let command: ReadCommand;
    if (name === 'context' || name === 'impact') {
      let target: TargetQuery;
      switch (tokens[0]) {
        case '--path': tokens.shift(); target = {kind:'path', path:normalizeRelative(value())}; break;
        case '--keyword': tokens.shift(); target = {kind:'keyword', text:value()}; break;
        case '--symbol':
          tokens.shift();
          target = {kind:'symbol', name:value()};
          if (tokens.at(0) === '--in-file') { tokens.shift(); target.path = normalizeRelative(value()); }
          break;
        default: target = {kind:'id', id:parseIdentity(value()).id};
      }
      const checked = validateTargetQuery(target, new QueryBudget());
      if (!checked.available) return null;
      command = {name, query:checked.query};
    } else if (name === 'validate' || name === 'graph validate' || name === 'coverage') command = {name};
    else return null;
    const seen = new Set<string>();
    const profiles = new Map<string,string>();
    while (tokens.length) {
      const flag = tokens.shift()!;
      if (seen.has(flag)) return null;
      seen.add(flag);
      if (profileFlags.some(option => option === flag)) {
        profiles.set(flag, flag === '--resource-profile' ? value() : '');
        continue;
      }
      const argument = value();
      if (flag === '--root') command.root = argument;
      else if (name === 'validate' || name === 'graph validate') return null;
      else if (flag === '--project-id') command.projectId = argument;
      else if (flag === '--branch') command.branch = argument;
      else if (flag === '--config-path' && 'query' in command) {
        const path = normalizeRelative(argument);
        if (!['tsconfig.json','jsconfig.json'].includes(path.split('/').pop()!) ||
            path.toLowerCase().split('/').includes('node_modules')) return null;
        command.configPath = path;
      } else return null;
    }
    if (!profiles.has('--resource-profile') && profiles.size > 1) return null;
    const candidate = selectCandidate(profiles);
    if (candidate) command.candidate = candidate;
    return command.candidate && !command.root ? null : command;
  } catch (error) {
    if (error instanceof InfrastructureError && ['INVALID_RESOURCE_PROFILE','RESOURCE_PROFILE_CONFLICT'].includes(error.code)) throw error;
    return null;
  }
}
