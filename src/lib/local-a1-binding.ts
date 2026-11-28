/** Bind encrypted challenge metadata to its persisted session row.
 * A match is necessary, not sufficient, for certificate trust.
 */
export type LocalA1SessionBinding = {
  id: string;
  envelopeId: string;
  signerId: string;
  baseSha256: string | null;
  contentDigest: string;
  revisionKey: string;
  expiresAt: number;
  submittedAt: number;
};

export function matchesLocalA1Session(
  expected: LocalA1SessionBinding,
  actual: LocalA1SessionBinding,
): boolean {
  return (
    expected.id === actual.id &&
    expected.envelopeId === actual.envelopeId &&
    expected.signerId === actual.signerId &&
    expected.baseSha256 === actual.baseSha256 &&
    expected.contentDigest === actual.contentDigest &&
    expected.revisionKey === actual.revisionKey &&
    expected.expiresAt === actual.expiresAt &&
    expected.submittedAt === actual.submittedAt
  );
}

/** Validity is half-open and must still hold after the final lock wait. */
export function localA1EvidenceIsCurrent(
  now: number,
  ...windows: readonly { validFrom: number; validUntil: number }[]
): boolean {
  return (
    Number.isSafeInteger(now) &&
    now > 0 &&
    windows.length > 0 &&
    windows.every(
      (window) =>
        Number.isSafeInteger(window.validFrom) &&
        Number.isSafeInteger(window.validUntil) &&
        window.validFrom > 0 &&
        window.validFrom <= now &&
        now < window.validUntil,
    )
  );
}
