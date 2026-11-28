"use client";

import { localizeEnvelopeError } from "@/lib/envelope-error-localization";

import { useRef, useState, type ChangeEvent } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { ContactInput } from "@/components/contacts/contact-input";

import {
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/layout/nav-items";
import { ShellButton } from "@/components/shared/form-shell";
import { PageHeader } from "@/components/shared/page-header";
import { StatusPanel } from "@/components/shared/status-panel";
import { StepIndicator } from "@/components/shared/step-indicator";
import type { DraftSignerStepData } from "@/lib/envelopes";
import { normalizeBrazilianWhatsAppPhone } from "@/lib/whatsapp-phone";
import { BR_ENVELOPE_STEPS } from "@/lib/locale";
import {
  duplicateCopyRecipientEmailMessage,
  duplicateSignerEmailMessage,
  replaceSignersResponseSchema,
  type ReplaceSignersResponse,
} from "@/lib/schemas/signer";
import { SIGNATURE_MEANING_DETAILS } from "@/lib/signature-meanings";
import { moveListedSigner, removeListedSigner } from "@/lib/signing-steps";
import {
  DEFAULT_MAX_SIGNERS_PER_ENVELOPE,
  MAX_COPY_RECIPIENTS_PER_ENVELOPE,
  signatureMeanings,
  type SignatureMeaning,
} from "@/lib/types/domain";
import { getSignerPalette } from "./signer-palette";

const envelopeSteps = BR_ENVELOPE_STEPS;
const validEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const genericSubmitError = "Algo deu errado. Tente novamente.";

function localizeSignerError(message: string): string {
  if (message === duplicateSignerEmailMessage) {
    return "Cada signatário deve ter um e-mail exclusivo.";
  }
  if (message === duplicateCopyRecipientEmailMessage) {
    return "Este e-mail já pertence a um signatário ou destinatário de cópia.";
  }
  return localizeEnvelopeError(message, genericSubmitError);
}

type SignersShellProps = {
  envelopeId: string;
  initialState?: "error";
  record?: DraftSignerStepData;
  selectedContact?: { name: string; email: string };
};

type SignerField = "email" | "name";

type SignerChecks = {
  whatsappPhone: string;
  whatsappMaskedPhone: string | null;
  whatsappOptIn: boolean;
  whatsappTouched: boolean;
  /** A new code typed by the sender. Empty means "no change". */
  accessCode: string;
  /** A code is saved on the server. */
  hasAccessCode: boolean;
  removeAccessCode: boolean;
  requireEmailCode: boolean;
  /** The sender picked "access code" (a saved code or one being typed). */
  wantsAccessCode: boolean;
  /** Part 11 mode: what this signature means (21 CFR 11.50). */
  signatureMeaning: SignatureMeaning | null;
};

type ShellSigner = SignerChecks & {
  email: string;
  localId: string;
  name: string;
  /** An approver approves or rejects, with no fields of their own. */
  role: "approver" | "signer";
  signerId?: string;
  touched: Record<SignerField, boolean>;
  /**
   * Signs at the same time as the signer above, in the same step of the
   * signing order. Ignored for the first signer, and in Part 11 mode.
   */
  withPrevious: boolean;
};

type SignerErrors = {
  whatsappPhone?: string;
  accessCode?: string;
  email?: string;
  name?: string;
};

/** Someone who gets the finished document without signing it. */
type ShellCopyRecipient = {
  email: string;
  localId: string;
  name: string;
  recipientId?: string;
  touched: Record<SignerField, boolean>;
};

type InitialModel = {
  copyRecipients: ShellCopyRecipient[];
  showAllErrors: boolean;
  signers: ShellSigner[];
};

function createSigner(
  localId: string,
  overrides?: Partial<Omit<ShellSigner, "localId" | "touched">> & {
    touched?: Partial<Record<SignerField, boolean>>;
  },
): ShellSigner {
  return {
    whatsappPhone: overrides?.whatsappPhone ?? "",
    whatsappMaskedPhone: overrides?.whatsappMaskedPhone ?? null,
    whatsappOptIn: overrides?.whatsappOptIn ?? false,
    whatsappTouched: false,
    accessCode: "",
    email: overrides?.email ?? "",
    hasAccessCode: overrides?.hasAccessCode ?? false,
    localId,
    removeAccessCode: false,
    requireEmailCode: overrides?.requireEmailCode ?? false,
    wantsAccessCode: overrides?.hasAccessCode ?? false,
    name: overrides?.name ?? "",
    role: overrides?.role ?? "signer",
    signatureMeaning: overrides?.signatureMeaning ?? null,
    signerId: overrides?.signerId,
    touched: {
      email: overrides?.touched?.email ?? false,
      name: overrides?.touched?.name ?? false,
    },
    withPrevious: overrides?.withPrevious ?? false,
  };
}

/**
 * Each signer's step of the signing order, from the list and its "at the
 * same time as the signer above" choices. In Part 11 mode every signer has
 * a step of their own.
 */
function computeSigningSteps(
  signers: readonly Pick<ShellSigner, "withPrevious">[],
  part11Mode: boolean,
): number[] {
  const steps: number[] = [];

  for (const [index, signer] of signers.entries()) {
    const previous = steps[index - 1];

    steps.push(
      previous === undefined
        ? 1
        : signer.withPrevious && !part11Mode
          ? previous
          : previous + 1,
    );
  }

  return steps;
}

type SignerCheckChoice = "access_code" | "email_code" | "none";

// One check per signer. The server still honours both at once (the signer
// must then pass both), which older envelopes and API callers may have set.
const SIGNER_CHECK_CHOICES: readonly {
  label: string;
  value: SignerCheckChoice;
}[] = [
  { label: "Sem verificação adicional", value: "none" },
  {
    label: "Enviar um código de uso único por e-mail ao abrir o link",
    value: "email_code",
  },
  {
    label: "Solicitar um código de acesso fornecido por você",
    value: "access_code",
  },
];

function signerCheckChoice(
  signer: Pick<SignerChecks, "requireEmailCode" | "wantsAccessCode">,
): SignerCheckChoice | "both" {
  if (signer.requireEmailCode && signer.wantsAccessCode) {
    return "both";
  }

  return signer.requireEmailCode
    ? "email_code"
    : signer.wantsAccessCode
      ? "access_code"
      : "none";
}

function buildInitialModel(
  record?: DraftSignerStepData,
  selectedContact?: { name: string; email: string },
): InitialModel {
  const sorted =
    record?.signers.slice().sort((left, right) => left.order - right.order) ??
    [];
  const signers = sorted.map((signer, index) =>
    createSigner(signer.id, {
      email: signer.email,
      whatsappPhone: record?.whatsapp?.recipients[signer.id]?.phone ?? "",
      whatsappMaskedPhone:
        record?.whatsapp?.recipients[signer.id]?.maskedPhone ?? null,
      whatsappOptIn: record?.whatsapp?.recipients[signer.id]?.optedIn ?? false,
      hasAccessCode: signer.hasAccessCode,
      name: signer.name,
      requireEmailCode: signer.requireEmailCode,
      role: signer.role,
      signatureMeaning: signer.signatureMeaning ?? null,
      signerId: signer.id,
      touched: { email: true, name: true },
      withPrevious: index > 0 && sorted[index - 1]?.step === signer.step,
    }),
  );

  return {
    copyRecipients: (record?.copyRecipients ?? []).map((recipient) => ({
      email: recipient.email,
      localId: recipient.id,
      name: recipient.name,
      recipientId: recipient.id,
      touched: { email: true, name: true },
    })),
    showAllErrors: false,
    signers:
      signers.length > 0
        ? signers
        : [createSigner("signer-1", selectedContact)],
  };
}

function buildCopyRecipientErrors(
  copyRecipients: readonly ShellCopyRecipient[],
  signers: readonly ShellSigner[],
) {
  const errorsByLocalId: Record<string, SignerErrors> = {};
  const taken = new Set(
    signers
      .map((signer) => signer.email.trim().toLowerCase())
      .filter((email) => email.length > 0),
  );

  for (const recipient of copyRecipients) {
    const errors: SignerErrors = {};
    const normalizedEmail = recipient.email.trim().toLowerCase();

    if (recipient.name.trim().length === 0) {
      errors.name = "Informe o nome";
    }

    if (
      normalizedEmail.length === 0 ||
      !validEmailPattern.test(normalizedEmail)
    ) {
      errors.email = "Informe um e-mail válido";
    } else if (taken.has(normalizedEmail)) {
      errors.email = localizeSignerError(duplicateCopyRecipientEmailMessage);
    }

    taken.add(normalizedEmail);
    errorsByLocalId[recipient.localId] = errors;
  }

  return errorsByLocalId;
}

function buildSignerErrors(signers: readonly ShellSigner[]) {
  const errorsBySignerId: Record<string, SignerErrors> = {};
  const emailCounts = signers.reduce<Record<string, number>>(
    (counts, signer) => {
      const normalizedEmail = signer.email.trim().toLowerCase();

      if (normalizedEmail.length > 0) {
        counts[normalizedEmail] = (counts[normalizedEmail] ?? 0) + 1;
      }

      return counts;
    },
    {},
  );

  for (const signer of signers) {
    const signerErrors: SignerErrors = {};
    const normalizedName = signer.name.trim();
    const normalizedEmail = signer.email.trim().toLowerCase();

    if (normalizedName.length === 0) {
      signerErrors.name = "Informe o nome";
    }

    if (
      normalizedEmail.length === 0 ||
      !validEmailPattern.test(normalizedEmail)
    ) {
      signerErrors.email = "Informe um e-mail válido";
    } else if (emailCounts[normalizedEmail] > 1) {
      signerErrors.email = localizeSignerError(duplicateSignerEmailMessage);
    }

    const accessCode = signer.accessCode.trim();
    const keepsSavedCode = signer.hasAccessCode && !signer.removeAccessCode;

    if (signer.wantsAccessCode && accessCode.length === 0 && !keepsSavedCode) {
      signerErrors.accessCode =
        "Informe o código que será fornecido ao signatário";
    } else if (
      accessCode.length > 0 &&
      (accessCode.length < 4 || accessCode.length > 64)
    ) {
      signerErrors.accessCode = "Use de 4 a 64 caracteres";
    }

    if (
      signer.whatsappTouched &&
      signer.whatsappOptIn &&
      !normalizeBrazilianWhatsAppPhone(signer.whatsappPhone)
    ) {
      signerErrors.whatsappPhone =
        "Informe um celular brasileiro válido com +55 e DDD.";
    }
    errorsBySignerId[signer.localId] = signerErrors;
  }

  return errorsBySignerId;
}

function hasSignerErrors(errors: SignerErrors) {
  return Boolean(
    errors.name || errors.email || errors.accessCode || errors.whatsappPhone,
  );
}

function reorderSigners(
  signers: ShellSigner[],
  signerLocalId: string,
  direction: "earlier" | "later",
) {
  const signerIndex = signers.findIndex(
    (signer) => signer.localId === signerLocalId,
  );

  return moveListedSigner(signers, signerIndex, direction);
}

function buildSignerRequest(
  signers: readonly ShellSigner[],
  copyRecipients: readonly ShellCopyRecipient[],
  part11Mode: boolean,
) {
  const steps = computeSigningSteps(signers, part11Mode);

  return {
    copyRecipients: copyRecipients.map((recipient) => ({
      email: recipient.email,
      id: recipient.recipientId,
      name: recipient.name,
    })),
    signers: signers.map((signer, index) => ({
      accessCode:
        signer.wantsAccessCode && signer.accessCode.trim().length > 0
          ? signer.accessCode.trim()
          : signer.hasAccessCode &&
              (signer.removeAccessCode || !signer.wantsAccessCode)
            ? null
            : undefined,
      email: signer.email,
      id: signer.signerId,
      name: signer.name,
      requireEmailCode: signer.requireEmailCode,
      // Part 11 mode has no approvers (envelopes.ts).
      role: part11Mode ? "signer" : signer.role,
      signatureMeaning: signer.signatureMeaning,
      ...(signer.whatsappTouched
        ? signer.whatsappOptIn
          ? {
              whatsappPhone: signer.whatsappPhone,
              whatsappOptIn: { confirmed: true, source: "sender_attestation" },
            }
          : { whatsappPhone: null, whatsappOptIn: null }
        : {}),
      signOrder: index + 1,
      signingStep: steps[index],
    })),
  };
}

async function parseJsonResponse<T>(
  response: Response,
): Promise<{ data: T | null; error: string | null }> {
  const payload = (await response.json().catch(() => null)) as
    { error?: string } | T | null;

  if (!response.ok) {
    return {
      data: null,
      error:
        payload &&
        typeof payload === "object" &&
        "error" in payload &&
        typeof payload.error === "string"
          ? localizeSignerError(payload.error)
          : genericSubmitError,
    };
  }

  return {
    data: payload as T | null,
    error: null,
  };
}

function SignerCard({
  canMoveEarlier,
  canMoveLater,
  canRemove,
  disabled = false,
  emailError,
  index,
  nameError,
  onChange,
  onBlur,
  onChecksChange,
  onMove,
  onRemove,
  onRoleChange,
  onTogetherChange,
  accessCodeError,
  whatsappEnabled = false,
  whatsappApprovalAvailable = false,
  whatsappPhoneError,
  part11Mode = false,
  previousStepLabel,
  showStep,
  signer,
  step,
  stepSize,
}: {
  accessCodeError?: string;
  whatsappEnabled?: boolean;
  whatsappApprovalAvailable?: boolean;
  whatsappPhoneError?: string;
  part11Mode?: boolean;
  /** Who signs in the step before this signer's, as "Signer 2". */
  previousStepLabel: string | null;
  /** Some signers share a step, so every card says which step it is in. */
  showStep: boolean;
  /** This signer's step of the signing order. */
  step: number;
  /** How many signers are in that step. */
  stepSize: number;
  onTogetherChange: (together: boolean) => void;
  onRoleChange: (role: ShellSigner["role"]) => void;
  onChecksChange: (patch: Partial<SignerChecks>) => void;
  canMoveEarlier: boolean;
  canMoveLater: boolean;
  canRemove: boolean;
  disabled?: boolean;
  emailError?: string;
  index: number;
  nameError?: string;
  onChange: (field: SignerField, value: string) => void;
  onBlur: (field: SignerField) => void;
  onMove: (direction: "earlier" | "later") => void;
  onRemove: () => void;
  signer: ShellSigner;
}) {
  const keepsSavedCode = signer.hasAccessCode && !signer.removeAccessCode;
  const checkChoice = signerCheckChoice(signer);
  const choosePatch = (choice: SignerCheckChoice): Partial<SignerChecks> =>
    choice === "access_code"
      ? {
          removeAccessCode: false,
          requireEmailCode: false,
          wantsAccessCode: true,
        }
      : {
          accessCode: "",
          removeAccessCode: signer.hasAccessCode,
          requireEmailCode: choice === "email_code",
          wantsAccessCode: false,
        };
  const palette = getSignerPalette(index);
  const order = index + 1;
  const together = index > 0 && signer.withPrevious && !part11Mode;
  const previous = previousStepLabel ?? `signatário ${String(order - 1)}`;
  let routeLabel: string;

  if (step === 1) {
    routeLabel =
      stepSize > 1
        ? "Recebe o convite após o envio e assina ao mesmo tempo que os demais da etapa 1."
        : "Recebe o convite imediatamente após o envio.";
  } else if (together) {
    routeLabel = `Assina junto com o signatário ${String(order - 1)}, após a conclusão da etapa de ${previous}.`;
  } else {
    routeLabel = `Recebe o documento após a conclusão da etapa de ${previous}.`;
  }

  return (
    <li className="well p-4 sm:p-5">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <span
              className="pill"
              style={{
                backgroundColor: palette.tint,
                color: palette.color,
              }}
            >
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: palette.color }}
              />
              Signatário {order}
              {signer.role === "approver" && !part11Mode ? " · Aprovador" : ""}
              {showStep ? ` · Etapa ${String(step)}` : ""}
            </span>
            <p className="text-[0.8125rem] leading-5 text-(--secondary)">
              {routeLabel}
            </p>
            {!part11Mode ? (
              <label className="flex items-center gap-2 text-[0.8125rem] font-semibold text-(--secondary)">
                <select
                  aria-label={`Função do signatário ${order}`}
                  className="field-input min-h-9 py-1"
                  disabled={disabled}
                  onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                    onRoleChange(
                      event.target.value === "approver" ? "approver" : "signer",
                    )
                  }
                  value={signer.role}
                >
                  <option value="signer">Assina o documento</option>
                  <option value="approver">
                    Aprova ou rejeita (sem campos)
                  </option>
                </select>
              </label>
            ) : null}
            {index > 0 && !part11Mode ? (
              <label className="flex items-center gap-2 text-[0.8125rem] font-semibold text-(--secondary)">
                <input
                  checked={signer.withPrevious}
                  className="size-4 shrink-0 cursor-pointer accent-(--accent)"
                  disabled={disabled}
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    onTogetherChange(event.target.checked)
                  }
                  type="checkbox"
                />
                Assinar junto com o signatário {order - 1}
              </label>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              aria-label={`Antecipar signatário ${order}`}
              className="btn-quiet"
              disabled={disabled || !canMoveEarlier}
              onClick={() => onMove("earlier")}
              type="button"
            >
              <ChevronLeftIcon aria-hidden="true" className="-ml-1 size-4" />
              Antecipar
            </button>
            <button
              aria-label={`Adiar signatário ${order}`}
              className="btn-quiet"
              disabled={disabled || !canMoveLater}
              onClick={() => onMove("later")}
              type="button"
            >
              Adiar
              <ChevronRightIcon aria-hidden="true" className="-mr-1 size-4" />
            </button>
            <button
              aria-label={`Remover signatário ${order}`}
              className="btn-quiet btn-quiet-danger"
              disabled={disabled || !canRemove}
              onClick={onRemove}
              type="button"
            >
              Remover
            </button>
          </div>
        </div>

        <div className="grid gap-x-4 gap-y-1 md:grid-cols-2">
          <label className="grid auto-rows-min gap-1.5">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              Nome
            </span>
            <input
              aria-invalid={nameError ? true : undefined}
              aria-label={`Nome do signatário ${order}`}
              className="field-input"
              disabled={disabled}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                onChange("name", event.target.value)
              }
              onBlur={() => onBlur("name")}
              placeholder="Maria Silva"
              type="text"
              value={signer.name}
            />
            <span
              aria-live="polite"
              className={`min-h-4 text-xs font-semibold text-(--danger) ${
                nameError ? "" : "invisible"
              }`}
              role={nameError ? "alert" : undefined}
            >
              {nameError ?? " "}
            </span>
          </label>

          <label className="grid auto-rows-min gap-1.5">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              E-mail
            </span>
            <input
              aria-invalid={emailError ? true : undefined}
              aria-label={`E-mail do signatário ${order}`}
              className="field-input"
              disabled={disabled}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                onChange("email", event.target.value)
              }
              onBlur={() => onBlur("email")}
              placeholder="maria@empresa.com.br"
              type="email"
              value={signer.email}
            />
            <span
              aria-live="polite"
              className={`min-h-4 text-xs font-semibold text-(--danger) ${
                emailError ? "" : "invisible"
              }`}
              role={emailError ? "alert" : undefined}
            >
              {emailError ?? " "}
            </span>
          </label>
          <div className="md:col-span-2">
            <ContactInput
              disabled={disabled}
              label={`Buscar contato para signatário ${order}`}
              onSelect={(contact) => {
                onChange("name", contact.name);
                onChange("email", contact.email);
              }}
            />
          </div>
        </div>

        <fieldset
          className="grid gap-2 rounded-2xl bg-white p-4 text-sm text-(--fg)"
          disabled={disabled}
        >
          <legend className="px-1 font-semibold">
            Convite por WhatsApp (opcional)
          </legend>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={signer.whatsappOptIn}
              disabled={
                !(
                  whatsappEnabled &&
                  !part11Mode &&
                  (signer.role === "signer" || whatsappApprovalAvailable)
                ) && !signer.whatsappOptIn
              }
              onChange={(event) =>
                onChecksChange({
                  whatsappOptIn: event.target.checked,
                  whatsappTouched: true,
                  ...(!event.target.checked
                    ? { whatsappPhone: "", whatsappMaskedPhone: null }
                    : {}),
                })
              }
            />
            <span>Enviar link de assinatura também por WhatsApp</span>
          </label>
          {whatsappEnabled &&
          !part11Mode &&
          (signer.role === "signer" || whatsappApprovalAvailable) ? (
            <>
              <label className="grid gap-1">
                <span className="font-semibold">Celular com DDD</span>
                <input
                  className="field-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  aria-label={`Celular com DDD do signatário ${order}`}
                  aria-invalid={Boolean(whatsappPhoneError)}
                  value={signer.whatsappPhone}
                  maxLength={64}
                  placeholder="+55 11 91234-5678"
                  onChange={(event) =>
                    onChecksChange({
                      whatsappPhone: event.target.value,
                      whatsappOptIn: false,
                      whatsappTouched: true,
                    })
                  }
                />
              </label>
              <p className="text-xs text-(--secondary)">
                Ex.: +55 11 91234-5678. Confira o número e confirme que o
                destinatário autorizou receber o convite. A confirmação não
                valida a titularidade do número nem substitui a concordância com
                a assinatura. O e-mail continua obrigatório.
              </p>
              {whatsappPhoneError ? (
                <p role="alert" className="text-xs text-(--danger)">
                  {whatsappPhoneError}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-xs text-(--secondary)">
              {part11Mode
                ? "Indisponível no modo Part 11."
                : whatsappEnabled
                  ? "Modelo de convite para aprovadores indisponível."
                  : "Indisponível nesta instalação. Os convites são enviados por e-mail."}
            </p>
          )}
          {signer.whatsappMaskedPhone && !whatsappEnabled ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Celular salvo: {signer.whatsappMaskedPhone}</span>
              <button
                type="button"
                className="font-semibold underline"
                onClick={() =>
                  onChecksChange({
                    whatsappPhone: "",
                    whatsappMaskedPhone: null,
                    whatsappOptIn: false,
                    whatsappTouched: true,
                  })
                }
              >
                Remover celular e permissão
              </button>
            </div>
          ) : null}
        </fieldset>

        {part11Mode ? (
          <label className="grid gap-2 rounded-2xl bg-white p-4 text-sm text-(--fg) sm:p-5">
            <span className="font-bold text-(--fg)">
              Significado desta assinatura
            </span>
            <span className="text-[0.8125rem] leading-5 text-(--secondary)">
              Part 11 mode is on. The meaning is printed beside the signature
              with the signer&apos;s name and the time. The signer needs an
              account here with a confirmed email address, and an administrator
              must have confirmed who they are.
            </span>
            <select
              aria-invalid={!signer.signatureMeaning ? true : undefined}
              aria-label={`Significado da assinatura do signatário ${order}`}
              className="field-input"
              disabled={disabled}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                onChecksChange({
                  signatureMeaning: (
                    signatureMeanings as readonly string[]
                  ).includes(event.target.value)
                    ? (event.target.value as SignatureMeaning)
                    : null,
                })
              }
              value={signer.signatureMeaning ?? ""}
            >
              <option value="">Escolha um significado</option>
              {signatureMeanings.map((meaning) => (
                <option key={meaning} value={meaning}>
                  {SIGNATURE_MEANING_DETAILS[meaning].label}
                </option>
              ))}
            </select>
            {signer.signatureMeaning ? (
              <span className="text-[0.8125rem] leading-5 text-(--secondary)">
                {SIGNATURE_MEANING_DETAILS[signer.signatureMeaning].statement}
              </span>
            ) : null}
          </label>
        ) : null}

        <fieldset className="grid gap-3 rounded-2xl bg-white p-4 text-sm text-(--fg) sm:p-5">
          <legend className="sr-only">
            Verificação adicional antes de assinar
          </legend>
          <p className="font-bold text-(--fg)">
            Verificação adicional antes de assinar{" "}
            <span className="font-normal text-(--secondary)">(opcional)</span>
          </p>
          <p className="text-[0.8125rem] leading-5 text-(--secondary)">
            Por padrão, quem possui o link recebido por e-mail pode assinar. Se
            necessário, selecione uma verificação adicional de identidade.
          </p>
          {checkChoice === "both" ? (
            <p className="text-[0.8125rem] leading-5 text-(--secondary)">
              Este signatário deve informar o código por e-mail e o código de
              acesso. Selecionar uma opção abaixo remove a outra.
            </p>
          ) : null}
          <div className="grid gap-2" role="radiogroup">
            {SIGNER_CHECK_CHOICES.map((choice) => (
              <label className="flex items-start gap-3" key={choice.value}>
                <input
                  aria-label={`Verificação do signatário ${order}: ${choice.label}`}
                  checked={checkChoice === choice.value}
                  className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-(--accent)"
                  disabled={disabled}
                  name={`signer-${signer.localId}-check`}
                  onChange={() => onChecksChange(choosePatch(choice.value))}
                  type="radio"
                  value={choice.value}
                />
                <span>{choice.label}</span>
              </label>
            ))}
          </div>
          {signer.wantsAccessCode ? (
            <label className="grid gap-2">
              <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                Código de acesso que você fornecerá, por exemplo, por telefone
                {keepsSavedCode
                  ? " (há um código definido; digite outro para alterá-lo)"
                  : ""}
              </span>
              <input
                aria-invalid={accessCodeError ? true : undefined}
                aria-label={`Código de acesso do signatário ${order}`}
                autoComplete="off"
                className="field-input"
                disabled={disabled}
                maxLength={64}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  onChecksChange({ accessCode: event.target.value })
                }
                placeholder={
                  keepsSavedCode ? "••••••" : "Mínimo de 4 caracteres"
                }
                type="text"
                value={signer.accessCode}
              />
              {accessCodeError ? (
                <span
                  className="text-xs font-semibold text-(--danger)"
                  role="alert"
                >
                  {accessCodeError}
                </span>
              ) : null}
            </label>
          ) : null}
        </fieldset>
      </div>
    </li>
  );
}

function CopyRecipientCard({
  disabled = false,
  emailError,
  index,
  nameError,
  onBlur,
  onChange,
  onRemove,
  recipient,
}: {
  disabled?: boolean;
  emailError?: string;
  index: number;
  nameError?: string;
  onBlur: (field: SignerField) => void;
  onChange: (field: SignerField, value: string) => void;
  onRemove: () => void;
  recipient: ShellCopyRecipient;
}) {
  const position = index + 1;

  return (
    <li className="well p-4 sm:p-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className="pill pill-neutral">Cópia {position}</span>
          <button
            aria-label={`Remover destinatário de cópia ${position}`}
            className="btn-quiet btn-quiet-danger"
            disabled={disabled}
            onClick={onRemove}
            type="button"
          >
            Remover
          </button>
        </div>

        <div className="grid gap-x-4 gap-y-1 md:grid-cols-2">
          <label className="grid auto-rows-min gap-1.5">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              Nome
            </span>
            <input
              aria-invalid={nameError ? true : undefined}
              aria-label={`Nome do destinatário de cópia ${position}`}
              className="field-input"
              disabled={disabled}
              onBlur={() => onBlur("name")}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                onChange("name", event.target.value)
              }
              placeholder="João Souza"
              type="text"
              value={recipient.name}
            />
            <span
              aria-live="polite"
              className={`min-h-4 text-xs font-semibold text-(--danger) ${
                nameError ? "" : "invisible"
              }`}
              role={nameError ? "alert" : undefined}
            >
              {nameError ?? " "}
            </span>
          </label>

          <label className="grid auto-rows-min gap-1.5">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              E-mail
            </span>
            <input
              aria-invalid={emailError ? true : undefined}
              aria-label={`E-mail do destinatário de cópia ${position}`}
              className="field-input"
              disabled={disabled}
              onBlur={() => onBlur("email")}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                onChange("email", event.target.value)
              }
              placeholder="joao@empresa.com.br"
              type="email"
              value={recipient.email}
            />
            <span
              aria-live="polite"
              className={`min-h-4 text-xs font-semibold text-(--danger) ${
                emailError ? "" : "invisible"
              }`}
              role={emailError ? "alert" : undefined}
            >
              {emailError ?? " "}
            </span>
          </label>
          <div className="md:col-span-2">
            <ContactInput
              disabled={disabled}
              label={`Buscar contato para cópia ${position}`}
              onSelect={(contact) => {
                onChange("name", contact.name);
                onChange("email", contact.email);
              }}
            />
          </div>
        </div>
      </div>
    </li>
  );
}

export function SignersShell({
  envelopeId,
  initialState,
  record,
  selectedContact,
}: SignersShellProps) {
  const initialModel = buildInitialModel(record, selectedContact);
  const [signers, setSigners] = useState(initialModel.signers);
  const [copyRecipients, setCopyRecipients] = useState(
    initialModel.copyRecipients,
  );
  const nextCopyRecipientNumberRef = useRef(
    initialModel.copyRecipients.length + 1,
  );
  const [showAllErrors, setShowAllErrors] = useState(
    initialModel.showAllErrors,
  );
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const hydrated = useHydrated();
  const submitLock = useRef(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const nextSignerNumberRef = useRef(initialModel.signers.length + 1);

  const errorsBySignerId = buildSignerErrors(signers);
  const errorsByCopyRecipientId = buildCopyRecipientErrors(
    copyRecipients,
    signers,
  );
  const maxSigners = record?.maxSigners ?? DEFAULT_MAX_SIGNERS_PER_ENVELOPE;
  const part11Mode = record?.part11Mode ?? false;
  const canAddSigner = signers.length < maxSigners;
  const signingSteps = computeSigningSteps(signers, part11Mode);
  const hasSharedStep = new Set(signingSteps).size < signingSteps.length;

  /** "Signer 2", or "Signers 2 and 3", for the signers of one step. */
  function describeStep(step: number): string | null {
    const places = signingSteps.flatMap((entry, index) =>
      entry === step ? [String(index + 1)] : [],
    );

    if (places.length === 0) {
      return null;
    }

    return places.length === 1
      ? `signatário ${places[0]}`
      : `signatários ${places.slice(0, -1).join(", ")} e ${places[places.length - 1]}`;
  }
  const canAddCopyRecipient =
    copyRecipients.length < MAX_COPY_RECIPIENTS_PER_ENVELOPE;
  const canContinue =
    signers.length > 0 &&
    signers.every(
      (signer) => !hasSignerErrors(errorsBySignerId[signer.localId] ?? {}),
    ) &&
    copyRecipients.every(
      (recipient) =>
        !hasSignerErrors(errorsByCopyRecipientId[recipient.localId] ?? {}),
    ) &&
    (!record?.part11Mode ||
      signers.every((signer) => signer.signatureMeaning !== null));

  function clearSubmitError() {
    setSubmissionError(null);
  }

  function handleSignerChange(
    signerLocalId: string,
    field: SignerField,
    value: string,
  ) {
    clearSubmitError();
    setShowAllErrors(false);
    setSigners((currentSigners) =>
      currentSigners.map((signer) =>
        signer.localId === signerLocalId
          ? {
              ...signer,
              [field]: value,
              ...(signer[field] !== value &&
              (signer.whatsappOptIn ||
                signer.whatsappMaskedPhone ||
                signer.whatsappPhone)
                ? {
                    whatsappPhone: "",
                    whatsappMaskedPhone: null,
                    whatsappOptIn: false,
                    whatsappTouched: true,
                  }
                : {}),
            }
          : signer,
      ),
    );
  }

  function handleSignerChecksChange(
    signerLocalId: string,
    patch: Partial<SignerChecks & Pick<ShellSigner, "role">>,
  ) {
    clearSubmitError();
    setSigners((currentSigners) =>
      currentSigners.map((signer) =>
        signer.localId === signerLocalId
          ? {
              ...signer,
              ...patch,
              ...(patch.role !== undefined &&
              patch.role !== signer.role &&
              (signer.whatsappOptIn ||
                signer.whatsappMaskedPhone ||
                signer.whatsappPhone)
                ? {
                    whatsappPhone: "",
                    whatsappMaskedPhone: null,
                    whatsappOptIn: false,
                    whatsappTouched: true,
                  }
                : {}),
            }
          : signer,
      ),
    );
  }

  function handleSignerTogetherChange(
    signerLocalId: string,
    together: boolean,
  ) {
    clearSubmitError();
    setSigners((currentSigners) =>
      currentSigners.map((signer) =>
        signer.localId === signerLocalId
          ? { ...signer, withPrevious: together }
          : signer,
      ),
    );
  }

  function handleSignerBlur(signerLocalId: string, field: SignerField) {
    setSigners((currentSigners) =>
      currentSigners.map((signer) =>
        signer.localId === signerLocalId
          ? {
              ...signer,
              touched: {
                ...signer.touched,
                [field]: true,
              },
            }
          : signer,
      ),
    );
  }

  function handleAddCopyRecipient() {
    if (!canAddCopyRecipient || isSubmitting) {
      return;
    }

    clearSubmitError();
    const number = nextCopyRecipientNumberRef.current;
    nextCopyRecipientNumberRef.current += 1;
    setCopyRecipients((current) => [
      ...current,
      {
        email: "",
        localId: `copy-${number}`,
        name: "",
        touched: { email: false, name: false },
      },
    ]);
  }

  function handleCopyRecipientChange(
    localId: string,
    patch: Partial<Pick<ShellCopyRecipient, "email" | "name">>,
  ) {
    clearSubmitError();
    setShowAllErrors(false);
    setCopyRecipients((current) =>
      current.map((recipient) =>
        recipient.localId === localId ? { ...recipient, ...patch } : recipient,
      ),
    );
  }

  function handleCopyRecipientBlur(localId: string, field: SignerField) {
    setCopyRecipients((current) =>
      current.map((recipient) =>
        recipient.localId === localId
          ? { ...recipient, touched: { ...recipient.touched, [field]: true } }
          : recipient,
      ),
    );
  }

  function handleRemoveCopyRecipient(localId: string) {
    if (isSubmitting) {
      return;
    }

    clearSubmitError();
    setCopyRecipients((current) =>
      current.filter((recipient) => recipient.localId !== localId),
    );
  }

  function handleAddSigner() {
    if (!canAddSigner || isSubmitting) {
      return;
    }

    clearSubmitError();
    const nextSignerNumber = nextSignerNumberRef.current;
    nextSignerNumberRef.current += 1;
    setSigners((currentSigners) => [
      ...currentSigners,
      createSigner(`signer-${nextSignerNumber}`),
    ]);
  }

  function handleRemoveSigner(signerLocalId: string) {
    if (isSubmitting) {
      return;
    }

    clearSubmitError();
    setSigners((currentSigners) =>
      currentSigners.length === 1
        ? currentSigners
        : removeListedSigner(
            currentSigners,
            currentSigners.findIndex(
              (signer) => signer.localId === signerLocalId,
            ),
          ),
    );
  }

  function handleMoveSigner(
    signerLocalId: string,
    direction: "earlier" | "later",
  ) {
    if (isSubmitting) {
      return;
    }

    clearSubmitError();
    setSigners((currentSigners) =>
      reorderSigners(currentSigners, signerLocalId, direction),
    );
  }

  async function handleContinue() {
    setShowAllErrors(true);

    if (!hydrated || !canContinue || submitLock.current) {
      return;
    }

    clearSubmitError();
    submitLock.current = true;
    setIsSubmitting(true);
    let confirmed = false;

    try {
      const response = await fetch(`/api/envelopes/${envelopeId}/signers`, {
        body: JSON.stringify(
          buildSignerRequest(signers, copyRecipients, part11Mode),
        ),
        headers: {
          "content-type": "application/json",
        },
        method: "PUT",
      });
      const payload = await parseJsonResponse<ReplaceSignersResponse>(response);

      if (payload.error) {
        setSubmissionError(payload.error);
        return;
      }

      const receipt = replaceSignersResponseSchema.safeParse(payload.data);
      const expected = `/envelopes/${envelopeId}/prepare`;
      if (
        !receipt.success ||
        receipt.data.envelopeId !== envelopeId ||
        receipt.data.redirectPath !== expected
      ) {
        setSubmissionError(
          "Não foi possível confirmar os signatários. Recarregue para conferir os dados salvos.",
        );
        return;
      }
      confirmed = true;
      setSavedPath(expected);
      window.location.assign(expected);
      return;
    } catch {
      setSubmissionError(
        "Conexão interrompida. Confira os signatários antes de continuar.",
      );
    } finally {
      // After a confirmed save, keep the editor locked and expose a normal
      // same-origin link even if the first navigation is interrupted.
      if (!confirmed) {
        submitLock.current = false;
        setIsSubmitting(false);
      }
    }
  }

  if (initialState === "error") {
    return (
      <div className="space-y-5">
        <PageHeader
          description="Etapa 2 de 4 — Adicionar signatários"
          title="Novo envelope"
        />
        <StepIndicator current={2} steps={envelopeSteps} />
        <StatusPanel
          action={{
            href: `/envelopes/${envelopeId}/signers`,
            label: "Tentar novamente",
          }}
          description="Não foi possível carregar os signatários do rascunho. Tente novamente e confira se o envio foi concluído."
          title="Não foi possível carregar os signatários"
          tone="error"
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        description="Etapa 2 de 4 — Adicionar signatários"
        title="Novo envelope"
      />

      <StepIndicator current={2} steps={envelopeSteps} />

      <section
        className="panel p-5 sm:p-8"
        data-animate="enter"
        data-animate-delay="2"
      >
        <div className="space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-(--fg)">
              Os signatários receberão o documento nesta ordem.
            </h2>
            <p className="text-sm leading-6 text-(--secondary)">
              Até {maxSigners} signatários por documento.{" "}
              {part11Mode
                ? "No modo Part 11, cada signatário assina após o anterior."
                : "Signatários da mesma etapa recebem o convite juntos. A próxima etapa começa quando todos da etapa anterior concluírem."}
            </p>
          </div>

          {savedPath ? (
            <div
              role="status"
              className="notice notice-success flex flex-wrap items-center justify-between gap-3"
            >
              <span>
                Signatários salvos. Continue para posicionar os campos.
              </span>
              <a className="btn-quiet" href={savedPath}>
                Abrir preparação do documento →
              </a>
            </div>
          ) : null}
          {submissionError ? (
            <div className="notice notice-danger" role="alert">
              <p>{submissionError}</p>
            </div>
          ) : null}

          <ol className="space-y-3">
            {signers.map((signer, index) => {
              const signerErrors = errorsBySignerId[signer.localId] ?? {};
              const nameError =
                showAllErrors || signer.touched.name
                  ? signerErrors.name
                  : undefined;
              const emailError =
                showAllErrors || signer.touched.email
                  ? signerErrors.email
                  : undefined;

              return (
                <SignerCard
                  canMoveEarlier={index > 0}
                  canMoveLater={index < signers.length - 1}
                  canRemove={signers.length > 1}
                  disabled={isSubmitting}
                  emailError={emailError}
                  index={index}
                  key={signer.localId}
                  nameError={nameError}
                  onChange={(field, value) =>
                    handleSignerChange(signer.localId, field, value)
                  }
                  onBlur={(field) => handleSignerBlur(signer.localId, field)}
                  accessCodeError={errorsBySignerId[signer.localId]?.accessCode}
                  whatsappEnabled={record?.whatsapp?.enabled ?? false}
                  whatsappApprovalAvailable={
                    record?.whatsapp?.approvalAvailable ?? false
                  }
                  whatsappPhoneError={
                    errorsBySignerId[signer.localId]?.whatsappPhone
                  }
                  onChecksChange={(patch) =>
                    handleSignerChecksChange(signer.localId, patch)
                  }
                  onMove={(direction) =>
                    handleMoveSigner(signer.localId, direction)
                  }
                  onRemove={() => handleRemoveSigner(signer.localId)}
                  onRoleChange={(role) =>
                    handleSignerChecksChange(signer.localId, { role })
                  }
                  onTogetherChange={(together) =>
                    handleSignerTogetherChange(signer.localId, together)
                  }
                  part11Mode={part11Mode}
                  previousStepLabel={describeStep(
                    (signingSteps[index] ?? 1) - 1,
                  )}
                  showStep={hasSharedStep}
                  signer={signer}
                  step={signingSteps[index] ?? index + 1}
                  stepSize={
                    signingSteps.filter(
                      (step) => step === (signingSteps[index] ?? index + 1),
                    ).length
                  }
                />
              );
            })}
          </ol>

          <div className="flex flex-wrap items-center gap-3">
            <button
              className="inline-flex min-h-11 items-center justify-center rounded-[0.875rem] bg-(--accent-soft) px-4.5 text-sm font-bold text-(--accent-ink) transition hover:bg-(--accent-soft-hover) disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!canAddSigner || isSubmitting}
              onClick={handleAddSigner}
              type="button"
            >
              + Adicionar signatário
            </button>
            {!canAddSigner ? (
              <p className="text-[0.8125rem] font-semibold text-(--tertiary)">
                Limite atingido
              </p>
            ) : null}
          </div>

          <div className="space-y-3 pt-3">
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-(--fg)">
                Enviar uma cópia para{" "}
                <span className="text-sm font-normal text-(--secondary)">
                  (opcional)
                </span>
              </h2>
              <p className="text-sm leading-6 text-(--secondary)">
                Essas pessoas não assinam. Recebem o documento final e o
                certificado após a conclusão de todas as assinaturas.
              </p>
            </div>

            {copyRecipients.length > 0 ? (
              <ol className="space-y-3">
                {copyRecipients.map((recipient, index) => {
                  const errors =
                    errorsByCopyRecipientId[recipient.localId] ?? {};

                  return (
                    <CopyRecipientCard
                      disabled={isSubmitting}
                      emailError={
                        showAllErrors || recipient.touched.email
                          ? errors.email
                          : undefined
                      }
                      index={index}
                      key={recipient.localId}
                      nameError={
                        showAllErrors || recipient.touched.name
                          ? errors.name
                          : undefined
                      }
                      onBlur={(field) =>
                        handleCopyRecipientBlur(recipient.localId, field)
                      }
                      onChange={(field, value) =>
                        handleCopyRecipientChange(recipient.localId, {
                          [field]: value,
                        })
                      }
                      onRemove={() =>
                        handleRemoveCopyRecipient(recipient.localId)
                      }
                      recipient={recipient}
                    />
                  );
                })}
              </ol>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <button
                className="btn-quiet min-h-11 px-4.5"
                disabled={!canAddCopyRecipient || isSubmitting}
                onClick={handleAddCopyRecipient}
                type="button"
              >
                + Adicionar destinatário de cópia
              </button>
              {!canAddCopyRecipient ? (
                <p className="text-[0.8125rem] font-semibold text-(--tertiary)">
                  Limite atingido
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            {/* The document is part of the draft and is not uploaded again,
                so Back goes to this draft's own page, where it can be
                continued or deleted, not to a blank upload form. */}
            <ShellButton href={`/envelopes/${envelopeId}`} variant="secondary">
              ← Voltar
            </ShellButton>
            <ShellButton
              disabled={!hydrated || !canContinue || isSubmitting}
              loading={isSubmitting}
              onClick={handleContinue}
            >
              Avançar →
            </ShellButton>
          </div>
        </div>
      </section>
    </div>
  );
}
