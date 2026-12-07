import { CST, Lexer } from 'yaml';
import { InfrastructureError } from './errors';
import { OperationBudget } from '../resources/budget';
import { artifactResource, type YamlArtifact } from '../resources/policy';

const invalid = (): never => {
  throw new InfrastructureError('INVALID_YAML', 'YAML is outside the laboratory block representation.');
};
const message = 'YAML exceeds a laboratory parser admission limit.';

/** Covers the block representation emitted for Harness artifacts. Legacy ingestion uses its existing grammar. */
export interface CanonicalBlockObserver {
  mappingKey(token: string, lineStart: number): void;
  sequenceItem(column: number, lineStart: number): void;
}

export function preflightLaboratoryYaml(text: string, artifact: YamlArtifact, budget: OperationBudget,
  observer?: CanonicalBlockObserver): void {
  budget.check(artifactResource(artifact, 'bytes'), Buffer.byteLength(text), 'exact', 'YAML_LIMIT', message);
  const lexer = new Lexer().lex(text);
  const tokens = artifactResource(artifact, 'parser_tokens');
  const nodes = artifactResource(artifact, 'structured_nodes');
  const parserNodes = artifactResource(artifact, 'parser_nodes');
  const depths = artifactResource(artifact, 'depth');
  const scalar = artifactResource(artifact, 'encoded_scalar_bytes');
  const mapping = artifactResource(artifact, 'mapping_entries');
  const sequence = artifactResource(artifact, 'entries');
  let tokenCount = 0;
  let nodeCount = 1;
  let column = 0;
  let atLineStart = true;
  let afterMapKey = false;
  let offset = 0;
  let lineStart = 0;
  let first = false;
  let isScalarPayload = false;
  const maps = new Map<number, number>();
  const sequences = new Map<number, number>();

  function take(): string | undefined {
    const token = lexer.next();
    if (token.done) return undefined;
    budget.charge('work.parser_tokens', 1, 'YAML_LIMIT', message);
    budget.check(tokens, ++tokenCount, 'lower_bound', 'YAML_LIMIT', message);
    if (observer) {
      if (isScalarPayload || (token.value !== CST.SCALAR && token.value !== CST.DOCUMENT)) offset += token.value.length;
      isScalarPayload = !isScalarPayload && token.value === CST.SCALAR;
    }
    return token.value;
  }
  function count(amount: number): void {
    nodeCount += amount;
    budget.check(nodes, nodeCount, 'lower_bound', 'YAML_LIMIT', message);
    if (!observer) budget.check(parserNodes, nodeCount, 'lower_bound', 'YAML_LIMIT', message);
  }
  function clearDeeper(groups: Map<number, number>, position: number): void {
    for (const previous of groups.keys()) if (previous > position) groups.delete(previous);
  }
  function group(groups: Map<number, number>, id: typeof mapping | typeof sequence): void {
    const width = (groups.get(column) ?? 0) + 1;
    budget.check(id, width, 'lower_bound', 'YAML_LIMIT', message);
    groups.set(column, width);
  }
  function boundary(token: string | undefined): void {
    if (token !== undefined && token !== '\n') invalid();
    atLineStart = true;
    afterMapKey = false;
    column = 0;
  }

  if (take() !== CST.DOCUMENT) return invalid();
  for (let token = take(); token !== undefined; token = take()) {
    if (atLineStart) {
      lineStart = offset - token.length;
      first = true;
      if (CST.tokenType(token) === 'space') {
        if (token.length % 2 !== 0 || !/^ +$/.test(token)) return invalid();
        column = token.length;
        token = take();
      }
      clearDeeper(maps, column);
      clearDeeper(sequences, column);
      atLineStart = false;
    }
    if (token === undefined) return invalid();
    const kind = CST.tokenType(token);
    if (!afterMapKey) budget.check(depths, column / 2, 'lower_bound', 'YAML_LIMIT', message);
    if (kind === 'seq-item-ind' && !afterMapKey) {
      if (first) observer?.sequenceItem(column, lineStart);
      first = false;
      group(sequences, sequence);
      count(1);
      clearDeeper(maps, column);
      clearDeeper(sequences, column);
      column += 2;
      if (take() !== ' ') return invalid();
      continue;
    }
    if (kind === 'double-quoted-scalar') {
      if (!token.endsWith('"') || token.length < 2) return invalid();
      budget.check(scalar, Buffer.byteLength(token), 'exact', 'YAML_LIMIT', message);
      const next = take();
      if (next === ':' && !afterMapKey && !token.includes('\n')) {
        if (column === 0 && first) observer?.mappingKey(token, lineStart);
        budget.check(depths, column / 2 + 1, 'lower_bound', 'YAML_LIMIT', message);
        group(maps, mapping);
        count(2);
        const separator = take();
        if (separator === ' ') {
          afterMapKey = true;
          continue;
        }
        boundary(separator);
      } else {
        boundary(next);
      }
      continue;
    }
    if (token === CST.SCALAR) {
      const plain = take();
      if (plain === undefined) return invalid();
      budget.check(scalar, Buffer.byteLength(plain), 'exact', 'YAML_LIMIT', message);
      if (!/^(?:null|true|false|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:e[+-]?[0-9]+)?)$/i.test(plain)) return invalid();
      boundary(take());
      continue;
    }
    if (token === '[' || token === '{') {
      if (take() !== (token === '[' ? ']' : '}')) return invalid();
      boundary(take());
      continue;
    }
    return invalid();
  }
  if (observer && offset !== text.length) return invalid();
}
