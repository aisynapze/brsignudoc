import { z } from "zod";
import { normalizeBrazilianWhatsAppPhone } from "../whatsapp-phone.ts";
import {
  isWhatsAppMessageId,
  type WhatsAppAccount,
} from "./whatsapp-receipts.ts";

export type WhatsAppTransportConfig = WhatsAppAccount & {
  graphVersion: string;
  accessToken: string;
  appUrl: string;
  inviteTemplate: string;
  approvalTemplate?: string;
};
export type WhatsAppSendResult =
  | { outcome: "accepted"; messageId: string }
  | { outcome: "failed" | "unknown"; reasonCode: string };
export type WhatsAppInvitation = {
  to: string;
  role: "signer" | "approver";
  senderName: string;
  signingUrl: string;
};

const templateName = /^[a-z0-9_]{1,512}$/;
const configSchema = z.object({
  wabaId: z.string().regex(/^\d{1,32}$/),
  phoneNumberId: z.string().regex(/^\d{1,32}$/),
  graphVersion: z.string().regex(/^v[1-9]\d{0,2}\.0$/),
  accessToken: z
    .string()
    .min(1)
    .max(4096)
    .regex(/^[!-~]+$/),
  appUrl: z.string().url(),
  inviteTemplate: z.string().regex(templateName),
  approvalTemplate: z.string().regex(templateName).optional(),
});
const successSchema = z.object({
  messaging_product: z.literal("whatsapp"),
  messages: z
    .array(z.object({ id: z.string().refine(isWhatsAppMessageId) }))
    .length(1),
});

function resolveOrigin(value: string): URL {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw new Error("Invalid installation origin");
  return url;
}

export function buildWhatsAppTemplateRequest(
  config: WhatsAppTransportConfig,
  input: WhatsAppInvitation,
) {
  const checked = configSchema.safeParse(config);
  if (!checked.success) throw new Error("Invalid WhatsApp configuration");
  const origin = resolveOrigin(config.appUrl);
  const link = new URL(input.signingUrl);
  if (
    link.origin !== origin.origin ||
    link.username ||
    link.password ||
    link.search ||
    link.hash ||
    !/^\/sign\/[A-Za-z0-9_-]{16,512}$/.test(link.pathname)
  ) {
    throw new Error("Invalid signing link");
  }
  const phone = normalizeBrazilianWhatsAppPhone(input.to);
  if (!phone) throw new Error("Invalid recipient phone");
  const name = input.senderName.trim();
  if (!name || name.length > 256 || /[\x00-\x1f\x7f]/.test(name)) {
    throw new Error("Invalid sender name");
  }
  const template =
    input.role === "approver" ? config.approvalTemplate : config.inviteTemplate;
  if (!template) throw new Error("Approval template unavailable");
  return {
    messaging_product: "whatsapp",
    to: phone.slice(1),
    type: "template",
    template: {
      name: template,
      language: { code: "pt_BR" },
      components: [
        { type: "body", parameters: [{ type: "text", text: name }] },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [
            { type: "text", text: link.pathname.slice("/sign/".length) },
          ],
        },
      ],
    },
  };
}

async function readBoundedJson(response: Response): Promise<unknown> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0;
  let text = "";
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > 65536) return null;
      text += decoder.decode(next.value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } catch {
    return null;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/** Explicitly injected transport; never called by production while D06 is pending.
 * No raw request/response, authorization header, phone or token is logged.
 */
export async function sendWhatsAppSigningInvitation(
  config: WhatsAppTransportConfig,
  input: WhatsAppInvitation,
  fetcher: typeof fetch = fetch,
): Promise<WhatsAppSendResult> {
  let body;
  try {
    body = buildWhatsAppTemplateRequest(config, input);
  } catch {
    return { outcome: "failed", reasonCode: "invalid_configuration_or_input" };
  }
  try {
    const response = await fetcher(
      `https://graph.facebook.com/${config.graphVersion}/${config.phoneNumberId}/messages`,
      {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        headers: {
          authorization: `Bearer ${config.accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (response.status >= 400 && response.status < 500) {
      await response.body?.cancel().catch(() => undefined);
      return { outcome: "failed", reasonCode: `http_${response.status}` };
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return { outcome: "unknown", reasonCode: `http_${response.status}` };
    }
    const parsed = successSchema.safeParse(await readBoundedJson(response));
    if (!parsed.success || !parsed.data.messages[0]) {
      return { outcome: "unknown", reasonCode: "malformed_success" };
    }
    return { outcome: "accepted", messageId: parsed.data.messages[0].id };
  } catch {
    return { outcome: "unknown", reasonCode: "transport_ambiguous" };
  }
}
