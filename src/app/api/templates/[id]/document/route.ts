import { NextResponse } from "next/server";
import { requireVerifiedSenderSession } from "@/lib/auth/route-session";
import { getTemplateDocumentForUser, TemplateError } from "@/lib/templates";
import { buildContentDisposition } from "@/lib/services/storage";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireVerifiedSenderSession(request);
  if (session instanceof Response) return session;
  const headers = {
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
  };
  try {
    const document = await getTemplateDocumentForUser(
      session.user.id,
      (await params).id,
    );
    return new Response(document.body.slice().buffer as ArrayBuffer, {
      headers: {
        ...headers,
        "content-type": "application/pdf",
        "content-disposition": buildContentDisposition(
          document.filename,
          "inline",
        ),
        "content-length": String(document.body.byteLength),
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof TemplateError
            ? error.message
            : "Não foi possível carregar o modelo.",
      },
      {
        status: error instanceof TemplateError ? error.statusCode : 500,
        headers,
      },
    );
  }
}
