"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useHydrated } from "@/lib/use-hydrated";

import { ShellButton } from "@/components/shared/form-shell";
import { PageHeader } from "@/components/shared/page-header";
import { StatusPanel } from "@/components/shared/status-panel";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type BulkSendBatchKey,
  type BulkSendResult,
  type BulkSendRowResult,
  bulkSendBatchKeyForCheck,
  bulkSendPreviewKey,
  copyRecipientPairError,
  serializeBulkSendResultsCsv,
} from "@/lib/bulk-send-csv";
import {
  bulkBodyFits,
  bulkMessage,
  MAX_BULK_SEND_BODY_BYTES,
  readBulkSendResult,
} from "@/lib/bulk-send-presentation";
import { ContactInput } from "@/components/contacts/contact-input";
import {
  PERMITTED_USE_PATH,
  PERMITTED_USE_VERSION,
} from "@/lib/permitted-uses";
import { formatBrCount, formatBrReminderInterval } from "@/lib/locale";
import { SIGNATURE_MEANING_DETAILS } from "@/lib/signature-meanings";
import type { UseTemplateData } from "@/lib/templates";
import {
  DEFAULT_ENVELOPE_DEADLINE_DAYS,
  DEFAULT_ENVELOPE_REMINDER_DAYS,
  ENVELOPE_DEADLINE_DAY_OPTIONS,
  ENVELOPE_REMINDER_DAY_OPTIONS,
  signatureMeanings,
  type SignatureMeaning,
} from "@/lib/types/domain";

type BulkSendRequest = {
  copyRecipients: { email: string; name: string }[] | undefined;
  csv: string;
  expiresInDays: number;
  reminderIntervalDays: number | null;
  requireEmailCode: boolean;
  signatureMeaning: SignatureMeaning | null;
};

type BulkSendShellProps = {
  legalPolicy?: { version: string; text: string };
  errorMessage?: string;
  exampleCsv: string;
  maxRows: number;
  part11Mode?: boolean;
  template?: UseTemplateData;
};

const genericError = "Algo deu errado. Tente novamente.";

function statusPill(status: BulkSendRowResult["status"]) {
  if (status === "sent" || status === "ok") {
    return "pill pill-success";
  }

  if (status === "failed") {
    return "pill pill-danger";
  }

  return "pill pill-warning";
}

function statusLabel(status: BulkSendRowResult["status"]) {
  if (status === "ok") {
    return "Pronto";
  }

  if (status === "sent") {
    return "Enviado";
  }

  if (status === "failed") {
    return "Falhou";
  }

  return "Ignorado";
}

function downloadResults(
  result: BulkSendResult,
  roleNames: readonly string[],
  templateName: string,
) {
  const csv = serializeBulkSendResultsCsv(result.rows, roleNames);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `${templateName.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "") || "bulk-send"}-results.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function newBulkSendBatchKey(): string {
  return crypto.randomUUID();
}

function csvColumnHelp(roleNames: readonly string[]): string {
  if (roleNames.length === 1) {
    return "Para este modelo, use o cabeçalho name,email. A coluna title é opcional. Cada linha gera um envelope.";
  }

  return `Para este modelo, use as colunas de cada função: ${roleNames
    .map((name) => `${name} name, ${name} email`)
    .join("; ")}. A coluna title é opcional.`;
}

export function BulkSendShell({
  errorMessage,
  exampleCsv,
  maxRows,
  legalPolicy,
  part11Mode = false,
  template,
}: BulkSendShellProps) {
  const hydrated = useHydrated();
  const [csv, setCsv] = useState("");
  const [deadlineDays, setDeadlineDays] = useState(
    DEFAULT_ENVELOPE_DEADLINE_DAYS,
  );
  const [reminderDays, setReminderDays] = useState<number | null>(
    DEFAULT_ENVELOPE_REMINDER_DAYS,
  );
  const [copyName, setCopyName] = useState("");
  const [copyEmail, setCopyEmail] = useState("");
  const batchKeyRef = useRef<BulkSendBatchKey>({
    key: newBulkSendBatchKey(),
    requestKey: null,
  });
  const [requireEmailCode, setRequireEmailCode] = useState(false);
  const [signatureMeaning, setSignatureMeaning] = useState<
    SignatureMeaning | ""
  >("");
  // The preview is only valid for the exact inputs that were checked, so it
  // is stored with the request it came from and sending reuses that request.
  const [checked, setChecked] = useState<{
    key: string;
    preview: BulkSendResult;
    request: BulkSendRequest;
  } | null>(null);
  const [results, setResults] = useState<BulkSendResult | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [reading, setReading] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const operation = useRef(false);
  const confirmedBody = useRef<string | null>(null);
  const fileVersion = useRef(0);
  const frozen = !hydrated || isChecking || isSending || reading || unconfirmed;
  const [isConfirming, setIsConfirming] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!unconfirmed && !isSending) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unconfirmed, isSending]);

  if (!template) {
    return (
      <div className="space-y-5">
        <PageHeader title="Envio em lote" />
        <StatusPanel
          action={{ href: "/templates", label: "Voltar aos modelos" }}
          description={
            errorMessage
              ? bulkMessage(errorMessage)
              : "Não foi possível carregar o modelo. Tente novamente."
          }
          title="Este modelo não pode ser utilizado"
          tone="error"
        />
      </div>
    );
  }

  const current = template;
  const roleNames = current.roles.map((role) => role.name);
  const rawCopyError = copyRecipientPairError(copyName, copyEmail);
  const copyError =
    rawCopyError === null
      ? null
      : copyName.trim()
        ? "Informe o e-mail do destinatário de cópia ou apague o nome."
        : "Informe o nome do destinatário de cópia ou apague o e-mail.";
  const copyRecipients =
    copyError === null &&
    copyName.trim().length > 0 &&
    copyEmail.trim().length > 0
      ? [{ email: copyEmail, name: copyName }]
      : [];
  const requestBody: BulkSendRequest = {
    copyRecipients: copyRecipients.length > 0 ? copyRecipients : undefined,
    csv,
    expiresInDays: deadlineDays,
    reminderIntervalDays: reminderDays,
    requireEmailCode,
    signatureMeaning: signatureMeaning || null,
  };
  const requestKey = bulkSendPreviewKey({
    copyEmail,
    copyName,
    csv,
    expiresInDays: deadlineDays,
    reminderIntervalDays: reminderDays,
    requireEmailCode,
    signatureMeaning: signatureMeaning || null,
  });
  // A check that finishes after the inputs changed describes a different
  // batch, so it is ignored until the list is checked again.
  const preview =
    checked && checked.key === requestKey ? checked.preview : null;

  async function postBulkSend(
    request: BulkSendRequest,
    confirm: boolean,
    permittedUseConfirmed = false,
  ) {
    const body = {
      ...request,
      batchKey: confirm ? batchKeyRef.current.key : undefined,
      confirm,
      permittedUseConfirmed,
      ...(confirm
        ? { permittedUseVersion: legalPolicy?.version ?? PERMITTED_USE_VERSION }
        : {}),
    };
    if (!bulkBodyFits(body))
      throw new Error("O conteúdo excede o limite de 1 MiB da solicitação.");
    // Freeze the exact wire request on first confirmation, including the
    // permitted-use version. Never mutate its meaning on recovery.
    const serialized = confirm
      ? (confirmedBody.current ??= JSON.stringify(body))
      : JSON.stringify(body);
    const response = await fetch(`/api/templates/${current.id}/bulk-send`, {
      body: serialized,
      headers: { "content-type": "application/json" },
      method: "POST",
    });
    const payload = (await response.json().catch(() => null)) as
      (BulkSendResult & { error?: string }) | { error?: string } | null;

    if (!response.ok) {
      throw new Error(bulkMessage(payload?.error));
    }

    const result = readBulkSendResult(
      payload,
      current.id,
      confirm,
      confirm ? checked?.preview.rows.map((row) => row.rowNumber) : undefined,
    );
    if (!result) throw new Error(genericError);
    return result;
  }

  async function handleCheck() {
    if (operation.current || frozen || csv.trim().length === 0) {
      return;
    }

    if (copyError) {
      setActionError(copyError);
      return;
    }

    operation.current = true;
    setActionError(null);
    setResults(null);
    setIsChecking(true);

    const request = requestBody;
    const key = requestKey;

    try {
      if (
        !bulkBodyFits({
          ...request,
          batchKey: batchKeyRef.current.key,
          confirm: true,
          permittedUseConfirmed: true,
          permittedUseVersion: legalPolicy?.version ?? PERMITTED_USE_VERSION,
        })
      )
        throw new Error("O conteúdo excede o limite de 1 MiB da solicitação.");
      const checkedPreview = await postBulkSend(request, false);

      batchKeyRef.current = bulkSendBatchKeyForCheck(
        batchKeyRef.current,
        key,
        newBulkSendBatchKey,
      );
      setChecked({
        key,
        preview: checkedPreview,
        request,
      });
    } catch (error) {
      setChecked(null);
      setActionError(error instanceof Error ? error.message : genericError);
    } finally {
      operation.current = false;
      setIsChecking(false);
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || frozen || operation.current) return;
    if (file.size > MAX_BULK_SEND_BODY_BYTES) {
      setActionError("O CSV excede 1 MiB. Divida a lista em lotes menores.");
      return;
    }
    const version = ++fileVersion.current;
    operation.current = true;
    setReading(true);
    setActionError(null);
    try {
      const text = await file.text();
      if (!bulkBodyFits({ csv: text })) {
        setActionError("O CSV excede o limite da solicitação.");
        return;
      }
      if (version === fileVersion.current) {
        setCsv(text);
        setChecked(null);
        setResults(null);
      }
    } catch {
      setActionError(
        "Não foi possível ler o CSV. Selecione o arquivo novamente.",
      );
    } finally {
      operation.current = false;
      setReading(false);
    }
  }

  async function handleConfirmSend() {
    if (
      !hydrated ||
      operation.current ||
      !checked ||
      !preview ||
      preview.summary.ok === 0
    ) {
      return;
    }

    operation.current = true;
    setActionError(null);
    setIsSending(true);

    try {
      const sent = await postBulkSend(checked.request, true, true);

      setResults(sent);
      confirmedBody.current = null;
      setUnconfirmed(false);
      setChecked(null);
      setIsConfirming(false);
      batchKeyRef.current = {
        key: newBulkSendBatchKey(),
        requestKey: null,
      };
    } catch (error) {
      setUnconfirmed(true);
      setActionError(
        (error instanceof Error ? error.message : genericError) +
          " O resultado não foi confirmado. Consulte novamente este mesmo lote; não inicie outro envio.",
      );
    } finally {
      operation.current = false;
      setIsSending(false);
    }
  }

  const readyCount = preview?.summary.ok ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        description={`${template.name} · ${template.pageCountLabel} · ${template.fieldCountLabel}`}
        title="Envio em lote"
      />

      {results ? (
        <section className="panel space-y-5 p-5 sm:p-8" data-animate="enter">
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-(--fg)">Resultados</h2>
            <p className="text-sm leading-6 text-(--secondary)">
              {results.summary.sent} enviados
              {results.summary.skipped > 0
                ? ` · ${String(results.summary.skipped)} ignorados`
                : ""}
              {results.summary.failed > 0
                ? ` · ${String(results.summary.failed)} com falha`
                : ""}
              . Cada envelope enviado é independente.
            </p>
          </div>
          <RowTable result={results} roleNames={roleNames} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <ShellButton href="/dashboard" variant="secondary">
              Ir para documentos
            </ShellButton>
            <ShellButton
              onClick={() => downloadResults(results, roleNames, current.name)}
              variant="secondary"
            >
              Baixar resultados em CSV
            </ShellButton>
            <ShellButton
              onClick={() => {
                batchKeyRef.current = {
                  key: newBulkSendBatchKey(),
                  requestKey: null,
                };
                confirmedBody.current = null;
                setResults(null);
                setChecked(null);
                setActionError(null);
              }}
            >
              Enviar outro lote
            </ShellButton>
          </div>
        </section>
      ) : (
        <form
          className="panel space-y-6 p-5 sm:p-8"
          data-animate="enter"
          data-animate-delay="1"
          onSubmit={(event) => {
            event.preventDefault();
            void handleCheck();
          }}
        >
          <fieldset disabled={frozen} className="grid min-w-0 gap-6">
            <div className="space-y-2">
              <h2 className="text-lg font-extrabold text-(--fg)">
                Quem deve assinar?
              </h2>
              <p className="text-sm leading-6 text-(--secondary)">
                Envie um CSV ou cole o conteúdo abaixo.{" "}
                {csvColumnHelp(roleNames)}
                Cada lote permite até {String(maxRows)} envelopes. Nada será
                criado antes da confirmação.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="btn-quiet cursor-pointer focus-within:ring-2 focus-within:ring-ring">
                Enviar CSV
                <input
                  accept=".csv,text/csv,text/plain"
                  aria-label="Enviar CSV"
                  className="sr-only"
                  onChange={(event) => {
                    void handleFile(event);
                  }}
                  type="file"
                />
              </label>
              <button
                className="btn-quiet"
                onClick={() => {
                  setCsv(exampleCsv);
                  setChecked(null);
                  setResults(null);
                  setActionError(null);
                }}
                type="button"
              >
                Usar exemplo
              </button>
            </div>

            <label className="grid gap-1.5">
              <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                CSV
              </span>
              <textarea
                aria-label="Pessoas que devem assinar"
                className="field-input min-h-40 font-mono text-[0.8125rem] leading-6"
                onChange={(event) => {
                  setCsv(event.target.value);
                  setChecked(null);
                  setActionError(null);
                }}
                spellCheck={false}
                value={csv}
              />
            </label>

            <div className="well space-y-4 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5">
                  <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                    Prazo para assinatura
                  </span>
                  <select
                    className="field-input"
                    onChange={(event) =>
                      setDeadlineDays(Number(event.target.value))
                    }
                    value={deadlineDays}
                  >
                    {ENVELOPE_DEADLINE_DAY_OPTIONS.map((days) => (
                      <option key={days} value={days}>
                        {formatBrCount(days, "dia", "dias")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5">
                  <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                    Lembretes automáticos
                  </span>
                  <select
                    className="field-input"
                    onChange={(event) =>
                      setReminderDays(
                        event.target.value === "off"
                          ? null
                          : Number(event.target.value),
                      )
                    }
                    value={reminderDays ?? "off"}
                  >
                    <option value="off">
                      {formatBrReminderInterval(null)}
                    </option>
                    {ENVELOPE_REMINDER_DAY_OPTIONS.map((days) => (
                      <option key={days} value={days}>
                        {formatBrReminderInterval(days)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="text-sm leading-6 text-(--secondary)">
                Todos os envelopes do lote recebem o mesmo prazo, lembretes,
                destinatário de cópia e verificação adicional. O consentimento e
                a trilha de auditoria seguem o fluxo de envio individual.
              </p>
              <ContactInput
                disabled={frozen}
                label="Buscar contato para cópia"
                onSelect={(contact) => {
                  setCopyName(contact.name);
                  setCopyEmail(contact.email);
                }}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5">
                  <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                    Nome do destinatário de cópia
                  </span>
                  <input
                    className="field-input"
                    maxLength={120}
                    onChange={(event) => setCopyName(event.target.value)}
                    placeholder="Opcional"
                    type="text"
                    value={copyName}
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                    E-mail do destinatário de cópia
                  </span>
                  <input
                    className="field-input"
                    maxLength={320}
                    onChange={(event) => setCopyEmail(event.target.value)}
                    placeholder="Opcional"
                    type="email"
                    value={copyEmail}
                  />
                </label>
              </div>
              {copyError ? (
                <p className="notice notice-danger" role="alert">
                  {copyError}
                </p>
              ) : null}
              <label className="flex items-start gap-3 text-sm leading-6 text-(--secondary)">
                <Checkbox
                  checked={requireEmailCode}
                  className="mt-1"
                  onCheckedChange={(checked) =>
                    setRequireEmailCode(checked === true)
                  }
                />
                Enviar código de uso único por e-mail quando cada signatário
                abrir o link
              </label>
              {part11Mode ? (
                <label className="grid max-w-md gap-1.5">
                  <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                    Significado de cada assinatura
                  </span>
                  <select
                    className="field-input"
                    onChange={(event) =>
                      setSignatureMeaning(
                        event.target.value as SignatureMeaning | "",
                      )
                    }
                    value={signatureMeaning}
                  >
                    <option value="">Selecione uma opção</option>
                    {signatureMeanings.map((meaning) => (
                      <option key={meaning} value={meaning}>
                        {SIGNATURE_MEANING_DETAILS[meaning].label}
                      </option>
                    ))}
                  </select>
                  <span className="text-sm leading-6 text-(--secondary)">
                    No modo Part 11, só podem assinar pessoas com conta
                    verificada e identidade confirmada por um administrador. As
                    linhas que não atendem a essa condição são ignoradas, com o
                    motivo.
                  </span>
                </label>
              ) : null}
            </div>
          </fieldset>
          {unconfirmed ? (
            <p role="status" className="notice notice-warning">
              A lista original está bloqueada para evitar um novo lote por
              engano. Confirme novamente para consultar o mesmo envio, ou
              confira seus documentos.
            </p>
          ) : null}
          {reading ? (
            <p role="status" className="text-sm text-(--secondary)">
              Lendo CSV...
            </p>
          ) : null}
          {actionError ? (
            <div className="notice notice-danger" role="alert">
              <p>{actionError}</p>
            </div>
          ) : null}

          {preview ? (
            <div className="space-y-3">
              <p className="text-sm leading-6 text-(--secondary)">
                {formatBrCount(
                  readyCount,
                  "envelope disponível",
                  "envelopes disponíveis",
                )}{" "}
                para envio
                {preview.summary.skipped > 0
                  ? ` · ${String(preview.summary.skipped)} ignorados`
                  : ""}
                . Confira a tabela antes de confirmar.
              </p>
              <RowTable result={preview} roleNames={roleNames} />
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <ShellButton
              href={unconfirmed ? "/dashboard" : "/templates"}
              variant="secondary"
            >
              {unconfirmed ? "Conferir documentos" : "Cancelar"}
            </ShellButton>
            <ShellButton
              disabled={frozen || csv.trim().length === 0 || Boolean(copyError)}
              loading={isChecking}
              type="submit"
              variant="secondary"
            >
              {isChecking ? "Conferindo..." : "Conferir lista"}
            </ShellButton>
            <ShellButton
              disabled={
                !preview ||
                readyCount === 0 ||
                isChecking ||
                isSending ||
                reading ||
                Boolean(copyError)
              }
              onClick={() => {
                setActionError(null);
                setIsConfirming(true);
              }}
            >
              {unconfirmed
                ? "Consultar mesmo lote"
                : readyCount > 0
                  ? `Enviar ${formatBrCount(readyCount, "envelope", "envelopes")}`
                  : "Enviar envelopes"}
            </ShellButton>
          </div>
        </form>
      )}

      {isConfirming && preview ? (
        <SendManyDialog
          legalPolicy={legalPolicy}
          errorMessage={actionError}
          isSending={isSending}
          onCancel={() => {
            if (!isSending) {
              setIsConfirming(false);
            }
          }}
          onConfirm={() => {
            void handleConfirmSend();
          }}
          readyCount={readyCount}
          skippedCount={preview.summary.skipped}
          templateName={current.name}
        />
      ) : null}
    </div>
  );
}

function RowTable({
  result,
  roleNames,
}: {
  result: BulkSendResult;
  roleNames: readonly string[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] border-separate border-spacing-y-2 text-left text-sm">
        <caption className="sr-only">
          {result.summary.sent > 0
            ? "Resultados do envio em lote"
            : "Prévia do envio em lote"}
        </caption>
        <thead>
          <tr className="text-[0.8125rem] text-(--secondary)">
            <th className="px-3 py-1 font-semibold">Linha</th>
            <th className="px-3 py-1 font-semibold">Situação</th>
            {roleNames.map((name) => (
              <th scope="col" className="px-3 py-1 font-semibold" key={name}>
                {name}
              </th>
            ))}
            <th className="px-3 py-1 font-semibold">Título</th>
            <th className="px-3 py-1 font-semibold">Observações</th>
          </tr>
        </thead>
        <tbody>
          {result.rows.map((row) => (
            <tr className="well" key={row.rowNumber}>
              <td className="rounded-l-xl px-3 py-3 font-semibold">
                {row.rowNumber}
              </td>
              <td className="px-3 py-3">
                <span className={statusPill(row.status)}>
                  {statusLabel(row.status)}
                </span>
              </td>
              {row.signers.map((signer) => (
                <td className="px-3 py-3" key={signer.roleName}>
                  <span className="block font-semibold text-(--fg)">
                    {signer.name || "—"}
                  </span>
                  <span className="block text-(--secondary)">
                    {signer.email || "—"}
                  </span>
                </td>
              ))}
              <td className="px-3 py-3">{row.title}</td>
              <td className="rounded-r-xl px-3 py-3">
                {row.envelopePath ? (
                  <Link
                    className="font-semibold text-(--accent-ink) underline-offset-4 hover:underline"
                    href={row.envelopePath}
                  >
                    Abrir envelope
                  </Link>
                ) : null}
                {row.reason ? (
                  <p className="text-(--secondary)">
                    {bulkMessage(row.reason)}
                  </p>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SendManyDialog({
  legalPolicy,
  errorMessage,
  isSending,
  onCancel,
  onConfirm,
  readyCount,
  skippedCount,
  templateName,
}: {
  legalPolicy?: BulkSendShellProps["legalPolicy"];
  errorMessage: string | null;
  isSending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  readyCount: number;
  skippedCount: number;
  templateName: string;
}) {
  const [isPermittedUseConfirmed, setIsPermittedUseConfirmed] = useState(false);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSending) {
          onCancel();
        }
      }}
    >
      <DialogContent className="max-w-md sm:p-8" showCloseButton={false}>
        <div className="space-y-4">
          <DialogHeader className="space-y-3">
            <DialogTitle>Enviar estes envelopes?</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-3 text-sm leading-6 text-(--secondary)">
                <p>
                  &quot;{templateName}&quot; será enviado em{" "}
                  {formatBrCount(readyCount, "envelope", "envelopes")}
                  {skippedCount > 0
                    ? `, com ${formatBrCount(skippedCount, "linha ignorada", "linhas ignoradas")}`
                    : ""}
                  . Cada envelope é enviado de forma independente, por isso uma
                  falha não impede os demais envios.
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>

          <label className="well block px-4 py-4">
            <span className="flex items-start gap-3">
              <Checkbox
                autoFocus
                checked={isPermittedUseConfirmed}
                className="mt-1"
                disabled={isSending}
                onCheckedChange={(checked) =>
                  setIsPermittedUseConfirmed(checked === true)
                }
              />
              <span className="text-sm leading-6 text-(--secondary)">
                {legalPolicy ? (
                  <>
                    <span className="block whitespace-pre-wrap">
                      {legalPolicy.text}
                    </span>
                    Confirmo que estes documentos atendem aos usos permitidos
                    acima.
                  </>
                ) : (
                  <>
                    Ao enviar, você confirma que estes documentos são acordos
                    comerciais comuns, não testamentos, ordens judiciais,
                    comunicações obrigatórias ao consumidor ou outros{" "}
                    <a
                      className="font-semibold text-(--accent-ink) underline decoration-[rgb(var(--accent-rgb)/0.35)] underline-offset-4"
                      href={PERMITTED_USE_PATH}
                      rel="noreferrer"
                      target="_blank"
                    >
                      documentos fora dos usos permitidos
                    </a>
                    .
                  </>
                )}
              </span>
            </span>
          </label>

          {errorMessage ? (
            <div className="notice notice-danger" role="alert">
              <p>{errorMessage}</p>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <ShellButton
              disabled={isSending}
              onClick={onCancel}
              variant="secondary"
            >
              Cancelar
            </ShellButton>
            <ShellButton
              disabled={!isPermittedUseConfirmed}
              loading={isSending}
              onClick={onConfirm}
            >
              {isSending ? "Enviando..." : "Enviar agora"}
            </ShellButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
