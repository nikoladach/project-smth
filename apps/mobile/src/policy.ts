// bump these when the user-facing copy of a consent changes
// the backend stores the version with each consent record so we can re-prompt on changes
export const CONSENT_VERSIONS = {
  gdpr: '2026-05-28',
  health_data: '2026-05-28',
  location_bg: '2026-05-28',
  share: '2026-05-28',
} as const;

export type ConsentKind = keyof typeof CONSENT_VERSIONS;
