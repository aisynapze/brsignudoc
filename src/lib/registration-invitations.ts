import { evaluateSignup, type SignupPolicy } from "./signup-policy.ts";

export const MAX_INVITEES = 10;

/** This is an invitation to register, not an account or team membership grant. */
export function invitationPolicyProblems(
  emails: readonly string[],
  policy: SignupPolicy,
): string[] {
  return emails.filter((email) => !evaluateSignup(email, policy).allowed);
}

export function normalizeInvitees(entries: readonly string[]): string[] {
  return [
    ...new Set(
      entries.map((email) => email.trim().toLowerCase()).filter(Boolean),
    ),
  ];
}

export type InvitationReceipt = {
  index: number;
  state: "accepted" | "unconfirmed";
};
export type InvitationBatchResult = {
  accepted: number;
  unconfirmed: number;
  results: InvitationReceipt[];
};

/** Results identify positions in the normalized request, not email addresses.
 * Require every position exactly once and counts consistent with outcomes. */
export function readInvitationBatchResult(
  value: unknown,
  count: number,
): InvitationBatchResult | null {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > MAX_INVITEES ||
    !value ||
    typeof value !== "object"
  )
    return null;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.results) || raw.results.length !== count) return null;
  const results: InvitationReceipt[] = [];
  const seen = new Set<number>();
  for (const item of raw.results) {
    if (
      !item ||
      typeof item !== "object" ||
      !Number.isInteger(item.index) ||
      item.index < 0 ||
      item.index >= count ||
      seen.has(item.index) ||
      (item.state !== "accepted" && item.state !== "unconfirmed")
    )
      return null;
    seen.add(item.index);
    results.push({ index: item.index, state: item.state });
  }
  const accepted = results.filter((item) => item.state === "accepted").length;
  const unconfirmed = count - accepted;
  if (raw.accepted !== accepted || raw.unconfirmed !== unconfirmed) return null;
  return {
    accepted,
    unconfirmed,
    results: results.sort((a, b) => a.index - b.index),
  };
}
