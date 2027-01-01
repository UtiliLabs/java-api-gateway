/** Read projection only. Neither UI nor read API owns the runtime control state. */
export type ProtectionState = 'NORMAL' | 'WARN' | 'LIMIT' | 'OPEN' | 'RECOVERING' | 'UNKNOWN';
export type ProtectionScope = 'CLIENT' | 'SRC' | 'API' | 'ENDPOINT' | 'TGT' | 'GROUP' | 'CONSUMER' | 'AUX' | 'NODE';
export interface ProtectionObservation {
  readonly id: string;
  readonly scope: ProtectionScope;
  readonly target: string;
  readonly state: ProtectionState;
  readonly reason: string;
  readonly effectiveThreshold: string;
  readonly resource: string;
  readonly policyOrigin: string;
  readonly since: string | null;
  readonly observedAt: string | null;
  readonly nextProbe: string | null;
  readonly affectedApis: readonly string[];
  readonly affectedCount: number | null;
  readonly manual: boolean;
  readonly security: boolean;
  readonly history: readonly {readonly at: string; readonly description: string}[];
  readonly fresh: boolean;
}
export interface ProtectionSnapshot {
  readonly environment: string;
  readonly observedAt: string;
  readonly records: readonly ProtectionObservation[];
  readonly partial: boolean;
}
