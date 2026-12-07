'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const seed = 0x20a2026;
const scope = {include: ['src/**'], exclude: []};
const extensions = ['ts', 'ts', 'js', 'vue', 'cs', 'sql', 'json', 'md', 'css', 'txt'];
const layouts = ['distributed', 'dense'];
const sizes = [40, 100, 500, 1000, 5000, 10000, 50000];

function stem(index) {
  return 'unit-' + String(index).padStart(5, '0');
}

function relative(layout, index) {
  const bucket = Math.floor(index / 100);
  const directory = layout === 'dense' ? 'src' : `src/g${Math.floor(bucket / 20)}/d${bucket % 20}`;
  return `${directory}/${stem(index)}.${extensions[index % extensions.length]}`;
}

function content(layout, index, state) {
  const symbol = 'item' + index;
  const block = index - index % extensions.length;
  const target = block === 0 ? 0 : block - extensions.length;
  let dependency = path.posix.relative(path.posix.dirname(relative(layout, index)), relative(layout, target));
  if (!dependency.startsWith('.')) dependency = './' + dependency;
  dependency = dependency.replace(/\.ts$/, '');
  const value = state % 65521;
  const suffix = extensions[index % extensions.length];
  if (suffix === 'ts' && index === 0) return `export const item0 = ${value};\n`;
  if (suffix === 'ts' || suffix === 'js') {
    return `import { item${target} } from '${dependency}';\nexport function ${symbol}() { return item${target} + ${value}; }\n`;
  }
  if (suffix === 'vue') {
    return `<script setup lang="ts">\nimport { item${target} } from '${dependency}';\nconst label = item${target} + ${value};\n</script>\n<template><span>{{ label }}</span></template>\n`;
  }
  if (suffix === 'cs') return `namespace Fixture;\ninternal record Row${index}(int Id, string Label);\n`;
  if (suffix === 'sql') return `CREATE TABLE sample_${index} (id INTEGER PRIMARY KEY, label VARCHAR(60));\n`;
  if (suffix === 'json') return JSON.stringify({id: index, label: symbol, value}) + '\n';
  if (suffix === 'md') return `# Fixture ${index}\n\nSynthetic workflow note for ${symbol}.\n`;
  if (suffix === 'css') return `.${symbol} { margin: ${value % 20}px; }\n`;
  return `Synthetic review reference ${symbol} ${value}\n`;
}

async function generate(root, layout, count) {
  if (!layouts.includes(layout) || ![...sizes, 905, 906].includes(count)) throw new Error('Unsupported fixture matrix entry');
  await fs.mkdir(root);
  const hash = crypto.createHash('sha256');
  const dirs = new Set();
  const composition = {};
  let bytes = 0;
  let state = seed;
  await fs.writeFile(path.join(root, 'harness.yaml'),
    'schema_version: 1\nsource:\n  include: ["src/**"]\n  exclude: []\ncontext:\n  max_depth: 3\n  max_nodes: 100\n  include_drafts: false\n');
  for (let index = 0; index < count; index++) {
    const identity = relative(layout, index);
    const directory = path.posix.dirname(identity);
    if (!dirs.has(directory)) {
      await fs.mkdir(path.join(root, directory), {recursive: true});
      dirs.add(directory);
    }
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const payload = content(layout, index, state >>> 0);
    await fs.writeFile(path.join(root, identity), payload);
    hash.update(identity + '\0').update(payload).update('\0');
    bytes += Buffer.byteLength(payload);
    const ext = path.posix.extname(identity).slice(1);
    composition[ext] = (composition[ext] ?? 0) + 1;
  }
  return {count, layout, seed, bytes, composition, source_leaf_directories: dirs.size, source_sha256: hash.digest('hex')};
}

module.exports = {generate, relative, scope, sizes, layouts};
