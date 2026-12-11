"use client";

import { useState } from "react";
import { z } from "zod";

import { ShellButton } from "@/components/shared/form-shell";
import type { CompletionEmailReceipt } from "@/lib/completion-email-status";

const receiptResponse = z.object({
  receipts: z.array(
    z.object({
      recipientKey: z.string(),
      status: z.enum(["pending", "sending", "accepted", "failed", "unknown"]),
    }),
  ),
});

const statusLabels = {
  accepted: "Aceito pelo serviço de e-mail",
  failed: "Falha no envio",
  pending: "Aguardando envio",
  sending: "Envio ainda sem confirmação",
  unknown: "Envio sem confirmação",
} satisfies Record<CompletionEmailReceipt["status"], string>;

export function CompletionEmailPanel({
  envelopeId,
  initialReceipts = [],
  recipients,
}: {
  envelopeId: string;
  initialReceipts?: CompletionEmailReceipt[];
  recipients: ReadonlyArray<{ id: string; name: string }>;
}) {
  const [receipts, setReceipts] = useState(initialReceipts);
  const [feedback, setFeedback] = useState("");
  const [isRetrying, setIsRetrying] = useState(false);
  const retryable = receipts.some(
    ({ status }) => status === "pending" || status === "failed",
  );
  const names = new Map(recipients.map(({ id, name }) => [id, name]));
  names.set("sender", "Remetente");

  async function retry() {
    setIsRetrying(true);
    setFeedback("Reenviando cópias pendentes…");
    try {
      const response = await fetch(
        `/api/envelopes/${encodeURIComponent(envelopeId)}/completion-email`,
        {
          method: "POST",
        },
      );
      const payload = await response.json();
      if (!response.ok) {
        setFeedback(
          typeof payload.error === "string"
            ? payload.error
            : "Não foi possível reenviar as cópias.",
        );
        return;
      }
      setReceipts(receiptResponse.parse(payload).receipts);
      setFeedback("Situação de envio atualizada.");
    } catch {
      setFeedback(
        "Não foi possível confirmar o reenvio. Atualize a página para conferir a situação.",
      );
    } finally {
      setIsRetrying(false);
    }
  }

  if (receipts.length === 0) return null;

  return (
    <details
      className="mt-4 rounded-xl border border-(--border) px-4 py-3 text-sm"
      open={initialReceipts.some(({ status }) => status !== "accepted")}
    >
      <summary className="cursor-pointer font-semibold">
        Envio das cópias por e-mail
      </summary>
      <ul className="mt-2 space-y-1">
        {receipts.map(({ recipientKey, status }) => (
          <li key={recipientKey}>
            {names.get(recipientKey) ?? "Destinatário"} · {statusLabels[status]}
          </li>
        ))}
      </ul>
      <div className="mt-2">
        {retryable ? (
          <ShellButton
            disabled={isRetrying}
            onClick={retry}
            variant="secondary"
          >
            Reenviar cópias pendentes
          </ShellButton>
        ) : null}
        <p role="status">{feedback}</p>
      </div>
    </details>
  );
}
