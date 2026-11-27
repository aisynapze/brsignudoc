"use client";

import { useState } from "react";

import { ShellButton } from "@/components/shared/form-shell";

// "Continue with <provider>": hands the visitor to the organization's
// identity provider (lib/auth/sso.ts). Better Auth sends them back to
// /api/auth/callback/sso, and from there to the dashboard, or to the sign-in
// page with ?error= when it did not work.

export type SsoOption = { name: string };

/** What the sign-in page says for an ?error= the provider callback sent. */
export function describeSsoError(code: string): string {
  switch (code) {
    case "signup_closed":
    case "signup_domain_not_allowed":
      return "Esse endereço não tem uma conta e a regra de cadastro não permite criá-la. Fale com um administrador.";
    case "access_denied":
      return "A entrada foi cancelada.";
    case "email_not_found":
      return "Seu provedor de identidade não informou um e-mail. Peça à equipe de TI para incluir o atributo de e-mail.";
    case "unable_to_link_account":
    case "email_not_verified":
      return "Já existe uma conta com esse endereço, mas o e-mail ainda não foi confirmado. Entre com sua senha ou fale com um administrador.";
    case "account_already_linked_to_different_user":
      return "Este acesso já está vinculado a outra conta. Fale com um administrador.";
    default:
      return "Não foi possível concluir o acesso único (SSO). Tente novamente.";
  }
}

export function SsoButton({
  label,
  onError,
  sso,
  variant = "primary",
}: {
  label?: string;
  onError: (message: string) => void;
  sso: SsoOption;
  variant?: "primary" | "secondary";
}) {
  const [isBusy, setIsBusy] = useState(false);

  async function start() {
    if (isBusy) {
      return;
    }

    setIsBusy(true);

    try {
      const origin = window.location.origin;
      const response = await fetch("/api/auth/sign-in/social", {
        body: JSON.stringify({
          callbackURL: `${origin}/dashboard`,
          errorCallbackURL: `${origin}/login`,
          newUserCallbackURL: `${origin}/dashboard`,
          provider: "sso",
        }),
        headers: { "content-type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        url?: string;
      } | null;

      if (!response.ok || !payload?.url) {
        onError(describeSsoError(""));
        setIsBusy(false);
        return;
      }

      window.location.assign(payload.url);
    } catch {
      onError(describeSsoError(""));
      setIsBusy(false);
    }
  }

  return (
    <ShellButton
      className="w-full"
      loading={isBusy}
      onClick={() => void start()}
      type="button"
      variant={variant}
    >
      {label ?? `Continuar com ${sso.name}`}
    </ShellButton>
  );
}
