import type { Diagnostic } from '../types';

/** Error messages never contain file contents. */
export class InfrastructureError extends Error {
  constructor(public readonly code: string, message: string) { super(message); this.name = 'InfrastructureError'; }
  toDiagnostic(): Diagnostic { return { code: this.code, message: this.message }; }
}
