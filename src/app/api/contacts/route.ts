import { NextResponse } from "next/server";
import { requireVerifiedSenderSession } from "@/lib/auth/route-session";
import {
  listContactBookForUser,
  listContactsForUser,
  normalizeContactLimit,
  normalizeContactSearch,
} from "@/lib/contacts";
import { getDb } from "@/lib/db/connection";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";

const headers = { "cache-control": "private, no-store" };

async function readContacts(
  request: Request,
  search: unknown,
  limit: unknown,
  documents: boolean,
) {
  const session = await requireVerifiedSenderSession(request);
  if (session instanceof Response) {
    session.headers.set("cache-control", headers["cache-control"]);
    return session;
  }
  const limited = await applyRateLimit({
    category: "contacts_read",
    key: buildRateLimitKey(["contacts", session.user.id]),
    limit: 300,
    request,
    userId: session.user.id,
    windowMs: 600_000,
  });
  if (limited) {
    limited.headers.set("cache-control", headers["cache-control"]);
    return limited;
  }
  try {
    const options = {
      search: normalizeContactSearch(search),
      limit: normalizeContactLimit(limit),
    };
    const contacts = documents
      ? await listContactBookForUser(session.user.id, options, getDb())
      : await listContactsForUser(session.user.id, options, getDb());
    return NextResponse.json({ contacts }, { headers });
  } catch {
    // Search terms may contain personal data: never log them or raw errors.
    return NextResponse.json(
      { error: "Não foi possível carregar os contatos." },
      { headers, status: 500 },
    );
  }
}

/** Upstream-compatible read API. Prefer POST for searches containing PII. */
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return readContacts(
    request,
    params.get("search"),
    params.get("limit"),
    params.get("documents") === "1",
  );
}

/** Read-only body-based search used by the UI, avoiding email in URLs. */
export async function POST(request: Request) {
  const input: unknown = await request.json().catch(() => null);
  if (!input || typeof input !== "object" || Array.isArray(input))
    return NextResponse.json(
      { error: "Pesquisa inválida." },
      { headers, status: 400 },
    );
  const body = input as Record<string, unknown>;
  if (
    Object.keys(body).some(
      (key) => !["search", "limit", "documents"].includes(key),
    ) ||
    (body.search !== undefined && typeof body.search !== "string") ||
    (body.limit !== undefined && typeof body.limit !== "number") ||
    (body.documents !== undefined && typeof body.documents !== "boolean")
  ) {
    return NextResponse.json(
      { error: "Pesquisa inválida." },
      { headers, status: 400 },
    );
  }
  return readContacts(
    request,
    body.search,
    body.limit,
    body.documents === true,
  );
}
