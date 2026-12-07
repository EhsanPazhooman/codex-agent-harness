import { InfrastructureError } from './errors';
import { parseYaml, serializeYaml, type ArtifactCodec, type JsonValue } from './yaml';
import { preflightLaboratoryYaml } from './yaml-preflight';
import { artifactResource } from '../resources/policy';

const collection = {
  inventory: 'files', snapshot: 'files', structural_graph: 'edges', semantic_graph: 'edges',
  knowledge_index: 'records', evidence: '',
} as const;
const batchRows = 256;
const invalid = (): never => {
  throw new InfrastructureError('INVALID_YAML', 'YAML does not match the bounded canonical artifact representation.');
};

/** Experimental reader for a single known wide sequence. No fragment escapes before complete verification. */
export function parseCanonicalBatches(text: string, codec: ArtifactCodec): JsonValue {
  const {artifact, budget} = codec;
  if (!budget.policy.laboratory || !Object.hasOwn(collection, artifact)) return invalid();
  const key = collection[artifact as keyof typeof collection];
  const expectedKey = JSON.stringify(key);
  const message = 'YAML exceeds the bounded materialization envelope.';
  const size = Buffer.byteLength(text);
  budget.check(artifactResource(artifact, 'bytes'), size, 'exact', 'YAML_LIMIT', message);
  budget.charge('work.codec_bytes', size, 'YAML_LIMIT', message);
  const release = budget.reserve('retained.codec_input_bytes', size, 'YAML_LIMIT', message);
  try {
    let fieldStart = -1;
    let end = text.length;
    let active = key === '';
    const starts: number[] = [];
    preflightLaboratoryYaml(text, artifact, budget, {
      mappingKey(token, lineStart) {
        if (active && key !== '') {
          end = lineStart;
          active = false;
        }
        if (token === expectedKey) {
          if (fieldStart !== -1) {
            throw new InfrastructureError('DUPLICATE_YAML_KEY', 'YAML mapping contains a duplicate key.');
          }
          fieldStart = lineStart;
          active = true;
        }
      },
      sequenceItem(column, lineStart) {
        if (active && column === (key === '' ? 0 : 2)) starts.push(lineStart);
      },
    });
    const parse = {...codec, budget: budget.child('artifact.parse')};
    const emit = {...codec, budget: budget.child('artifact.serialize')};
    if (!starts.length) {
      const value = parseYaml(text, parse);
      if (serializeYaml(value, emit) !== text) return invalid();
      return value;
    }
    const header = key === '' ? '' : expectedKey + ':\n';
    const first = starts[0];
    if (key === '' ? first !== 0 : fieldStart < 0 || text.slice(fieldStart, first) !== header) return invalid();
    const skeleton = key === '' ? null : text.slice(0, fieldStart) + expectedKey + ': []\n' + text.slice(end);
    const output = skeleton === null ? null : parseYaml(skeleton, parse);
    if (skeleton !== null && (output === null || typeof output !== 'object' || Array.isArray(output) ||
        !Array.isArray(output[key]) || output[key].length !== 0 || serializeYaml(output, emit) !== skeleton)) return invalid();
    const rows: JsonValue[] = [];
    for (let row = 0; row < starts.length; row += batchRows) {
      const next = starts[row + batchRows] ?? end;
      const start = starts[row];
      // UTF-16 length is a lower bound before making a batch string. parseYaml checks exact UTF-8 bytes.
      budget.check(artifactResource(artifact, 'bytes'), next - start + header.length, 'lower_bound', 'YAML_LIMIT', message);
      const batch = header + text.slice(start, next);
      const data = parseYaml(batch, parse);
      const values = key === '' ? data : data !== null && typeof data === 'object' && !Array.isArray(data) ? data[key] : null;
      if (!Array.isArray(values) || values.length !== Math.min(batchRows, starts.length - row) ||
          serializeYaml(data, emit) !== batch) return invalid();
      for (const value of values) rows.push(value);
    }
    if (output === null) return rows;
    (output as {[key: string]: JsonValue})[key] = rows;
    return output;
  } finally { release(); }
}

