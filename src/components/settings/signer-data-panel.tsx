"use client";

import { settingsErrorMessage } from "@/lib/settings-error-message";

import { useState } from "react";

import { FieldShell, ShellButton } from "@/components/shared/form-shell";

// Answers a signer who asks what is stored about them, or for it to be
// erased. Administrators only.

type ErasureResult = {
  deletedEnvelopes: number;
  deletedWebhookDeliveries?: number;
  pendingFileDeletions?: number;
  removedFromDrafts: number;
  keptPart11?: { id: string; title: string }[];
  skippedInProgress: { id: string; title: string }[];
};

export function SignerDataPanel() {
  const [email, setEmail] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [legalReview, setLegalReview] = useState(false);
  const [isErasing, setIsErasing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    tone: "error" | "success";
  } | null>(null);
  const trimmed = email.trim();
  async function downloadData() {
    setIsExporting(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/signer-data", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: trimmed, identityConfirmed }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setMessage({
          tone: "error",
          text: settingsErrorMessage(payload?.error),
        });
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = "signer-data.json";
        link.click();
      } finally {
        URL.revokeObjectURL(url);
      }
      setIdentityConfirmed(false);
      setMessage({
        tone: "success",
        text: "Exportação preparada. Entregue somente ao solicitante autorizado.",
      });
    } catch {
      setMessage({
        tone: "error",
        text: "Não foi possível exportar os dados. Confira a solicitação e tente novamente.",
      });
    } finally {
      setIsExporting(false);
    }
  }

  async function erase() {
    setIsErasing(true);
    setMessage(null);

    try {
      const response = await fetch("/api/admin/signer-data", {
        body: JSON.stringify({
          confirmation,
          email: trimmed,
          legalReviewConfirmed: legalReview,
        }),
        headers: { "content-type": "application/json" },
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as
        (ErasureResult & { error?: string }) | null;

      if (!response.ok || !payload) {
        setMessage({
          text: settingsErrorMessage(payload?.error),
          tone: "error",
        });
        return;
      }

      const webhookDeliveries = payload.deletedWebhookDeliveries
        ? ` Entregas de webhook excluídas: ${String(payload.deletedWebhookDeliveries)}.`
        : "";
      const skipped = payload.skippedInProgress.length
        ? ` Envelopes em assinatura preservados: ${String(payload.skippedInProgress.length)}. Cancele-os antes de solicitar a exclusão novamente.`
        : "";
      const kept = payload.keptPart11?.length
        ? ` Registros Part 11 preservados: ${String(payload.keptPart11.length)}. A exclusão é manual, apenas quando as regras aplicáveis permitirem.`
        : "";

      setMessage({
        text: `Envelopes concluídos excluídos: ${String(payload.deletedEnvelopes)}. Rascunhos dos quais o signatário foi removido: ${String(payload.removedFromDrafts)}.${webhookDeliveries}${skipped}${kept}${payload.pendingFileDeletions ? ` Arquivos aguardando limpeza: ${payload.pendingFileDeletions}.` : ""}`,
        tone: "success",
      });
      setConfirmation("");
      setLegalReview(false);
    } catch {
      setMessage({
        text: "Não foi possível concluir a solicitação.",
        tone: "error",
      });
    } finally {
      setIsErasing(false);
    }
  }

  return (
    <div className="space-y-5 border-t border-(--border) pt-8">
      <div className="space-y-2">
        <h3 className="text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
          Solicitações de dados de signatários
        </h3>
        <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
          Quando um signatário solicitar seus dados, baixe-os aqui. Uma
          solicitação de exclusão pode remover envelopes concluídos que ele
          assinou, arquivos, trilhas de auditoria e entregas de webhook
          armazenadas. Exclua apenas quando não houver obrigação legal de
          conservação ou disputa em andamento que exija esses registros.
        </p>
      </div>
      <div className="grid max-w-xl gap-4">
        <FieldShell
          label="E-mail do signatário"
          name="signer-data-email"
          onChange={(event) => {
            setEmail(event.target.value);
            setLegalReview(false);
            setIdentityConfirmed(false);
            setConfirmation("");
          }}
          placeholder="jane@company.com"
          readOnly={false}
          type="email"
          value={email}
        />
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={identityConfirmed}
            onChange={(event) => setIdentityConfirmed(event.target.checked)}
          />
          Confirmo que verifiquei a identidade e a autorização do solicitante
          para receber estes dados.
        </label>
        <ShellButton
          className="w-fit"
          variant="secondary"
          disabled={!trimmed || !identityConfirmed || isErasing}
          loading={isExporting}
          onClick={() => void downloadData()}
        >
          Baixar dados (JSON)
        </ShellButton>
        <FieldShell
          helper="Repita o e-mail para confirmar a exclusão. Esta ação não pode ser desfeita."
          label="Confirmar exclusão"
          name="signer-data-confirm"
          onChange={(event) => setConfirmation(event.target.value)}
          readOnly={false}
          value={confirmation}
        />
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={legalReview}
            onChange={(event) => setLegalReview(event.target.checked)}
          />
          Confirmo que verifiquei a identidade do solicitante, as obrigações de
          guarda e os direitos dos demais participantes. A exclusão remove
          envelopes inteiros e não pode ser desfeita.
        </label>
        <ShellButton
          className="w-fit border-[rgba(180,35,24,0.35)] text-(--danger) hover:border-(--danger) hover:bg-(--danger-soft) hover:text-(--danger)"
          disabled={
            isExporting ||
            !legalReview ||
            trimmed.length === 0 ||
            confirmation.trim().toLowerCase() !== trimmed.toLowerCase()
          }
          loading={isErasing}
          onClick={erase}
          variant="secondary"
        >
          Excluir registros deste signatário
        </ShellButton>
        {message ? (
          <p
            className={`notice ${
              message.tone === "error" ? "notice-danger" : "notice-success"
            }`}
            role={message.tone === "error" ? "alert" : "status"}
          >
            {message.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}
