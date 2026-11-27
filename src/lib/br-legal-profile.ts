import { createHash } from "node:crypto";
import { getDb, queryOne, type DbExecutor } from "./db/connection.ts";
import { brLegalProfileSchema, type BrLegalProfile, type BrLegalProfileView } from "./br-legal-profile-contract.ts";
import { canonicalJson } from "./utils/canonical-json.ts";

export function legalProfileDigest(profile: BrLegalProfile): string {
  return createHash("sha256").update(canonicalJson(brLegalProfileSchema.parse(profile))).digest("hex");
}

// D02: release-reviewed digest only. Neither environment nor administrator
// acknowledgment can turn a draft into a legally approved policy.
const RELEASE_APPROVED_DIGEST: string | null = null;

export function isApprovedLegalProfile(digest: string): boolean {
  return RELEASE_APPROVED_DIGEST !== null && digest === RELEASE_APPROVED_DIGEST;
}

export async function readBrLegalProfile(db: DbExecutor = getDb()): Promise<BrLegalProfileView> {
  const row = await queryOne<{ profile: unknown }>(db,
    "SELECT profile FROM public.br_legal_profile WHERE id");
  if (!row) return { profile: null, digest: null, approved: false };
  const profile = brLegalProfileSchema.parse(row.profile);
  const digest = legalProfileDigest(profile);
  return { profile, digest, approved: isApprovedLegalProfile(digest) };
}

/** Serialize saves via the existing installation settings row. Caller owns transaction. */
export async function saveBrLegalProfile(profile: BrLegalProfile, expectedDigest: string | null, db: DbExecutor): Promise<BrLegalProfileView | null> {
  await db.query("SELECT id FROM public.app_settings WHERE id FOR UPDATE");
  const before = await readBrLegalProfile(db);
  if (before.digest !== expectedDigest) return null;
  const parsed = brLegalProfileSchema.parse(profile);
  await db.query(
    "INSERT INTO public.br_legal_profile (id, profile, updated_at) VALUES (true, $1::jsonb, $2) ON CONFLICT (id) DO UPDATE SET profile = excluded.profile, updated_at = excluded.updated_at",
    [JSON.stringify(parsed), Math.floor(Date.now() / 1000)],
  );
  return readBrLegalProfile(db);
}
