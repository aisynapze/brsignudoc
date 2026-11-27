"use client";

import { useRef, useState, type FormEvent } from "react";
import { MailPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { normalizeInvitees, MAX_INVITEES } from "@/lib/registration-invitations";
import { emailSchema } from "@/lib/schemas/common";

export function RegistrationInvitationsPanel() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const lock = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const emails = normalizeInvitees(text.split(/[\s,;]+/));
    setError("");
    setResult("");
    if (!emails.length || emails.length > MAX_INVITEES || emails.some(email => !emailSchema.safeParse(email).success)) {
      setError("Informe de 1 a 10 e-mails válidos.");
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/invitations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ emails }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(typeof payload?.error === "string" ? payload.error : "Não foi possível confirmar os convites. Confira antes de repetir.");
        if (response.status >= 500) setText("");
        return;
      }
      if (!Number.isInteger(payload?.accepted) || !Number.isInteger(payload?.unconfirmed) || payload.accepted < 0 || payload.unconfirmed < 0 || payload.accepted + payload.unconfirmed !== emails.length) {
        setText("");
        setError("Resultado não confirmado. Confira antes de repetir.");
        return;
      }
      setText("");
      setResult(`${payload.accepted} aceito(s) pelo serviço de envio; ${payload.unconfirmed} sem confirmação. Isso não comprova a entrega. Confira antes de reenviar.`);
    } catch {
      setText("");
      setError("Conexão interrompida. Não foi possível confirmar os convites; confira antes de repetir.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <section className="space-y-3 rounded-2xl border border-(--border) p-4 sm:p-5" aria-labelledby="registration-invitation-title">
      <h3 id="registration-invitation-title" className="flex items-center gap-2 font-semibold text-(--fg)"><MailPlus aria-hidden="true" className="size-5" /> Convidar pessoas</h3>
      <p className="text-sm leading-6 text-(--secondary)">Envie um convite para criar conta. As regras de cadastro salvas continuam valendo. O convite não concede acesso a documentos ou equipes.</p>
      <form className="space-y-3" onSubmit={submit}>
        <label className="block text-sm font-medium" htmlFor="registration-invitees">E-mails dos convidados</label>
        <textarea id="registration-invitees" className="field-input min-h-24 w-full resize-y" value={text} disabled={busy} onChange={event => { setText(event.target.value); setError(""); setResult(""); }} placeholder="nome@empresa.com.br" aria-describedby="registration-invitees-help" maxLength={4000} />
        <p id="registration-invitees-help" className="text-xs text-(--secondary)">Até 10 e-mails, separados por espaço, vírgula ou quebra de linha.</p>
        {error ? <p role="alert" className="notice notice-danger">{error}</p> : null}
        {result ? <p role="status" className="notice notice-success">{result}</p> : null}
        <Button type="submit" disabled={busy || !text.trim()}>{busy ? "Enviando..." : "Enviar convites"}</Button>
      </form>
    </section>
  );
}
