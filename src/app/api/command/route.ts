import { NextResponse } from "next/server";
import { requireVerifiedSenderSession } from "@/lib/auth/route-session";
import { searchCommandsForUser } from "@/lib/command";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";

const headers = { "cache-control": "private, no-store" };

async function search(request: Request, query: string) {
  const session = await requireVerifiedSenderSession(request);
  if (session instanceof Response) {
    session.headers.set("cache-control", headers["cache-control"]);
    return session;
  }
  const limited = await applyRateLimit({
    category: "command_menu_read",
    key: buildRateLimitKey(["command-menu", session.user.id]),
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
    return NextResponse.json(
      await searchCommandsForUser(session.user.id, query),
      { headers },
    );
  } catch {
    return NextResponse.json(
      { error: "Não foi possível carregar a pesquisa." },
      { headers, status: 500 },
    );
  }
}

/** Upstream route: recent owned documents/templates. */
export function GET(request: Request) {
  return search(request, "");
}
/** Read-only search avoids putting recipient addresses in request URLs. */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== "search") ||
    !("search" in body) ||
    typeof body.search !== "string" ||
    body.search.length > 160
  ) {
    return NextResponse.json(
      { error: "Pesquisa inválida." },
      { headers, status: 400 },
    );
  }
  return search(request, body.search);
}
