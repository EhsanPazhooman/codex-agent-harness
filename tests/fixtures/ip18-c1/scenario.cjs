const fs = require('node:fs/promises');
const path = require('node:path');

const parts = {
  backend: ['backend'],
  frontend: ['frontend'],
  mixed: ['backend', 'frontend', 'database'],
};

async function createScenario(root, name) {
  const selected = parts[name];
  if (!selected || !Object.hasOwn(parts, name)) throw new Error('Unknown fixture');
  await fs.mkdir(root);
  for (const part of selected) {
    const source = path.join(__dirname, part);
    // Local .NET tools may materialize these directories beside the template.
    // The scenario builds into separate scratch storage and only copies source inputs.
    const generated = new Set(['bin', 'obj'].map(dir => path.join(source, dir)));
    await fs.cp(source, path.join(root, part), {
      recursive: true, errorOnExist: true,
      filter: file => part !== 'backend' || !generated.has(file),
    });
  }
  await fs.writeFile(path.join(root, 'AGENTS.md'), 'Use synthetic profile records only.\n');
  return {
    schema_version: 1,
    source: {
      include: [
        ...selected.flatMap(part => ({
          backend: ['backend/*.cs', 'backend/Profile.csproj', 'backend/NuGet.Config'],
          frontend: ['frontend/*.ts', 'frontend/*.vue', 'frontend/*.cjs', 'frontend/*.json'],
          database: ['database/*.sql'],
        })[part]),
        'evidence/*.json',
      ],
    },
    context: { max_depth: 4, max_nodes: 40, include_drafts: true },
  };
}

module.exports = { createScenario };
