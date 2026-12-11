import { NextResponse } from "next/server";

import { requireVerifiedSenderSession } from "@/lib/auth/route-session";
import { logRouteError } from "@/lib/security/logging";
import { getRequestPathname } from "@/lib/security/request";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";
import { retryCompletionEmails, SigningMutationError } from "@/lib/signing";

const headers = { "cache-control": "private, no-store" };

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireVerifiedSenderSession(request);
  if (session instanceof Response) return session;

  const { id } = await context.params;
  const limit = await applyRateLimit({
    category: "completion_email_retry",
    key: buildRateLimitKey(["completion-email", session.user.id, id]),
    limit: 5,
    request,
    userId: session.user.id,
    windowMs: 60 * 60 * 1000,
  });
  if (limit) return limit;

  try {
    const receipts = await retryCompletionEmails(session.user.id, id);
    if (!receipts) {
      return NextResponse.json(
        { error: "Envelope concluído não encontrado." },
        { headers, status: 404 },
      );
    }
    return NextResponse.json({ receipts }, { headers });
  } catch (error) {
    if (error instanceof SigningMutationError) {
      return NextResponse.json(
        { error: error.message },
        { headers, status: error.statusCode },
      );
    }
    logRouteError(error, {
      category: "completion_email_retry_failure",
      message: "Unable to retry completion emails.",
      path: getRequestPathname(request),
      userId: session.user.id,
    });
    return NextResponse.json(
      {
        error:
          "Não foi possível reenviar as cópias. Atualize a página para conferir a situação.",
      },
      { headers, status: 500 },
    );
  }
}
