"use client";

import { useEffect, useRef, useState } from "react";
import {
  FileKey,
  ShieldCheck,
  LockKeyhole,
  AlertCircle,
  LoaderCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  LocalA1Flow,
  type LocalA1FlowState,
} from "@/lib/services/local-a1-flow";
import { createLocalA1Transport } from "@/lib/services/local-a1-transport";
import type {
  LocalA1Endpoints,
  LocalA1CompletionResponse,
} from "@/lib/local-a1-contract";
import type { LocalA1Submission } from "@/lib/local-a1-session-contract";

const stageMessage = {
  idle: "Selecione o arquivo do certificado e informe sua senha.",
  opening: "Abrindo o certificado neste dispositivo…",
  preparing: "Preparando a assinatura do documento…",
  ready: "Certificado aberto. Confirme a assinatura do documento.",
  signing: "Gerando a assinatura neste dispositivo…",
  submitting: "Enviando a assinatura e aguardando confirmação…",
  cancelled:
    "Sessão cancelada. Selecione o certificado para iniciar novamente.",
  error:
    "Não foi possível preparar ou gerar a assinatura. Confira o certificado e a senha e inicie uma nova sessão.",
  uncertain:
    "Não foi possível confirmar o resultado. A assinatura pode ter sido registrada. Reabra o link para verificar antes de tentar novamente.",
  complete: "Assinatura confirmada pelo serviço.",
} satisfies Record<LocalA1FlowState["stage"], string>;

export function LocalA1Panel({
  endpoints,
  envelopeId,
  submission,
  onCompleted,
  onLockChange,
  onReload,
}: {
  endpoints: LocalA1Endpoints;
  envelopeId: string;
  submission: () => LocalA1Submission;
  onCompleted: (result: LocalA1CompletionResponse) => void;
  onLockChange?: (locked: boolean) => void;
  onReload: () => void;
}) {
  const [state, setState] = useState<LocalA1FlowState>({ stage: "idle" });
  const [fileSelected, setFileSelected] = useState(false);
  const [fileError, setFileError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const flowRef = useRef<LocalA1Flow | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const callbacks = useRef({ onCompleted, onLockChange });
  useEffect(() => {
    callbacks.current = { onCompleted, onLockChange };
  }, [onCompleted, onLockChange]);
  const { startUrl, completeUrl, cancelUrl, donePath } = endpoints;
  useEffect(() => {
    const flow = new LocalA1Flow(
      createLocalA1Transport(
        { startUrl, completeUrl, cancelUrl, donePath },
        envelopeId,
      ),
      (next) => {
        setState(next);
        callbacks.current.onLockChange?.(
          ["submitting", "uncertain", "complete"].includes(next.stage),
        );
        if (next.stage === "complete")
          callbacks.current.onCompleted(next.result);
      },
    );
    flowRef.current = flow;
    const onPageHide = () => flow.dispose();
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      flow.dispose();
      flowRef.current = null;
      callbacks.current.onLockChange?.(false);
    };
  }, [startUrl, completeUrl, cancelUrl, donePath, envelopeId]);
  useEffect(() => {
    if (["ready", "error", "uncertain", "cancelled"].includes(state.stage))
      headingRef.current?.focus();
  }, [state.stage]);

  const choosing = ["idle", "cancelled", "error"].includes(state.stage);
  const busy = ["opening", "preparing", "signing", "submitting"].includes(
    state.stage,
  );
  const canCancel = ["opening", "preparing", "ready", "signing"].includes(
    state.stage,
  );
  function clearInputs() {
    if (fileRef.current) fileRef.current.value = "";
    if (passwordRef.current) passwordRef.current.value = "";
    setFileSelected(false);
  }
  function prepare() {
    const file = fileRef.current?.files?.[0];
    const password = passwordRef.current?.value ?? "";
    if (!file || !flowRef.current || !choosing) return;
    clearInputs();
    setFileError("");
    try {
      void flowRef.current.prepare(file, password, submission());
    } catch {
      setFileError(
        "Revise os campos do documento antes de iniciar a assinatura.",
      );
    }
  }
  return (
    <section className="grid gap-4" aria-label="Assinatura local A1">
      <div className="flex items-start gap-3 rounded-2xl border border-(--border) bg-(--surface) p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--accent-soft) text-(--accent)">
          <FileKey aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold text-(--fg)">Certificado digital A1</h3>
          <p className="mt-1 text-sm leading-6 text-(--secondary)">
            Use um arquivo .pfx ou .p12 de até 2 MB. A senha e a chave privada
            permanecem neste dispositivo. Apenas a cadeia pública, os campos do
            documento e a assinatura são enviados.
          </p>
        </div>
      </div>
      <div
        className="grid gap-1"
        role={
          state.stage === "error" || state.stage === "uncertain"
            ? "alert"
            : "status"
        }
        aria-live="polite"
      >
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="flex items-center gap-2 font-semibold text-(--fg) outline-none"
        >
          {busy ? (
            <LoaderCircle
              aria-hidden="true"
              className="size-4 motion-safe:animate-spin"
            />
          ) : state.stage === "ready" || state.stage === "complete" ? (
            <ShieldCheck aria-hidden="true" className="size-4" />
          ) : state.stage === "error" || state.stage === "uncertain" ? (
            <AlertCircle aria-hidden="true" className="size-4" />
          ) : (
            <LockKeyhole aria-hidden="true" className="size-4" />
          )}
          {state.stage === "ready"
            ? "Revise e confirme"
            : state.stage === "uncertain"
              ? "Resultado não confirmado"
              : "Assinatura no dispositivo"}
        </h3>
        <p className="text-sm leading-6 text-(--secondary)">
          {stageMessage[state.stage]}
        </p>
      </div>
      {choosing ? (
        <div className="grid gap-3">
          <label className="grid gap-1.5 text-sm font-medium">
            Arquivo do certificado A1
            <input
              ref={fileRef}
              type="file"
              accept=".pfx,.p12,application/x-pkcs12"
              aria-describedby="a1-file-help"
              className="field-input min-h-11 w-full text-sm"
              onChange={(event) => {
                const file = event.target.files?.[0];
                const valid = Boolean(
                  file &&
                  /\.(pfx|p12)$/i.test(file.name) &&
                  file.size > 0 &&
                  file.size <= 2 * 1024 * 1024,
                );
                setFileSelected(valid);
                setFileError(
                  file && !valid
                    ? "Selecione um arquivo .pfx ou .p12 de até 2 MB."
                    : "",
                );
                if (file && !valid) event.target.value = "";
              }}
            />
          </label>
          <p id="a1-file-help" className="text-xs text-(--secondary)">
            O arquivo não será enviado ao servidor.
          </p>
          <label className="grid gap-1.5 text-sm font-medium">
            Senha do certificado
            <input
              ref={passwordRef}
              type="password"
              autoComplete="off"
              maxLength={1024}
              spellCheck={false}
              className="field-input min-h-11 w-full"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  prepare();
                }
              }}
            />
          </label>
          {fileError ? (
            <p role="alert" className="text-sm text-(--danger)">
              {fileError}
            </p>
          ) : null}
          <Button type="button" disabled={!fileSelected} onClick={prepare}>
            Preparar assinatura
          </Button>
        </div>
      ) : null}
      {state.stage === "ready" ? (
        <div className="grid gap-3">
          <p className="text-sm text-(--secondary)">
            Ao confirmar, você manifesta sua intenção de assinar o documento
            revisado com o certificado selecionado. A sessão expira
            automaticamente.
          </p>
          <Button type="button" onClick={() => void flowRef.current?.confirm()}>
            Confirmar e assinar
          </Button>
        </div>
      ) : null}
      {canCancel ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            clearInputs();
            flowRef.current?.cancel();
          }}
        >
          Cancelar sessão
        </Button>
      ) : null}
      {state.stage === "uncertain" ? (
        <Button type="button" variant="outline" onClick={onReload}>
          Reabrir link e verificar resultado
        </Button>
      ) : null}
    </section>
  );
}
