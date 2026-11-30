const { parseYaml } = require('../dist/infrastructure/yaml');
const kind = process.argv[2];
const cases = {
  flow: () => '['.repeat(500) + '0' + ']'.repeat(500),
  block: () => Array.from({length: 100}, (_, i) => ' '.repeat(i * 2) + 'a:').join('\n') + ' 0\n',
  mapping: () => Array.from({length: 5100}, (_, i) => `k${i}: ${i}`).join('\n'),
  sequence: () => Array.from({length: 10100}, () => '- x').join('\n'),
  anchors: () => Array.from({length: 300}, (_, i) => `k${i}: &a${i} value\nr${i}: *a${i}`).join('\n'),
  malformed: () => '['.repeat(500) + '0' + ']'.repeat(499),
};
try { parseYaml(cases[kind]()); console.log('ACCEPTED'); }
catch (e) { console.log(e.code || 'UNSTRUCTURED'); }
