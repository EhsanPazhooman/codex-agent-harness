
import { addAbortSignal, type Readable } from 'node:stream';
import { isWellFormedText } from '../contracts/identities';
import { hashBytes } from '../infrastructure/hashing';
import { InfrastructureError } from '../infrastructure/errors';
import { activeCandidateBudget } from '../resources/transaction-admission';

export const WIRE_LIMIT = 32 * 1024 * 1024;

function fail(code: string): never { throw new InfrastructureError(code, 'Proposal input rejected.'); }

export function parseProposal(text: string): unknown {
  const capacity = activeCandidateBudget();
  let at = 0;
  let visits = 0;
  const spaces = /[ \t\r\n]*/y;
  const scalar = /(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/y;
  const invalid = () => fail('INVALID_PROPOSAL');
  function space() { spaces.lastIndex = at; spaces.exec(text); at = spaces.lastIndex; }
  function visit() {
    visits++;
    if (capacity) capacity.check('proposal.nodes', visits, 'lower_bound', 'PROPOSAL_STRUCTURE_LIMIT', 'Proposal structure exceeds capacity.');
    else if (visits > 250000) fail('PROPOSAL_STRUCTURE_LIMIT');
  }
  function string(): string {
    if (text[at] !== '"') return invalid();
    const start = at++;
    while (at < text.length) {
      const ch = text[at++];
      if (ch === '\\') at++;
      else if (ch === '"') {
        let value: string;
        try { value = JSON.parse(text.slice(start, at)); } catch { return invalid(); }
        return isWellFormedText(value) ? value : invalid();
      }
    }
    return invalid();
  }
  function value(depth: number): void {
    if (depth > 67) fail('PROPOSAL_STRUCTURE_LIMIT');
    visit();
    space();
    const token = text[at];
    if (token === '"') { string(); return; }
    if (token !== '{' && token !== '[') {
      scalar.lastIndex = at;
      const match = scalar.exec(text);
      if (!match) return invalid();
      if (/[0-9-]/.test(token ?? '')) {
        const number = Number(match[0]);
        if (!Number.isFinite(number) || (Number.isInteger(number) && !Number.isSafeInteger(number))) return invalid();
      }
      at = scalar.lastIndex;
      return;
    }
    const keys = token === '{' ? new Set<string>() : null;
    const end = keys ? '}' : ']';
    at++;
    space();
    if (text[at] === end) { at++; return; }
    for (;;) {
      if (keys) {
        visit();
        const key = string();
        if (keys.has(key)) return invalid();
        keys.add(key);
        space();
        if (text[at++] !== ':') return invalid();
      }
      value(depth + 1);
      space();
      const next = text[at++];
      if (next === end) return;
      if (next !== ',') return invalid();
      space();
    }
  }
  value(1);
  space();
  if (at !== text.length) return invalid();
  return JSON.parse(text);
}

export async function readProposal(input: Readable & {isTTY?: boolean}, signal: AbortSignal) {
  if (input.isTTY) return fail('PROPOSAL_TTY');
  const chunks: Buffer[] = [];
  const capacity = activeCandidateBudget();
  let size = 0;
  try {
    for await (const chunk of addAbortSignal(signal, input)) {
      if (!Buffer.isBuffer(chunk)) return fail('PROPOSAL_READ_FAILURE');
      if (capacity) capacity.check('proposal.wire_bytes', size + chunk.length, 'lower_bound', 'PROPOSAL_WIRE_LIMIT', 'Proposal wire bytes exceed capacity.');
      else if (chunk.length > WIRE_LIMIT - size) return fail('PROPOSAL_WIRE_LIMIT');
      if (chunk.length) chunks.push(chunk);
      size += chunk.length;
    }
  } catch (error) {
    if (signal.aborted) return fail('INTERRUPTED');
    if (error instanceof InfrastructureError) throw error;
    return fail('PROPOSAL_READ_FAILURE');
  }
  const bytes = Buffer.concat(chunks,size);
  const proposalSha256 = hashBytes(bytes);
  let text: string;
  try { text = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes); }
  catch { return fail('INVALID_PROPOSAL'); }
  return {data:parseProposal(text),proposalSha256};
}
