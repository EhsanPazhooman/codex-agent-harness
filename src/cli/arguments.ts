import { isWellFormedText } from '../contracts/identities';

type Command = import('./read-arguments').ReadCommand
  | { name: 'help' | 'version' }
  | { name: 'status' | 'doctor'; root?: string };

const maxTokens = 4;
const maxTokenBytes = 4096;
const maxArgumentBytes = 4114;

export function parseArguments(args: readonly string[]): { json: boolean; command: Command | null } {
  const json = args.includes('--json');
  const invalid = { json, command: null };
  const first = args[0] === '--json' ? args[1] : args[0];
  if (['validate', 'graph', 'coverage', 'context', 'impact'].includes(first)) {
    const { parseReadCommand }: typeof import('./read-arguments') = require('./read-arguments');
    return { json, command: parseReadCommand(args) };
  }
  if (args.length > maxTokens) return invalid;

  let bytes = 0;
  for (const arg of args) {
    if (!arg || arg.length > maxTokenBytes || arg.includes('\0') || !isWellFormedText(arg)) return invalid;
    const size = Buffer.byteLength(arg, 'utf8');
    bytes += size;
    if (size > maxTokenBytes || bytes > maxArgumentBytes) return invalid;
  }

  // Preserve the root pair in the original argv, even when JSON mode is selected.
  const operands = [...args];
  if (json) {
    const index = args.indexOf('--json');
    if (args.lastIndexOf('--json') !== index || args[index - 1] === '--root') return invalid;
    operands.splice(index, 1);
  }

  const [name, flag, root] = operands;
  if (!operands.length || (operands.length === 1 && (name === '-h' || name === '--help'))) {
    return { json, command: { name: 'help' } };
  }
  if (operands.length === 1 && (name === '-v' || name === '--version')) {
    return { json, command: { name: 'version' } };
  }
  if (name === 'status' || name === 'doctor') {
    if (operands.length === 1) return { json, command: { name } };
    if (operands.length === 3 && flag === '--root' && !root.startsWith('-')) {
      return { json, command: { name, root } };
    }
  }
  return invalid;
}
