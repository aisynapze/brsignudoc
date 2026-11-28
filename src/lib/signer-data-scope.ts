// An audit signer ID is a routing slot, not a stable personal identity.
type Row = Record<string, unknown>;
function record(value: unknown): Row {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
}
function own(value: unknown, email: string) {
  return typeof value === "string" && value.trim().toLowerCase() === email;
}

/** Export only explicitly attributable events. Never copy a correction's
 * other identity, sender credentials, internal message IDs or raw metadata. */
export function scopeSignerAuditEvent(row: Row, rawEmail: string): Row | null {
  const email = rawEmail.trim().toLowerCase();
  const metadata = record(row.metadata);
  const actor = row.actorType === "signer" && own(row.actorEmail, email);
  const subject = own(metadata.signerEmail, email);
  const recipient =
    row.event === "email_sent" && own(metadata.recipient, email);
  const previous =
    row.event === "signer_corrected" && own(metadata.previousEmail, email);
  if (!actor && !subject && !recipient && !previous) return null;
  // Conflicting signer identities are ambiguous, not evidence of ownership.
  if (
    row.actorType === "signer" &&
    (!actor || (typeof metadata.signerEmail === "string" && !subject))
  )
    return null;
  const result: Row = {
    envelopeId: row.envelopeId,
    event: row.event,
    actorType: row.actorType,
    createdAt: row.createdAt,
    actorEmail: actor ? row.actorEmail : null,
    ipAddress: actor ? row.ipAddress : null,
    userAgent: actor ? row.userAgent : null,
    metadata: {},
  };
  const scoped: Row = {};
  if (row.event === "signer_corrected") {
    if (previous) {
      scoped.previousEmail = metadata.previousEmail;
      if (typeof metadata.previousName === "string")
        scoped.previousName = metadata.previousName;
    }
    if (subject) {
      scoped.signerEmail = metadata.signerEmail;
      if (typeof metadata.signerName === "string")
        scoped.signerName = metadata.signerName;
    }
  } else {
    if (subject) {
      scoped.signerEmail = metadata.signerEmail;
      if (typeof metadata.signerName === "string")
        scoped.signerName = metadata.signerName;
    }
    if (recipient) {
      scoped.recipient = metadata.recipient;
      if (typeof metadata.template === "string")
        scoped.template = metadata.template;
    }
    if (actor) {
      // Explicitly enumerated signer evidence, not arbitrary nested metadata.
      for (const key of [
        "method",
        "locked",
        "disclosureVersion",
        "disclosureDigest",
        "documentSha256",
        "statement",
        "disclosureText",
        "signatureMeaning",
      ]) {
        const value = metadata[key];
        if (typeof value === "string" || typeof value === "boolean")
          scoped[key] = value;
      }
    }
  }
  result.metadata = scoped;
  return result;
}

/** Only the public participant fields are eligible for a subject export.
 * Unknown nested payloads and internal identifiers such as API secrets are
 * not copied even if a legacy webhook row happened to include them. */
export function scopeWebhookParticipant(row: Row): Row {
  const scoped: Row = {};
  for (const key of [
    "id",
    "name",
    "email",
    "role",
    "status",
    "order",
    "step",
    "ref",
    "signedAt",
    "declinedAt",
    "viewedAt",
    "declineReason",
  ]) {
    const value = row[key];
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      scoped[key] = value;
    }
  }
  return scoped;
}
