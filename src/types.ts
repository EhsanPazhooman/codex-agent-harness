/** A machine-readable diagnostic and its human-readable explanation. */
export interface Diagnostic {
  code: string;
  message: string;
}

/** The common envelope for machine-readable CLI responses. */
export interface CliResult<T> {
  ok: boolean;
  data: T;
  warnings: Diagnostic[];
  errors: Diagnostic[];
}
