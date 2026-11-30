import type { Evidence, RecordModels, VerificationStatus } from '../src/contracts/models';
const base = { path: 'a', hash: 'sha256:x', result: 'supports' as const, details: '' };
const review: Evidence = { ...base, kind: 'source_review' };
const run: Evidence = { ...base, kind: 'test_run', inputs: [{path:'a',hash:'x'}] };
// @ts-expect-error execution evidence requires inputs
const missing: Evidence = { ...base, kind: 'runtime_observation' };
// @ts-expect-error execution inputs cannot be empty
const empty: Evidence = { ...base, kind: 'test_run', inputs: [] };
const requirement: RecordModels['requirement'] = {schema_version:1,id:'REQ-X',type:'requirement',title:'x',description:'x',evidence:[],status:'draft',acceptance_criteria:['x']};
// @ts-expect-error criteria cannot be empty
const invalid: RecordModels['requirement'] = {...requirement,acceptance_criteria:[]};
const status: VerificationStatus = 'stale';
// @ts-expect-error invalid computed status
const badStatus: VerificationStatus = 'draft';
void [review, run, missing, empty, requirement, invalid, status, badStatus];
