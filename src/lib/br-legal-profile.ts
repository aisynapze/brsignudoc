import { createHash } from "node:crypto";
import { getDb, queryOne, type DbExecutor } from "./db/connection.ts";
import {
  brLegalProfileSchema,
  hasCompleteProviderReview,
  type BrLegalProfile,
  type BrLegalProfileView,
} from "./br-legal-profile-contract.ts";
import { canonicalJson } from "./utils/canonical-json.ts";
import {
  buildBrazilianDraftDisclosure,
  BR_DRAFT_CONSENT_STATEMENT,
  BR_DRAFT_DISCLOSURE_VERSION,
} from "./disclosure-snapshot.ts";
import {
  BR_DRAFT_PERMITTED_USE_VERSION,
  PERMITTED_USE_VERSION,
  PT_BR_PERMITTED_USE_VERSION,
} from "./permitted-uses.ts";

export function legalProfileDigest(profile: BrLegalProfile): string {
  return createHash("sha256")
    .update(canonicalJson(brLegalProfileSchema.parse(profile)))
    .digest("hex");
}

// D02: release-reviewed digest only. Neither environment nor administrator
// acknowledgment can turn a draft into a legally approved policy.
const RELEASE_APPROVED_DIGEST: string | null = null;

/** Pin the exact reviewed text and identity, not just an administrator flag. */
export function legalPolicyDigest(profile: BrLegalProfile): string {
  return createHash("sha256")
    .update(
      canonicalJson({
        profile: brLegalProfileSchema.parse(profile),
        disclosureVersion: BR_DRAFT_DISCLOSURE_VERSION,
        disclosureStatement: BR_DRAFT_CONSENT_STATEMENT,
        disclosureTemplate: buildBrazilianDraftDisclosure({
          senderName: "{sender}",
          contactAddress: "{contact}",
        }),
        permittedUseVersion: BR_DRAFT_PERMITTED_USE_VERSION,
      }),
    )
    .digest("hex");
}

export function isApprovedLegalProfile(digest: string): boolean {
  return RELEASE_APPROVED_DIGEST !== null && digest === RELEASE_APPROVED_DIGEST;
}

export function resolveBrLegalPolicy(
  profile: BrLegalProfile | null,
  approvedDigest: string | null,
) {
  if (approvedDigest === null) return null;
  if (
    !profile ||
    legalPolicyDigest(profile) !== approvedDigest ||
    !profile.terms ||
    !profile.privacy ||
    !profile.permittedUse ||
    !hasCompleteProviderReview(profile)
  ) {
    throw new Error(
      "Approved Brazilian legal configuration is unavailable or changed",
    );
  }
  return {
    profile,
    digest: approvedDigest,
    permittedUseVersion: `${BR_DRAFT_PERMITTED_USE_VERSION}:${approvedDigest}`,
  };
}

export async function readActiveBrLegalPolicy(db?: DbExecutor) {
  if (RELEASE_APPROVED_DIGEST === null) return null;
  return resolveBrLegalPolicy(
    (await readBrLegalProfile(db ?? getDb())).profile,
    RELEASE_APPROVED_DIGEST,
  );
}

export function permittedUseVersionMatches(
  requested: string | undefined,
  approved: ReturnType<typeof resolveBrLegalPolicy>,
): boolean {
  return approved
    ? requested === approved.permittedUseVersion
    : requested === undefined ||
        requested === PERMITTED_USE_VERSION ||
        requested === PT_BR_PERMITTED_USE_VERSION;
}

export async function readBrLegalProfile(
  db: DbExecutor = getDb(),
): Promise<BrLegalProfileView> {
  const row = await queryOne<{ profile: unknown }>(
    db,
    "SELECT profile FROM public.br_legal_profile WHERE id",
  );
  if (!row)
    return { profile: null, digest: null, approved: false, reviewDigest: null };
  const profile = brLegalProfileSchema.parse(row.profile);
  const digest = legalProfileDigest(profile);
  const reviewDigest = legalPolicyDigest(profile);
  return {
    profile,
    digest,
    reviewDigest,
    approved: isApprovedLegalProfile(reviewDigest),
  };
}

/** Serialize singleton saves, including initial creation on an empty table. Caller owns transaction. */
export async function saveBrLegalProfile(
  profile: BrLegalProfile,
  expectedDigest: string | null,
  db: DbExecutor,
): Promise<BrLegalProfileView | null> {
  await db.query(
    "LOCK TABLE public.br_legal_profile IN SHARE ROW EXCLUSIVE MODE",
  );
  const before = await readBrLegalProfile(db);
  if (before.digest !== expectedDigest) return null;
  const parsed = brLegalProfileSchema.parse(profile);
  // An approved release cannot silently fall back to legacy after editing its pinned text.
  if (
    RELEASE_APPROVED_DIGEST !== null &&
    legalPolicyDigest(parsed) !== RELEASE_APPROVED_DIGEST
  )
    return null;
  await db.query(
    "INSERT INTO public.br_legal_profile (id, profile, updated_at) VALUES (true, $1::jsonb, $2) ON CONFLICT (id) DO UPDATE SET profile = excluded.profile, updated_at = excluded.updated_at",
    [JSON.stringify(parsed), Math.floor(Date.now() / 1000)],
  );
  return readBrLegalProfile(db);
}
