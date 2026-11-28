import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminSession } from "@/lib/auth/admin";
import { buildBranding } from "@/lib/branding";
import { emailSchema } from "@/lib/schemas/common";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";
import { logSecurityEvent } from "@/lib/security/logging";
import { getClientIpAddress, getRequestPathname } from "@/lib/security/request";
import {
  invitationPolicyProblems,
  MAX_INVITEES,
  normalizeInvitees,
  type InvitationReceipt,
} from "@/lib/registration-invitations";
import { createEmailService, canSendEmail } from "@/lib/services/email";
import { withUserEmailLegalFooter } from "@/lib/services/email-legal-footer";
import {
  readStoredSettings,
  resolveSettings,
  toSignupPolicy,
} from "@/lib/settings";
import { getEnv } from "@/lib/utils/env";
import { escapeHtml } from "@/lib/utils/html";

const bodySchema = z
  .object({ emails: z.array(emailSchema).min(1).max(MAX_INVITEES) })
  .strict();
const headers = { "cache-control": "private, no-store" };

export async function POST(request: Request) {
  const session = await requireAdminSession(request);
  if (session instanceof Response) return session;
  if (
    !(request.headers.get("content-type") ?? "")
      .toLowerCase()
      .startsWith("application/json")
  ) {
    return NextResponse.json(
      { error: "Envie uma solicitação JSON." },
      { headers, status: 415 },
    );
  }
  const appUrl = getEnv().appUrl;
  if (!appUrl)
    return NextResponse.json(
      { error: "Endereço da instalação indisponível." },
      { headers, status: 503 },
    );
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(appUrl).origin) {
    return NextResponse.json(
      { error: "Origem não autorizada." },
      { headers, status: 403 },
    );
  }
  const limited = await applyRateLimit({
    category: "registration_invitations",
    key: buildRateLimitKey(["registration-invitations", session.user.id]),
    limit: 5,
    windowMs: 10 * 60 * 1000,
    request,
    userId: session.user.id,
  });
  if (limited) {
    limited.headers.set("cache-control", "private, no-store");
    return limited;
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Informe de 1 a 10 e-mails válidos." },
      { headers, status: 400 },
    );
  const emails = normalizeInvitees(parsed.data.emails);
  try {
    const stored = await readStoredSettings();
    if (!stored || !stored.setupCompletedAt)
      return NextResponse.json(
        { error: "Conclua a configuração inicial." },
        { headers, status: 409 },
      );
    const settings = resolveSettings(stored);
    if (settings.hosted)
      return NextResponse.json(
        { error: "Convites indisponíveis nesta instalação." },
        { headers, status: 403 },
      );
    // All recipients must be eligible under the saved policy before any mail is sent.
    if (invitationPolicyProblems(emails, toSignupPolicy(settings)).length) {
      return NextResponse.json(
        {
          error:
            "Um ou mais endereços não podem criar conta com a regra de cadastro salva. Nenhum convite foi enviado.",
        },
        { headers, status: 400 },
      );
    }
    if (!canSendEmail())
      return NextResponse.json(
        { error: "Configure o envio de e-mails em Organização." },
        { headers, status: 409 },
      );
    const branding = buildBranding(settings);
    const signupUrl = new URL("/signup", appUrl).toString();
    const name = branding.productName;
    const body = withUserEmailLegalFooter(
      {
        textBody: `Você foi convidado a criar uma conta em ${name}.\n\n${signupUrl}\n\nO cadastro segue as regras da organização. O convite não concede acesso a documentos ou equipes.`,
        htmlBody: `<p>Você foi convidado a criar uma conta em ${escapeHtml(name)}.</p><p><a href="${escapeHtml(signupUrl)}">Criar conta</a></p><p>O cadastro segue as regras da organização. O convite não concede acesso a documentos ou equipes.</p>`,
      },
      branding,
    );
    const emailService = createEmailService();
    let accepted = 0;
    let unconfirmed = 0;
    const results: InvitationReceipt[] = [];
    for (const [index, email] of emails.entries()) {
      let state: InvitationReceipt["state"] = "unconfirmed";
      try {
        const result = await emailService.send({
          ...body,
          to: email,
          subject: "Convite para criar uma conta",
          template: "team_invitation",
        });
        if (result.accepted.includes(email) && !result.rejected.includes(email))
          state = "accepted";
      } catch {
        /* A transport error cannot prove non-delivery. */
      }
      if (state === "accepted") accepted++;
      else unconfirmed++;
      results.push({ index, state });
    }
    logSecurityEvent("info", {
      category: "registration_invitations_requested",
      message: "Registration invitations processed.",
      userId: session.user.id,
      ipAddress: getClientIpAddress(request.headers),
      path: getRequestPathname(request),
      metadata: { accepted, unconfirmed },
    });
    return NextResponse.json(
      { accepted, unconfirmed, results },
      { headers, status: 200 },
    );
  } catch {
    // Do not include recipient addresses or provider payloads in security logs.
    logSecurityEvent("error", {
      category: "registration_invitations_failure",
      message: "Registration invitation request failed.",
      userId: session.user.id,
      path: getRequestPathname(request),
    });
    return NextResponse.json(
      {
        error:
          "Não foi possível confirmar os convites. Confira antes de repetir.",
      },
      { headers, status: 500 },
    );
  }
}
