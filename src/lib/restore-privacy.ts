// The review comes from an independent post-backup rights/retention register.
// It is an operator attestation, not proof that a backup is legally safe.
export type RestorePrivacyReview = {
  backupPath: string;
  reviewedAt: string;
  reference: string;
  excludedEnvelopeIds: string[];
  excludedFileKeys: string[];
};

export function isRestoreStorageKey(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 2048 &&
    !value.includes("\\") &&
    !/[\u0000-\u001f\u007f]/.test(value) &&
    value
      .split("/")
      .every((segment) => segment !== "" && segment !== "." && segment !== "..")
  );
}

export function parseRestorePrivacyReview(
  input: unknown,
  backupPath: string,
): RestorePrivacyReview {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Error("Restore privacy review required.");
  const row = input as Record<string, unknown>;
  const keys = [
    "backupPath",
    "reviewedAt",
    "reference",
    "excludedEnvelopeIds",
    "excludedFileKeys",
  ];
  if (
    Object.keys(row).some((key) => !keys.includes(key)) ||
    row.backupPath !== backupPath ||
    !backupPath.startsWith("database/") ||
    typeof row.reviewedAt !== "string" ||
    !Number.isFinite(Date.parse(row.reviewedAt)) ||
    Date.parse(row.reviewedAt) > Date.now() ||
    typeof row.reference !== "string" ||
    !/^[a-zA-Z0-9._-]{1,120}$/.test(row.reference) ||
    !Array.isArray(row.excludedEnvelopeIds) ||
    !row.excludedEnvelopeIds.every(
      (id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,200}$/.test(id),
    ) ||
    !Array.isArray(row.excludedFileKeys) ||
    !row.excludedFileKeys.every(isRestoreStorageKey)
  ) {
    throw new Error("Invalid or mismatched restore privacy review.");
  }
  return {
    backupPath,
    reviewedAt: row.reviewedAt,
    reference: row.reference,
    excludedEnvelopeIds: [...new Set(row.excludedEnvelopeIds as string[])],
    excludedFileKeys: [...new Set(row.excludedFileKeys as string[])],
  };
}

/** Deny takes priority; unreferenced or unsafe backup paths are never copied. */
export function mayRestoreFile(
  key: string,
  allowed: ReadonlySet<string>,
  denied: ReadonlySet<string>,
): boolean {
  return isRestoreStorageKey(key) && allowed.has(key) && !denied.has(key);
}
