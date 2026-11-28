"use client";

import { useState } from "react";

import { ShellButton } from "@/components/shared/form-shell";
import { SettingsActionDialog } from "./settings-action-dialog";

// Ends every session this account has, on every device, this one included.
export function SessionsPanel() {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  async function signOutEverywhere() {
    setIsBusy(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/revoke-sessions", {
        body: "{}",
        headers: { "content-type": "application/json" },
        method: "POST",
      });

      if (!response.ok) {
        setError("Algo deu errado. Tente novamente.");
        return false;
      }

      window.location.assign("/login");
      return true;
    } catch {
      setError("Algo deu errado. Tente novamente.");
      return false;
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="panel p-6 sm:p-8">
      <div className="space-y-5">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          Dispositivos conectados
        </h2>
        <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
          Se entrou em um computador que não é seu ou perdeu um dispositivo,
          encerre todas as sessões. Todos os navegadores conectados à sua conta,
          inclusive este, precisarão entrar novamente.
        </p>
        {error ? (
          <p className="notice notice-danger" role="alert">
            {error}
          </p>
        ) : null}
        <ShellButton
          className="w-fit"
          loading={isBusy}
          onClick={() => setConfirming(true)}
          variant="secondary"
        >
          {isBusy ? "Saindo..." : "Sair de todos os dispositivos"}
        </ShellButton>
        {confirming ? (
          <SettingsActionDialog
            title="Encerrar todas as sessões?"
            description="Você será desconectado neste navegador e nos demais dispositivos. Entre novamente para continuar."
            danger
            confirmLabel="Encerrar sessões"
            pendingLabel="Encerrando…"
            onClose={() => setConfirming(false)}
            onConfirm={signOutEverywhere}
          />
        ) : null}
      </div>
    </div>
  );
}
