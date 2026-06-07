import type { VerdictLevel } from '@app/shared';

export const VERDICT_COLOR: Record<VerdictLevel, string> = {
  safe: '#22c55e',
  caution: '#f59e0b',
  unsafe: '#ef4444',
  unknown: '#94a3b8',
};

export const VERDICT_LABEL_KEY: Record<VerdictLevel, string> = {
  safe: 'verdict.safe',
  caution: 'verdict.caution',
  unsafe: 'verdict.unsafe',
  unknown: 'verdict.unknown',
};
