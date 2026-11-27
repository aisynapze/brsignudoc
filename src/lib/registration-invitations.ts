import { evaluateSignup, type SignupPolicy } from "./signup-policy.ts";

export const MAX_INVITEES = 10;

/** This is an invitation to register, not an account or team membership grant. */
export function invitationPolicyProblems(emails: readonly string[], policy: SignupPolicy): string[] {
  return emails.filter(email => !evaluateSignup(email, policy).allowed);
}

export function normalizeInvitees(entries: readonly string[]): string[] {
  return [...new Set(entries.map(email => email.trim().toLowerCase()).filter(Boolean))];
}
