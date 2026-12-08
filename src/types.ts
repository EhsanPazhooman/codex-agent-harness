import type { ResourceDiagnostic } from './resources/policy';

/** A machine-readable diagnostic and its human-readable explanation. */
export interface Diagnostic {
  code: string;
  message: string;
  resource?: Readonly<ResourceDiagnostic>;
}

/** The common envelope for machine-readable CLI responses. */
export type CliResult<T> =
  | { ok: true; data: T; warnings: Diagnostic[]; errors: [] }
  | { ok: false; data: null; warnings: Diagnostic[]; errors: [Diagnostic, ...Diagnostic[]] };
