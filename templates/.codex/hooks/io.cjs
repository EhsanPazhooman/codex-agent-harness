'use strict';

const INPUT_BYTES = 64 * 1024;
const OUTPUT_BYTES = 4 * 1024;
const INPUT_TIMEOUT = 1000;

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseJson(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const result = JSON.parse(text);
  // JSON.parse has already validated syntax. Inspect decoded keys in their own
  // objects so conflicting duplicate fields cannot disappear during parsing.
  const scopes = [];
  for (const [token, string, colon] of text.matchAll(/("(?:[^"\\]|\\[\s\S])*")(\s*:)?|[{}\[\]]/g)) {
    if (token === '{') scopes.push(new Set());
    if (token === '[') scopes.push(null);
    if (token === '}' || token === ']') scopes.pop();
    if (colon) {
      const key = JSON.parse(string);
      const keys = scopes.at(-1);
      if (keys.has(key)) throw new Error('Duplicate JSON key');
      keys.add(key);
    }
  }
  return result;
}

function readEvent(expected) {
  return new Promise(resolve => {
    const input = process.stdin;
    const chunks = [];
    let size = 0;
    let finished = false;
    function finish(event) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      input.destroy();
      resolve(event);
    }
    const timer = setTimeout(() => finish(null), INPUT_TIMEOUT);
    input.on('data', chunk => {
      size += chunk.length;
      if (size > INPUT_BYTES) finish(null);
      else chunks.push(chunk);
    });
    input.once('error', () => finish(null));
    input.once('end', () => {
      if (finished) return;
      let event;
      try { event = parseJson(Buffer.concat(chunks, size)); } catch {}
      finish(object(event) && event.hook_event_name === expected ? event : null);
    });
  });
}

function advisory(message) {
  const output = JSON.stringify({ systemMessage: message }) + '\n';
  if (Buffer.byteLength(output) <= OUTPUT_BYTES) process.stdout.write(output);
}

module.exports = { advisory, object, parseJson, readEvent };
