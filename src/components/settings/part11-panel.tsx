"use client";

import { settingsErrorMessage } from "@/lib/settings-error-message";

import { useState } from "react";

// Part 11 mode. Administrators only. The install's audit trail is in the
// security panel.

const GENERIC_ERROR_MESSAGE = "Algo deu errado. Tente novamente.";

export function Part11Panel({ initialEnabled }: { initialEnabled: boolean }) {
  const enabled = initialEnabled;
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function changeMode(next: boolean) {
    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/part11", {
        body: JSON.stringify({ enabled: next }),
        headers: { "content-type": "application/json" },
        method: "PUT",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        part11Mode?: boolean;
      } | null;

      if (!response.ok || typeof payload?.part11Mode !== "boolean") {
        setError(settingsErrorMessage(payload?.error));
        return;
      }

      // The People list and the retention field depend on the mode.
      window.location.reload();
    } catch {
      setError(GENERIC_ERROR_MESSAGE);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-5 border-t border-(--border) pt-8" id="part11">
      <div className="space-y-2">
        <h3 className="text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
          Modo FDA 21 CFR Part 11
        </h3>
        <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
          Para registros regulamentados. Quando ativo, os envelopes são enviados
          somente a pessoas com conta e identidade confirmada por administrador
          em Pessoas. Cada signatário informa e-mail e senha ao abrir o
          documento e novamente ao assinar, e confirma o significado da
          assinatura, impresso ao lado dela com nome e horário. Cinco senhas
          incorretas bloqueiam a assinatura e notificam administradores por
          e-mail. Envelopes concluídos não são excluídos por retenção ou
          solicitação de dados; o cancelamento exige motivo.
        </p>
        <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
          Ativar o modo não torna a instalação automaticamente conforme. A
          organização ainda deve validar o sistema, elaborar e seguir
          procedimentos, capacitar as pessoas e certificar suas assinaturas
          eletrônicas à FDA.
        </p>
      </div>

      {error ? (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <span className={`pill ${enabled ? "pill-success" : "pill-neutral"}`}>
          {enabled ? "Ativo" : "Inativo"}
        </span>
        <button
          className={enabled ? "btn-quiet btn-quiet-danger" : "btn-quiet"}
          disabled={isSaving}
          onClick={() => void changeMode(!enabled)}
          type="button"
        >
          {isSaving
            ? "Salvando..."
            : enabled
              ? "Desativar modo Part 11"
              : "Ativar modo Part 11"}
        </button>
      </div>
    </div>
  );
}
