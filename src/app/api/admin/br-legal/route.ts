import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth/admin";
import { readBrLegalProfile, saveBrLegalProfile } from "@/lib/br-legal-profile";
import {
  brLegalSaveSchema,
  BR_LEGAL_ACKNOWLEDGMENT,
} from "@/lib/br-legal-profile-contract";
import { getDb, withTransaction } from "@/lib/db/connection";
import { recordSystemAuditEvent } from "@/lib/services/system-audit";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";

const headers = { "cache-control": "private, no-store" };

export async function GET(request: Request) {
  const session = await requireAdminSession(request);
  if (session instanceof Response) return session;
  try {
    return NextResponse.json(await readBrLegalProfile(), { headers });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível carregar a configuração jurídica." },
      { status: 503, headers },
    );
  }
}

export async function PUT(request: Request) {
  const session = await requireAdminSession(request);
  if (session instanceof Response) return session;
  const limited = await applyRateLimit({
    category: "organization_settings_update",
    key: buildRateLimitKey(["br-legal", session.user.id]),
    limit: 30,
    request,
    userId: session.user.id,
    windowMs: 600000,
  });
  if (limited) return limited;
  const body = brLegalSaveSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success)
    return NextResponse.json(
      { error: "Confira os dados e confirme a versão atual do aviso." },
      { status: 400, headers },
    );
  try {
    const saved = await withTransaction(async (tx) => {
      const next = await saveBrLegalProfile(
        body.data.profile,
        body.data.expectedDigest,
        tx,
      );
      if (next && next.digest !== body.data.expectedDigest) {
        await recordSystemAuditEvent(
          {
            actorEmail: session.user.email,
            actorUserId: session.user.id,
            event: "settings_changed",
            metadata: {
              brLegalProfile: {
                previousDigest: body.data.expectedDigest,
                digest: next.digest,
                reviewDigest: next.reviewDigest,
                acknowledgmentVersion: body.data.acknowledgmentVersion,
                statement: BR_LEGAL_ACKNOWLEDGMENT,
                approved: next.approved,
              },
            },
          },
          tx,
        );
      }
      return next;
    }, getDb());
    if (!saved)
      return NextResponse.json(
        { error: "A configuração mudou. Recarregue antes de salvar." },
        { status: 409, headers },
      );
    return NextResponse.json(saved, { headers });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível salvar a configuração jurídica." },
      { status: 503, headers },
    );
  }
}
