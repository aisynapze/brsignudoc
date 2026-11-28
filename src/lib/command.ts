import { type DbExecutor, getDb, queryMany } from "./db/connection.ts";
import type { EnvelopeStatus } from "./types/domain.ts";

export type CommandDocument = {
  id: string;
  title: string;
  status: EnvelopeStatus | "expired";
  href: string;
};
export type CommandTemplate = { id: string; name: string; href: string };
export type CommandResults = {
  documents: CommandDocument[];
  templates: CommandTemplate[];
};
export const COMMAND_LIMIT = 40;
export function normalizeCommandSearch(value: unknown): string {
  return typeof value === "string"
    ? value.trim().toLowerCase().slice(0, 160)
    : "";
}

/** Search owned rows only, before limiting results. Recipient addresses may
 * match, but never leave this endpoint. No document bodies or audit data. */
export async function searchCommandsForUser(
  userId: string,
  search: string,
  database: DbExecutor = getDb(),
  now = Math.floor(Date.now() / 1000),
): Promise<CommandResults> {
  const needle = normalizeCommandSearch(search);
  const [documents, templates] = await Promise.all([
    queryMany<{
      id: string;
      title: string;
      status: EnvelopeStatus;
      expiresAt: number | null;
    }>(
      database,
      `
      SELECT e.id, e.title, e.status, e.expires_at AS "expiresAt"
      FROM envelopes e
      WHERE e.user_id = $1 AND (
        $2::text = '' OR position($2::text in lower(e.title)) > 0 OR EXISTS (
          SELECT 1 FROM signers s WHERE s.envelope_id = e.id
            AND position($2::text in lower(s.email)) > 0
            AND lower(s.email) NOT LIKE '%@template-role.invalid'
        )
      )
      ORDER BY e.created_at DESC, e.id DESC LIMIT $3
    `,
      [userId, needle, COMMAND_LIMIT],
    ),
    queryMany<{ id: string; name: string }>(
      database,
      `
      SELECT id, name FROM templates
      WHERE user_id = $1 AND ($2::text = '' OR position($2::text in lower(name)) > 0)
      ORDER BY created_at DESC, id DESC LIMIT $3
    `,
      [userId, needle, COMMAND_LIMIT],
    ),
  ]);
  return {
    documents: documents.map((row) => ({
      id: row.id,
      title: row.title,
      status:
        row.status === "sent" && row.expiresAt !== null && row.expiresAt <= now
          ? "expired"
          : row.status,
      href: `/envelopes/${encodeURIComponent(row.id)}`,
    })),
    templates: templates.map((row) => ({
      id: row.id,
      name: row.name,
      href: `/templates/${encodeURIComponent(row.id)}/use`,
    })),
  };
}
