# Independent targeted review: IP-03-R01 / IP-04-A-R02

2026-12-01; supplied local ZIP, HEAD 1b50483 and existing uncommitted changes. Review did not modify source or Git history. Build/typecheck and 88 tests passed on Linux Node v22.16.0. No claim of Node 24 or Windows/macOS execution. Inspected YAML boundary, graph endpoints and identities, schema registry, scope and Inventory root checks, persistence validation and test coverage. Not an exhaustive security audit.

## F-01 — Medium: YAML merge key accepted despite architecture policy (IP-02 regression)
Location: `src/infrastructure/yaml.ts`, parseYaml map AST key checks. Technical Architecture v3.0 §5 rejects merge keys in MVP. Reproduction, from repository root after build:

```js
const {parseYaml} = require('./dist/infrastructure/yaml');
console.log(JSON.stringify(parseYaml('<<: {title: test}\n')));
// Observed: {"<<":{"title":"test"}}
```

Nested form `outer:\n  <<: {title: test}\n` also accepted. This is not a YAML merge expansion exploit: YAML core treats the key as ordinary data. Required: reject actual unquoted merge-key spelling at every nesting level, document/test explicit policy for a quoted literal `"<<"` (if permitting it, preserve round-trip and distinguish it from merge syntax). Keep existing size/depth/node limits, all other validations, sanitized errors and serializer compatibility. If choosing a blanket prohibition on the literal key, treat that as a proposed stricter contract and explain/test both parse and serialize boundaries; do not silently introduce it.

## F-02 — Low: external Inventory validation accepts unsorted discovery issues
Location: `src/source/state-validation.ts`, loop over `data.issues`. `docs/source-awareness.md` defines ordered issues; scanner sorts by path (missing path treated as empty string), then code, by code-unit comparison. Reproduction:

```js
const {validateSourceInventory} = require('./dist/source/state-validation');
const {canonicalSourceScope,sourceScopeFingerprint} = require('./dist/source/scope-identity');
const scope = canonicalSourceScope({include:['**'],exclude:[]});
const value = {schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete:false,files:[],exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0},issues:[{code:'directory_failure',path:'z'},{code:'directory_failure',path:'a'}]};
console.log(JSON.stringify(validateSourceInventory(value).issues));
// Observed: z then a, accepted unchanged
```

Required: validate order using identical comparator semantics; accept equal entries (multiple issues may share safe parent/code), reject descending order, maintain input immutability and sanitized error. Cover missing path, equal entries, ordering by both keys and scanner round-trip. No automatic sorting of external invalid data unless contract explicitly changed.

## Gate

Targeted IP-03 review: no new blocking issue established in inspected contracts; full independent acceptance and cross-platform verification still outstanding. Inventory R02 existing tests pass, but hold IP-04-A acceptance until F-01/F-02 and re-review. Inherited documented limits: filesystem operations are not atomic against replacement; hard links/mounts are not isolated; aggregate exclusions cannot establish path-specific absence; large Inventory may exceed current YAML/node limits. Do not treat these as resolved or broaden R03 without approval.
