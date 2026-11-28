"use client";

import { useRef, useState, type FormEvent } from "react";
import { MailPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  normalizeInvitees,
  MAX_INVITEES,
  readInvitationBatchResult,
  type InvitationReceipt,
} from "@/lib/registration-invitations";
import { emailSchema } from "@/lib/schemas/common";
import { useHydrated } from "@/lib/use-hydrated";

export function RegistrationInvitationsPanel() {
  const hydrated = useHydrated();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [pending, setPending] = useState<string[] | null>(null);
  const [outcomes, setOutcomes] = useState<
    { email: string; state: InvitationReceipt["state"] }[]
  >([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const lock = useRef(false);
  const emails = normalizeInvitees(text.split(/[\s,;]+/));
  const invalid = emails.filter(
    (email) => !emailSchema.safeParse(email).success,
  );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated || lock.current) return;
    setError("");
    if (!emails.length || emails.length > MAX_INVITEES || invalid.length) {
      setError("Informe de 1 a 10 e-mails válidos.");
      return;
    }
    if (emails.some((email) => blocked.includes(email))) {
      setError(
        "Há convites sem confirmação nesta sessão. Confira antes de reenviar.",
      );
      return;
    }
    setPending(emails);
  }
  async function send() {
    if (!hydrated || lock.current || !pending) return;
    const targets = [...pending];
    lock.current = true;
    setBusy(true);
    setPending(null);
    setError("");
    setResult("");
    setOutcomes([]);
    function uncertain() {
      setBlocked((current) => [...new Set([...current, ...targets])]);
      setOutcomes(targets.map((email) => ({ email, state: "unconfirmed" })));
      setText("");
      setError("Resultado não confirmado. Confira antes de repetir.");
    }
    try {
      const response = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emails: targets }),
        redirect: "error",
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status >= 500) {
          uncertain();
          return;
        }
        setError(
          response.status === 400
            ? "Confira os endereços e as regras de cadastro salvas. Nenhum convite foi enviado."
            : response.status === 429
              ? "Muitas solicitações. Aguarde antes de tentar novamente."
              : "Não foi possível enviar os convites. Confira as permissões e a configuração da instalação.",
        );
        return;
      }
      const receipt = readInvitationBatchResult(payload, targets.length);
      if (!receipt) {
        uncertain();
        return;
      }
      const rows = receipt.results.map((item) => ({
        email: targets[item.index]!,
        state: item.state,
      }));
      setOutcomes(rows);
      setText("");
      setBlocked((current) => [
        ...new Set([
          ...current,
          ...rows
            .filter((row) => row.state === "unconfirmed")
            .map((row) => row.email),
        ]),
      ]);
      setResult(
        `${receipt.accepted} aceito(s) pelo serviço de envio; ${receipt.unconfirmed} sem confirmação. Isso não comprova a entrega.`,
      );
    } catch {
      uncertain();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section
      className="space-y-3 rounded-2xl border border-(--border) p-4 sm:p-5"
      aria-labelledby="registration-invitation-title"
    >
      <h3
        id="registration-invitation-title"
        className="flex items-center gap-2 font-semibold text-(--fg)"
      >
        <MailPlus aria-hidden="true" className="size-5" />
        Convidar pessoas
      </h3>
      <p className="text-sm leading-6 text-(--secondary)">
        Envie um convite para criar conta. As regras de cadastro salvas
        continuam valendo. O convite não concede acesso a documentos ou equipes.
      </p>
      <form className="space-y-3" onSubmit={submit}>
        <label
          className="block text-sm font-medium"
          htmlFor="registration-invitees"
        >
          E-mails dos convidados
        </label>
        <textarea
          id="registration-invitees"
          className="field-input min-h-24 w-full resize-y"
          value={text}
          disabled={!hydrated || busy || pending !== null}
          onChange={(event) => {
            setText(event.target.value);
            setError("");
          }}
          placeholder="nome@empresa.com.br"
          aria-describedby="registration-invitees-help"
          maxLength={4000}
        />
        <p
          id="registration-invitees-help"
          className="text-xs text-(--secondary)"
        >
          Até 10 e-mails, separados por espaço, vírgula ou quebra de linha.
          Duplicatas são removidas.
        </p>
        <p role="status" className="text-xs text-(--secondary)">
          {emails.length} destinatário(s) único(s)
          {invalid.length ? ` · ${invalid.length} inválido(s)` : ""}
        </p>
        {error ? (
          <p role="alert" className="notice notice-danger">
            {error}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={!hydrated || busy || !text.trim() || pending !== null}
        >
          {busy ? "Enviando..." : "Revisar convites"}
        </Button>
      </form>
      {result ? (
        <p role="status" className="notice notice-success">
          {result}
        </p>
      ) : null}
      {outcomes.length ? (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">Resultado dos convites</h4>
          <ul className="divide-y divide-(--border)">
            {outcomes.map((row) => (
              <li
                className="flex flex-wrap justify-between gap-2 py-2 text-sm"
                key={row.email}
              >
                <span className="break-all">{row.email}</span>
                <span>
                  {row.state === "accepted"
                    ? "Aceito pelo serviço"
                    : "Sem confirmação"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {blocked.length ? (
        <p className="text-xs text-(--secondary)">
          Endereços sem confirmação ficam bloqueados nesta página. Verifique o
          envio antes de recarregar e repetir.
        </p>
      ) : null}
      <Dialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setPending(null);
        }}
      >
        <DialogContent>
          <DialogTitle>Confirmar convites de cadastro</DialogTitle>
          <DialogDescription>
            Confira os endereços. O convite não concede acesso à organização ou
            aos documentos.
          </DialogDescription>
          <ul className="max-h-48 overflow-y-auto text-sm">
            {pending?.map((email) => (
              <li key={email} className="break-all py-1">
                {email}
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button
              variant="outline"
              type="button"
              onClick={() => setPending(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={busy || !pending?.length}
              onClick={() => void send()}
            >
              Enviar convites
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
