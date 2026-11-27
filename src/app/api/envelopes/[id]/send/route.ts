import { NextResponse } from "next/server";

import { requireVerifiedSenderSession } from "@/lib/auth/route-session";
import { getDb } from "@/lib/db/connection";
import { PERMITTED_USE_VERSION } from "@/lib/permitted-uses";
import { EnvelopeMutationError, sendDraftEnvelope } from "@/lib/envelopes";
import { sendEnvelopeOptionsSchema } from "@/lib/schemas/envelope";
import { logRouteError } from "@/lib/security/logging";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";
import {
  getClientIpAddress,
  getRequestPathname,
  getRequestUserAgent,
} from "@/lib/security/request";

type EnvelopeSendRouteContext = {
  params: Promise<{
    id: string;
  }>;
};

type SendEnvelopeRequest = {
  expiresInDays?: unknown;
  reminderIntervalDays?: unknown;
  signatureLevel?: unknown;
  signaturePolicy?: unknown;
  signatureMethod?: unknown;
  permittedUseConfirmed?: boolean;
  permittedUseVersion?: unknown;
};

export async function POST(
  request: Request,
  context: EnvelopeSendRouteContext,
) {
  const sessionResult = await requireVerifiedSenderSession(request);

  if (sessionResult instanceof Response) {
    return sessionResult;
  }

  const session = sessionResult;
  const { id } = await context.params;
  const ipAddress = getClientIpAddress(request.headers);
  const rateLimitResponse = await applyRateLimit({
    category: "draft_envelope_send",
    key: buildRateLimitKey(["envelope-send", session.user.id]),
    limit: 10,
    request,
    userId: session.user.id,
    windowMs: 60 * 60 * 1000,
  });

  if (rateLimitResponse) {
    rateLimitResponse.headers.set("cache-control", "private, no-store");
    return rateLimitResponse;
  }

  const body = (await request
    .json()
    .catch(() => null)) as SendEnvelopeRequest | null;

  if (body?.permittedUseConfirmed !== true) {
    return NextResponse.json(
      {
        error:
          "Confirm that this envelope is an ordinary business agreement before sending.",
      },
      { status: 400 },
    );
  }

  // Accept legacy callers that omit a version; a versioned client must
  // never confirm a different policy than the one recorded by send.
  if (body.permittedUseVersion !== undefined && body.permittedUseVersion !== PERMITTED_USE_VERSION) {
    return NextResponse.json({ error: "Os usos permitidos foram atualizados. Recarregue a revisão antes de enviar." }, { status: 409 });
  }

  const options = sendEnvelopeOptionsSchema.safeParse({
    expiresInDays: body.expiresInDays ?? undefined,
    reminderIntervalDays: body.reminderIntervalDays ?? undefined,
    signatureLevel: body.signatureLevel ?? undefined,
    signaturePolicy: body.signaturePolicy ?? undefined,
    signatureMethod: body.signatureMethod ?? undefined,
  });

  if (!options.success) {
    return NextResponse.json(
      {
        error:
          "Choose a deadline between 1 and 365 days from now, reminders between 1 and 30 days apart, and a signature type this install offers.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await sendDraftEnvelope(
      session.user.id,
      id,
      {
        expiresInDays: options.data.expiresInDays,
        reminderIntervalDays: options.data.reminderIntervalDays,
        signatureLevel: options.data.signatureLevel,
        signaturePolicy: options.data.signaturePolicy,
        signatureMethod: options.data.signatureMethod,
        ipAddress,
        senderEmail: session.user.email,
        senderName:
          typeof session.user.name === "string" && session.user.name.trim()
            ? session.user.name
            : session.user.email,
        userAgent: getRequestUserAgent(request.headers),
      },
      {
        database: getDb(),
      },
    );

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof EnvelopeMutationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    logRouteError(error, {
      category: "draft_envelope_send_failure",
      ipAddress,
      message: "Unexpected failure while sending an envelope.",
      path: getRequestPathname(request),
      userId: session.user.id,
    });

    return NextResponse.json(
      { error: "Unable to send this envelope." },
      { status: 500 },
    );
  }
}
