import { NextResponse } from "next/server";

import { requireVerifiedSenderSession } from "@/lib/auth/route-session";
import { getDb } from "@/lib/db/connection";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";
import { logRouteError } from "@/lib/security/logging";
import { getClientIpAddress, getRequestPathname } from "@/lib/security/request";
import { deleteTemplate, renameTemplate, TemplateError } from "@/lib/templates";

type TemplateRouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function DELETE(request: Request, context: TemplateRouteContext) {
  const sessionResult = await requireVerifiedSenderSession(request);

  if (sessionResult instanceof Response) {
    return sessionResult;
  }

  const session = sessionResult;
  const { id } = await context.params;

  try {
    await deleteTemplate(session.user.id, id, { database: getDb() });

    return NextResponse.json({ deletedTemplateId: id }, { status: 200 });
  } catch (error) {
    if (error instanceof TemplateError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    logRouteError(error, {
      category: "template_delete_failure",
      ipAddress: getClientIpAddress(request.headers),
      message: "Unexpected failure while deleting a template.",
      path: getRequestPathname(request),
      userId: session.user.id,
    });

    return NextResponse.json(
      { error: "Unable to delete this template." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, context: TemplateRouteContext) {
  const session = await requireVerifiedSenderSession(request);
  if (session instanceof Response) return session;
  const headers = { "cache-control": "private, no-store" };
  const limited = await applyRateLimit({
    category: "template_rename",
    key: buildRateLimitKey(["template-rename", session.user.id]),
    limit: 60,
    windowMs: 60_000,
    request,
    userId: session.user.id,
  });
  if (limited) return limited;
  const payload: unknown = await request.json().catch(() => null);
  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    Object.keys(payload).length !== 1 ||
    !("name" in payload)
  )
    return NextResponse.json(
      { error: "Nome inválido." },
      { status: 400, headers },
    );
  try {
    return NextResponse.json(
      await renameTemplate(
        session.user.id,
        (await context.params).id,
        payload.name,
      ),
      { headers },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof TemplateError
            ? error.message
            : "Não foi possível renomear o modelo.",
      },
      {
        status: error instanceof TemplateError ? error.statusCode : 500,
        headers,
      },
    );
  }
}
