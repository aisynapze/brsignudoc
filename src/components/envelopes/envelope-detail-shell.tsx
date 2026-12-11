"use client";

import {
  describeCopyRecipientDelivery,
  describeDeadlineDialogNote,
} from "@/lib/envelope-detail-copy";
import { localizeEnvelopeError } from "@/lib/envelope-error-localization";

import {
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  FileTextIcon,
  MinusIcon,
  PencilIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { CompletionEmailReceipt } from "@/lib/completion-email-status";
import { CompletionEmailPanel } from "./completion-email-panel";
import { type ReactNode, useRef, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";

import { DocumentThumbnail } from "@/components/shared/document-thumbnail";
import { ShellButton } from "@/components/shared/form-shell";
import { LocalTime } from "@/components/shared/local-time";
import { Textarea } from "@/components/ui/textarea";
import { StatusPanel } from "@/components/shared/status-panel";
import { SaveTemplateDialog } from "@/components/templates/save-template-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  EnvelopeDetailData,
  EnvelopeDetailTimelineItem,
} from "@/lib/envelopes";
import {
  BR_ENVELOPE_STATUS_LABELS,
  formatBrCount,
  formatBrReminderInterval,
} from "@/lib/locale";
import type {
  WhatsAppRecipientHistory,
  WhatsAppStatusView,
} from "@/lib/whatsapp-status-view";
import { WhatsAppDeliveryHistory } from "./whatsapp-delivery-history";
import type { WhatsAppDraftView } from "@/lib/whatsapp-runtime";
import type { DraftWhatsAppEdit } from "@/lib/whatsapp-draft-contract";
import { normalizeBrazilianWhatsAppPhone } from "@/lib/whatsapp-phone";
import {
  DEFAULT_ENVELOPE_DEADLINE_DAYS,
  ENVELOPE_DEADLINE_DAY_OPTIONS,
  ENVELOPE_REMINDER_DAY_OPTIONS,
} from "@/lib/types/domain";
import { getSignerPalette } from "./signer-palette";
import { EnvelopeFieldPreview } from "./envelope-field-preview";

/** A finished envelope an administrator has scheduled to be deleted. */
export type EnvelopeDeletionNotice = {
  deleteAfter: number;
  /** Shown to administrators only. */
  reason: string | null;
  requestedByEmail: string;
};

type EnvelopeDetailShellProps = {
  /** An administrator may delete a finished envelope. */
  canDeleteFinished?: boolean;
  completionEmailReceipts?: CompletionEmailReceipt[];
  envelopeId: string;
  initialState?: "error" | "not-found";
  /**
   * Who sent it, when an administrator or a teammate is looking at another
   * member's envelope. They can read it and download its files, and an
   * administrator can delete it once it is finished; the rest stays with
   * its sender.
   */
  ownerLabel?: string;
  /** The dashboard view to go back to from someone else's envelope. */
  ownerListView?: "all" | "team";
  record?: EnvelopeDetailData;
  scheduledDeletion?: EnvelopeDeletionNotice;
  whatsappStatuses?: readonly WhatsAppStatusView[];
  whatsappHistory?: readonly WhatsAppRecipientHistory[];
  whatsappPermissions?: WhatsAppDraftView;
};

type EnvelopeStatus = "draft" | "sent" | "completed" | "declined" | "voided";

type SignerStatus = "signed" | "waiting" | "declined" | "pending";

type TimelineTone = "accent" | "danger" | "neutral" | "success";
type DownloadFileType = "evidence" | "signed";

type EnvelopeDetailSigner = {
  color?: string;
  email: string;
  id: string;
  metaLabel: string;
  name: string;
  order: number;
  /** An approver's "signed" is shown as approved, "declined" as rejected. */
  role?: "approver" | "signer";
  status: SignerStatus;
  statusDetail?: { label: string; timestamp?: number };
  /** Signers who share a step sign at the same time. */
  step?: number;
  tint?: string;
};

type EnvelopeDetailRecord = {
  createdAt: number;
  signers: readonly EnvelopeDetailSigner[];
  status: EnvelopeStatus;
  timeline: readonly EnvelopeDetailTimelineItem[];
  title: string;
};

type ModalState =
  | "change-deadline"
  | "change-reminders"
  | "copy-draft"
  | "correct-signer"
  | "cancel-deletion"
  | "delete-draft"
  | "delete-finished"
  | "save-template"
  | "void-envelope"
  | null;

const statusPillClasses: Record<EnvelopeStatus, string> = {
  completed: "pill-success",
  declined: "pill-danger",
  draft: "pill-neutral",
  sent: "pill-accent",
  voided: "pill-neutral",
};

const statusLabelMap = BR_ENVELOPE_STATUS_LABELS;

const signerStatusPillClasses: Record<SignerStatus, string> = {
  declined: "pill-danger",
  pending: "pill-neutral",
  signed: "pill-success",
  waiting: "pill-accent",
};

const signerStatusLabelMap: Record<SignerStatus, string> = {
  declined: "Recusado",
  pending: "Pendente",
  signed: "Assinado",
  waiting: "Aguardando",
};

const signerStatusIcons: Record<SignerStatus, LucideIcon> = {
  declined: XIcon,
  pending: MinusIcon,
  signed: CheckIcon,
  waiting: ClockIcon,
};

const timelineToneClasses: Record<TimelineTone, string> = {
  accent: "bg-(--accent)",
  danger: "bg-(--danger)",
  neutral: "bg-(--border-strong)",
  success: "bg-(--success)",
};

export function EnvelopeDetailShell({
  canDeleteFinished = false,
  completionEmailReceipts,
  envelopeId,
  initialState,
  ownerLabel,
  ownerListView = "all",
  record,
  scheduledDeletion,
  whatsappStatuses = [],
  whatsappHistory = [],
  whatsappPermissions,
}: EnvelopeDetailShellProps) {
  const isOwnEnvelope = ownerLabel === undefined;
  const hydrated = useHydrated();
  const voidInFlight = useRef(false);
  const [activeModal, setActiveModal] = useState<ModalState>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isChangingDeadline, setIsChangingDeadline] = useState(false);
  const [isChangingReminders, setIsChangingReminders] = useState(false);
  const [isCopyingDraft, setIsCopyingDraft] = useState(false);
  const [isCorrectingSigner, setIsCorrectingSigner] = useState(false);
  const [isDeletingDraft, setIsDeletingDraft] = useState(false);
  const [isDeletingFinished, setIsDeletingFinished] = useState(false);
  const [isCancellingDeletion, setIsCancellingDeletion] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [isSendingReminder, setIsSendingReminder] = useState(false);
  const [isVoidingEnvelope, setIsVoidingEnvelope] = useState(false);
  const [voidOutcomeUnknown, setVoidOutcomeUnknown] = useState(false);
  const [correctingSigner, setCorrectingSigner] =
    useState<EnvelopeDetailSigner | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [savedTemplateName, setSavedTemplateName] = useState<string | null>(
    null,
  );

  function handleRetry() {
    window.location.reload();
  }

  if (initialState === "error") {
    return (
      <StatusPanel
        description="Não foi possível carregar o envelope. Tente novamente."
        footer={
          <ShellButton onClick={handleRetry} variant="secondary">
            Tentar novamente
          </ShellButton>
        }
        title="Não foi possível carregar o envelope"
        tone="error"
      />
    );
  }

  if (initialState === "not-found") {
    return (
      <StatusPanel
        action={{ href: "/dashboard", label: "Voltar aos documentos" }}
        description="Não foi possível encontrar este envelope ou você não tem mais acesso a ele."
        eyebrow="Indisponível"
        title="Este envelope está indisponível"
        tone="error"
      />
    );
  }

  if (!record) {
    return (
      <StatusPanel
        description="Não foi possível carregar o envelope. Tente novamente."
        footer={
          <ShellButton onClick={handleRetry} variant="secondary">
            Tentar novamente
          </ShellButton>
        }
        title="Não foi possível carregar o envelope"
        tone="error"
      />
    );
  }

  const activeRecord: EnvelopeDetailRecord = {
    createdAt: record.createdAt,
    signers: record.signers,
    status: record.status,
    timeline: record.timeline,
    title: record.title,
  };
  const deadline = activeRecord.status === "sent" ? record.deadline : null;
  const isExpired = Boolean(deadline?.expired);
  const manualReminderState = record.manualReminder ?? null;
  const reminderLimited =
    activeRecord.status === "sent" &&
    manualReminderState !== null &&
    !manualReminderState.canSend;
  const reminderHelperText =
    activeRecord.status === "sent" &&
    typeof manualReminderState?.nextAvailableAt === "number" ? (
      <>
        Você poderá enviar outro lembrete após{" "}
        <LocalTime timestamp={manualReminderState.nextAvailableAt} />.
      </>
    ) : null;
  const isEmbedded = record.delivery === "embedded";
  const canChangeReminders = isOwnEnvelope && !isEmbedded;
  const expiresAt = deadline?.expiresAt ?? null;
  const deadlineText = !deadline ? null : expiresAt === null ? (
    isEmbedded ? (
      "Sem prazo definido. Os links incorporados têm validade própria."
    ) : (
      "Sem prazo definido. Cada link de assinatura dura sete dias."
    )
  ) : isExpired ? (
    <>
      Expirado em <LocalTime timestamp={expiresAt} />. Ninguém poderá assinar
      até que você defina um novo prazo.
      {isEmbedded
        ? " O aplicativo integrador deve solicitar um novo link."
        : ""}
    </>
  ) : (
    <>
      Expira em <LocalTime timestamp={expiresAt} />.
    </>
  );
  const reminderIntervalDays = isEmbedded
    ? null
    : (record.reminderIntervalDays ?? null);
  const remindersText = isEmbedded
    ? "Envelopes incorporados não enviam lembretes automáticos."
    : reminderIntervalDays === null
      ? "Lembretes automáticos desativados."
      : `Lembretes automáticos: ${formatBrReminderInterval(reminderIntervalDays).toLowerCase()}.`;
  // The document as it was sent, before anyone signed: while it is out for
  // signature, and once it was declined or voided. A completed envelope
  // has its signed PDF instead.
  const documentUrl =
    activeRecord.status === "sent" ||
    activeRecord.status === "declined" ||
    activeRecord.status === "voided"
      ? `/api/envelopes/${encodeURIComponent(envelopeId)}/document`
      : null;
  const activeSigner =
    activeRecord.status === "sent"
      ? activeRecord.signers.find((signer) => signer.status === "waiting")
      : null;
  const stepOf = (signer: EnvelopeDetailSigner) => signer.step ?? signer.order;
  const signsAtTheSameTime =
    new Set(activeRecord.signers.map(stepOf)).size <
    activeRecord.signers.length;

  function handleDownload(fileType: DownloadFileType) {
    // This starts a file download from an API route, not a page navigation.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(
      `/api/envelopes/${encodeURIComponent(envelopeId)}/download?type=${fileType}`,
    );
  }

  async function handleSendReminder() {
    if (!activeSigner) {
      return;
    }

    setActionError(null);
    setIsSendingReminder(true);

    try {
      const response = await fetch(`/api/envelopes/${envelopeId}/nudge`, {
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (
        response.ok ||
        response.status === 404 ||
        response.status === 409 ||
        response.status === 429
      ) {
        window.location.reload();
        return;
      }

      setActionError(
        localizeEnvelopeError(
          payload?.error,
          "Não foi possível enviar o lembrete agora.",
        ),
      );
    } finally {
      setIsSendingReminder(false);
    }
  }

  async function handleConfirmChangeDeadline(expiresInDays: number) {
    setActionError(null);
    setIsChangingDeadline(true);

    try {
      const response = await fetch(`/api/envelopes/${envelopeId}/deadline`, {
        body: JSON.stringify({ expiresInDays }),
        headers: { "content-type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (response.ok || response.status === 404 || response.status === 409) {
        window.location.reload();
        return;
      }

      setActionError(
        localizeEnvelopeError(
          payload?.error,
          "Não foi possível alterar o prazo.",
        ),
      );
    } catch {
      setActionError("Não foi possível alterar o prazo.");
    } finally {
      setIsChangingDeadline(false);
    }
  }

  async function handleConfirmCorrectSigner(
    next: { email: string; name: string } & DraftWhatsAppEdit,
  ) {
    if (!correctingSigner) {
      return;
    }

    setActionError(null);
    setIsCorrectingSigner(true);

    try {
      const response = await fetch(
        `/api/envelopes/${encodeURIComponent(envelopeId)}/signers/${encodeURIComponent(correctingSigner.id)}`,
        {
          body: JSON.stringify(next),
          headers: { "content-type": "application/json" },
          method: "PATCH",
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (response.ok) {
        window.location.reload();
        return;
      }

      setActionError(
        localizeEnvelopeError(
          payload?.error,
          "Não foi possível corrigir o signatário.",
        ),
      );
    } catch {
      setActionError("Não foi possível corrigir o signatário.");
    } finally {
      setIsCorrectingSigner(false);
    }
  }

  async function handleConfirmChangeReminders(intervalDays: number | null) {
    setActionError(null);
    setIsChangingReminders(true);

    try {
      const response = await fetch(`/api/envelopes/${envelopeId}/reminders`, {
        body: JSON.stringify({ reminderIntervalDays: intervalDays }),
        headers: { "content-type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (response.ok || response.status === 404 || response.status === 409) {
        window.location.reload();
        return;
      }

      setActionError(
        localizeEnvelopeError(
          payload?.error,
          "Não foi possível alterar os lembretes.",
        ),
      );
    } catch {
      setActionError("Não foi possível alterar os lembretes.");
    } finally {
      setIsChangingReminders(false);
    }
  }

  async function handleConfirmCopyDraft() {
    setActionError(null);
    setIsCopyingDraft(true);

    try {
      const response = await fetch(`/api/envelopes/${envelopeId}/copy`, {
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        id?: string;
      } | null;

      if (response.ok && typeof payload?.id === "string") {
        // A full page load so the new draft is fetched from the server.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/envelopes/${encodeURIComponent(payload.id)}`);
        return;
      }

      if (response.status === 404) {
        window.location.reload();
        return;
      }

      setActionError(
        localizeEnvelopeError(
          payload?.error,
          "Não foi possível copiar o envelope.",
        ),
      );
    } catch {
      setActionError("Não foi possível copiar o envelope.");
    } finally {
      setIsCopyingDraft(false);
    }
  }

  async function handleConfirmDeleteDraft() {
    setActionError(null);
    setIsDeletingDraft(true);

    try {
      const response = await fetch(`/api/envelopes/${envelopeId}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        redirectPath?: string;
      } | null;

      if (!response.ok) {
        setActionError(
          localizeEnvelopeError(
            payload?.error,
            "Não foi possível excluir o rascunho.",
          ),
        );
        return;
      }

      window.location.assign(payload?.redirectPath ?? "/dashboard");
    } finally {
      setIsDeletingDraft(false);
    }
  }

  async function handleConfirmDeleteFinished() {
    setActionError(null);
    setIsDeletingFinished(true);

    try {
      const response = await fetch(`/api/envelopes/${envelopeId}/deletion`, {
        body: JSON.stringify({ reason: deleteReason }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setActionError(
          localizeEnvelopeError(
            payload?.error,
            "Não foi possível agendar a exclusão do envelope.",
          ),
        );
        return;
      }

      // The page shows when it will go, and lets it be cancelled.
      window.location.reload();
    } catch {
      // The request may or may not have reached the server.
      setActionError(
        "Não foi possível acessar o servidor. Recarregue a página para conferir se a exclusão foi agendada.",
      );
    } finally {
      setIsDeletingFinished(false);
    }
  }

  async function handleConfirmCancelDeletion() {
    setActionError(null);
    setIsCancellingDeletion(true);

    try {
      const response = await fetch(`/api/envelopes/${envelopeId}/deletion`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setActionError(
          localizeEnvelopeError(
            payload?.error,
            "Não foi possível cancelar a exclusão.",
          ),
        );
        return;
      }

      window.location.reload();
    } catch {
      setActionError(
        "Não foi possível acessar o servidor. Recarregue a página para conferir se a exclusão foi cancelada.",
      );
    } finally {
      setIsCancellingDeletion(false);
    }
  }

  async function handleConfirmVoidEnvelope() {
    if (!hydrated || voidInFlight.current) return;
    voidInFlight.current = true;
    setActionError(null);
    setIsVoidingEnvelope(true);

    try {
      const response = await fetch(`/api/envelopes/${envelopeId}/void`, {
        body: JSON.stringify({ reason: voidReason }),
        headers: { "content-type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        redirectPath?: string;
      } | null;

      if (response.ok) {
        window.location.assign(
          payload?.redirectPath ??
            `/envelopes/${encodeURIComponent(envelopeId)}`,
        );
        return;
      }

      if (response.status === 404 || response.status === 409) {
        window.location.reload();
        return;
      }

      if (response.status >= 500) {
        setVoidOutcomeUnknown(true);
        setActionError(
          "Não foi possível confirmar o cancelamento. Recarregue a página para conferir a situação antes de tentar novamente.",
        );
        return;
      }
      voidInFlight.current = false;
      setActionError(
        localizeEnvelopeError(
          payload?.error,
          "Não foi possível cancelar o envelope.",
        ),
      );
    } catch {
      setVoidOutcomeUnknown(true);
      setActionError(
        "Não foi possível confirmar o cancelamento. Recarregue a página para conferir a situação antes de tentar novamente.",
      );
      return;
    } finally {
      setIsVoidingEnvelope(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="panel p-5 sm:p-8" data-animate="enter">
        <Link
          className="inline-flex items-center text-sm font-semibold text-(--secondary) transition hover:text-(--accent-ink)"
          href={
            isOwnEnvelope ? "/dashboard" : `/dashboard?view=${ownerListView}`
          }
        >
          {isOwnEnvelope
            ? "← Documentos"
            : ownerListView === "team"
              ? "← Envelopes da equipe"
              : "← Todos os envelopes"}
        </Link>

        <div className="mt-5 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-5">
            {documentUrl ? (
              <a
                aria-label={`Visualizar ${activeRecord.title} (abre em nova aba)`}
                className="hidden h-28 shrink-0 items-center justify-center rounded-2xl bg-(--surface) px-4 py-3 outline-none transition hover:bg-(--surface-strong) focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex"
                href={documentUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                <DocumentThumbnail
                  envelopeId={envelopeId}
                  title={activeRecord.title}
                />
              </a>
            ) : (
              <span className="hidden h-28 shrink-0 items-center justify-center rounded-2xl bg-(--surface) px-4 py-3 sm:flex">
                <DocumentThumbnail
                  envelopeId={envelopeId}
                  title={activeRecord.title}
                />
              </span>
            )}
            <div className="min-w-0 space-y-2.5">
              <h1
                className={`text-[clamp(1.5rem,3vw,1.875rem)] font-extrabold leading-tight tracking-[-0.03em] wrap-break-word ${
                  activeRecord.status === "voided"
                    ? "text-(--tertiary)"
                    : "text-(--fg)"
                }`}
              >
                {activeRecord.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span
                  className={`pill ${
                    isExpired
                      ? "pill-danger"
                      : statusPillClasses[activeRecord.status]
                  }`}
                >
                  {isExpired ? "Expirado" : statusLabelMap[activeRecord.status]}
                </span>
                <p className="text-sm text-(--secondary)">
                  Criado em{" "}
                  <LocalTime format="date" timestamp={activeRecord.createdAt} />
                </p>
                {ownerLabel ? (
                  <p className="text-sm text-(--secondary)">
                    Enviado por {ownerLabel}
                  </p>
                ) : null}
                {record.signatureTypeLabel ? (
                  <span className="pill pill-neutral">
                    {record.signatureTypeLabel}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap lg:justify-end">
            {documentUrl ? (
              <ShellButton href={documentUrl} inNewTab variant="secondary">
                <FileTextIcon
                  aria-hidden="true"
                  className="size-[1.125rem]"
                  strokeWidth={2.2}
                />
                Visualizar documento
              </ShellButton>
            ) : null}

            {isOwnEnvelope && activeRecord.status === "draft" ? (
              <>
                <ShellButton
                  onClick={() => setActiveModal("delete-draft")}
                  variant="secondary"
                >
                  Excluir rascunho
                </ShellButton>
                <ShellButton href={`/envelopes/${envelopeId}/prepare`}>
                  {record?.isTemplateDraft
                    ? "Continuar modelo"
                    : "Continuar edição"}
                </ShellButton>
              </>
            ) : null}

            {isOwnEnvelope && activeRecord.status === "sent" ? (
              <>
                <ShellButton
                  disabled={!hydrated || voidOutcomeUnknown}
                  onClick={() => {
                    setActionError(null);
                    setVoidReason("");
                    setActiveModal("void-envelope");
                  }}
                  variant="secondary"
                >
                  Cancelar envelope
                </ShellButton>
                {!isEmbedded ? (
                  <ShellButton
                    disabled={!activeSigner || reminderLimited}
                    loading={isSendingReminder}
                    onClick={handleSendReminder}
                  >
                    Enviar lembrete
                  </ShellButton>
                ) : null}
              </>
            ) : null}

            {activeRecord.status === "completed" ? (
              <>
                <ShellButton
                  disabled={!hydrated}
                  onClick={() => handleDownload("evidence")}
                  variant="secondary"
                >
                  Baixar certificado
                </ShellButton>
                <ShellButton
                  disabled={!hydrated}
                  onClick={() => handleDownload("signed")}
                >
                  <DownloadIcon
                    aria-hidden="true"
                    className="size-[1.125rem]"
                    strokeWidth={2.2}
                  />
                  Baixar PDF assinado
                </ShellButton>
              </>
            ) : null}

            {activeRecord.status === "declined" ||
            activeRecord.status === "voided" ? (
              <ShellButton
                onClick={() => handleDownload("evidence")}
                variant="secondary"
              >
                Baixar certificado
              </ShellButton>
            ) : null}

            {activeRecord.status !== "draft" ? (
              <>
                {isOwnEnvelope ? (
                  <ShellButton
                    onClick={() => {
                      setActionError(null);
                      setActiveModal("copy-draft");
                    }}
                    variant="secondary"
                  >
                    Copiar para novo rascunho
                  </ShellButton>
                ) : null}
                <ShellButton
                  onClick={() =>
                    // A file download from an API route, not a page navigation.
                    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                    window.location.assign(
                      `/api/envelopes/${encodeURIComponent(envelopeId)}/audit`,
                    )
                  }
                  variant="secondary"
                >
                  Exportar trilha de auditoria
                </ShellButton>
              </>
            ) : null}

            {canDeleteFinished && scheduledDeletion ? (
              <ShellButton
                onClick={() => {
                  setActionError(null);
                  setActiveModal("cancel-deletion");
                }}
                variant="secondary"
              >
                Cancelar exclusão
              </ShellButton>
            ) : null}

            {canDeleteFinished &&
            !scheduledDeletion &&
            (activeRecord.status === "completed" ||
              activeRecord.status === "declined" ||
              activeRecord.status === "voided") ? (
              <ShellButton
                onClick={() => {
                  setActionError(null);
                  setActiveModal("delete-finished");
                }}
                variant="secondary"
              >
                Excluir envelope
              </ShellButton>
            ) : null}
          </div>
        </div>

        <CompletionEmailPanel
          envelopeId={envelopeId}
          initialReceipts={completionEmailReceipts}
          recipients={[...record.signers, ...record.copyRecipients]}
        />

        {scheduledDeletion ? (
          <div
            className="mt-4 rounded-xl border border-(--border) bg-(--danger-soft) px-4 py-3 text-sm leading-6 text-(--fg)"
            role="status"
          >
            <p className="font-semibold">
              Exclusão agendada para{" "}
              <LocalTime
                format="date"
                timestamp={scheduledDeletion.deleteAfter}
              />
            </p>
            <p className="text-(--secondary)">
              {canDeleteFinished
                ? `Solicitado por ${scheduledDeletion.requestedByEmail}. Qualquer administrador pode cancelar até essa data.`
                : `Um administrador (${scheduledDeletion.requestedByEmail}) solicitou a exclusão. Baixe o PDF assinado e o certificado antes dessa data, caso precise guardá-los.`}
            </p>
            {scheduledDeletion.reason ? (
              <p className="text-(--secondary)">
                Motivo: {scheduledDeletion.reason}
              </p>
            ) : null}
          </div>
        ) : null}

        {reminderHelperText ? (
          <p className="mt-4 text-sm leading-6 text-(--secondary) lg:text-right">
            {reminderHelperText}
          </p>
        ) : null}

        {deadlineText ? (
          <div
            className={`mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
              isExpired ? "notice notice-danger" : "well px-5 py-3.5"
            }`}
          >
            <p
              className={
                isExpired ? undefined : "text-sm leading-6 text-(--secondary)"
              }
            >
              {deadlineText}
            </p>
            {isOwnEnvelope ? (
              <button
                className="btn-quiet shrink-0"
                onClick={() => {
                  setActionError(null);
                  setActiveModal("change-deadline");
                }}
                type="button"
              >
                {isExpired ? "Definir novo prazo" : "Alterar prazo"}
              </button>
            ) : null}
          </div>
        ) : null}

        {deadline ? (
          <div className="well mt-3 flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-6 text-(--secondary)">
              {remindersText}
            </p>
            {canChangeReminders ? (
              <button
                className="btn-quiet shrink-0"
                onClick={() => {
                  setActionError(null);
                  setActiveModal("change-reminders");
                }}
                type="button"
              >
                Alterar lembretes
              </button>
            ) : null}
          </div>
        ) : null}

        {savedTemplateName ? (
          <div
            className={`notice notice-success flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between ${
              deadlineText || deadline ? "mt-3" : "mt-5"
            }`}
            role="status"
          >
            <p>Salvo como modelo &ldquo;{savedTemplateName}&rdquo;.</p>
            <Link
              className="shrink-0 underline underline-offset-4"
              href="/templates"
            >
              Ver modelos
            </Link>
          </div>
        ) : isOwnEnvelope && activeRecord.signers.length > 0 ? (
          <div
            className={`well flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
              deadlineText || deadline ? "mt-3" : "mt-5"
            }`}
          >
            <p className="text-sm leading-6 text-(--secondary)">
              Envia este tipo de documento com frequência? Salve os campos e a
              ordem de assinatura em um modelo.
            </p>
            <button
              className="btn-quiet shrink-0"
              onClick={() => {
                setActionError(null);
                setActiveModal("save-template");
              }}
              type="button"
            >
              Salvar como modelo
            </button>
          </div>
        ) : null}

        {actionError ? (
          <div className="notice notice-danger mt-5" role="alert">
            {actionError}
          </div>
        ) : null}
      </section>

      {record && <EnvelopeFieldPreview record={record} />}

      <section
        className="grid gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]"
        data-animate="enter"
        data-animate-delay="1"
      >
        <article className="panel p-5 sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-(--fg)">Signatários</h2>
            <span className="pill pill-neutral">
              {activeRecord.signers.length} no total
            </span>
          </div>

          <ol className="mt-4 space-y-3">
            {activeRecord.signers.map((signer, index) => {
              const palette =
                signer.color && signer.tint
                  ? { color: signer.color, tint: signer.tint }
                  : getSignerPalette(index);
              const StatusIcon = signerStatusIcons[signer.status];
              // A corrected identity must not inherit the previous recipient’s delivery badge.
              const original = record?.signers.find(
                (item) => item.id === signer.id,
              );
              const canSeeWhatsApp =
                isOwnEnvelope &&
                original?.email === signer.email &&
                original?.name === signer.name;
              const whatsapp = canSeeWhatsApp
                ? whatsappHistory.find((item) => item.signerId === signer.id)
                : undefined;
              const legacyStatus = canSeeWhatsApp
                ? whatsappStatuses.find((item) => item.signerId === signer.id)
                : undefined;

              return (
                <li className="well p-4" key={signer.id}>
                  <div className="flex items-start gap-3.5">
                    <span
                      aria-hidden="true"
                      className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold"
                      style={{
                        backgroundColor: palette.tint,
                        color: palette.color,
                      }}
                    >
                      {signsAtTheSameTime ? stepOf(signer) : signer.order}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <p className="truncate text-[0.9375rem] font-bold text-(--fg)">
                            {signer.name}
                          </p>
                          <p className="truncate text-sm text-(--secondary)">
                            {record?.isTemplateDraft
                              ? "Função do modelo"
                              : signer.email}
                          </p>
                          {whatsapp || legacyStatus ? (
                            <WhatsAppDeliveryHistory
                              history={whatsapp}
                              legacyStatus={legacyStatus}
                            />
                          ) : null}
                        </div>

                        <div className="flex items-center gap-2 sm:flex-col sm:items-end sm:gap-1.5">
                          <span
                            className={`pill ${signerStatusPillClasses[signer.status]}`}
                          >
                            <StatusIcon
                              aria-hidden="true"
                              className="size-3.5"
                              strokeWidth={2.6}
                            />
                            {signer.role === "approver" &&
                            signer.status === "signed"
                              ? "Aprovado"
                              : signer.role === "approver" &&
                                  signer.status === "declined"
                                ? "Rejeitado"
                                : signerStatusLabelMap[signer.status]}
                          </span>
                          {signer.statusDetail ? (
                            <p className="text-xs text-(--tertiary)">
                              {signer.statusDetail.label}
                              {signer.statusDetail.timestamp !== undefined ? (
                                <>
                                  {" "}
                                  <LocalTime
                                    format="shortDate"
                                    timestamp={signer.statusDetail.timestamp}
                                  />
                                </>
                              ) : null}
                            </p>
                          ) : null}
                          {isOwnEnvelope &&
                          activeRecord.status === "sent" &&
                          !record.part11 &&
                          (signer.status === "waiting" ||
                            signer.status === "pending") ? (
                            <button
                              className="btn-quiet inline-flex items-center gap-1.5"
                              onClick={() => {
                                setActionError(null);
                                setCorrectingSigner(signer);
                                setActiveModal("correct-signer");
                              }}
                              type="button"
                            >
                              <PencilIcon
                                aria-hidden="true"
                                className="size-3.5"
                                strokeWidth={2.4}
                              />
                              Corrigir
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <p className="mt-2 text-sm leading-6 text-(--secondary)">
                        {signer.metaLabel}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          {record.copyRecipients && record.copyRecipients.length > 0 ? (
            <div className="mt-6">
              <h3 className="text-[0.9375rem] font-extrabold text-(--fg)">
                Destinatários de cópia
              </h3>
              <p className="mt-1 text-sm leading-6 text-(--secondary)">
                {describeCopyRecipientDelivery(activeRecord.status)}
              </p>
              <ul className="mt-3 space-y-2">
                {record.copyRecipients.map((recipient) => (
                  <li className="well px-4 py-3" key={recipient.id}>
                    <p className="truncate text-[0.9375rem] font-bold text-(--fg)">
                      {recipient.name}
                    </p>
                    <p className="truncate text-sm text-(--secondary)">
                      {recipient.email}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </article>

        <article className="panel p-5 sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-(--fg)">
              Linha do tempo
            </h2>
            <span className="pill pill-neutral">
              {formatBrCount(activeRecord.timeline.length, "evento", "eventos")}
            </span>
          </div>

          <ol className="mt-5 space-y-5">
            {activeRecord.timeline.map((event, index) => (
              <li className="relative pl-7" key={event.id}>
                <span
                  aria-hidden="true"
                  className={`absolute left-0 top-1.5 size-3 rounded-full ring-4 ring-white ${timelineToneClasses[event.tone]}`}
                />
                {index < activeRecord.timeline.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-[5.5px] top-5 h-[calc(100%+0.5rem)] w-px bg-(--border)"
                  />
                ) : null}
                <p className="text-[0.8125rem] font-semibold text-(--tertiary)">
                  <LocalTime
                    format="shortDateTime"
                    timestamp={event.timestamp}
                  />
                </p>
                <p className="mt-0.5 text-sm leading-6 text-(--fg)">
                  {event.deadlineAt === undefined ? (
                    event.description
                  ) : (
                    <>
                      Prazo definido para{" "}
                      <LocalTime timestamp={event.deadlineAt} />
                    </>
                  )}
                </p>
              </li>
            ))}
          </ol>
        </article>
      </section>

      {activeModal === "change-deadline" ? (
        <DeadlineDialog
          delivery={record.delivery}
          errorMessage={actionError}
          expired={isExpired}
          onCancel={() => setActiveModal(null)}
          onConfirm={handleConfirmChangeDeadline}
          processing={isChangingDeadline}
        />
      ) : null}

      {activeModal === "change-reminders" && canChangeReminders ? (
        <RemindersDialog
          errorMessage={actionError}
          initialIntervalDays={reminderIntervalDays}
          onCancel={() => setActiveModal(null)}
          onConfirm={handleConfirmChangeReminders}
          processing={isChangingReminders}
        />
      ) : null}

      {activeModal === "copy-draft" ? (
        <CopyDraftDialog
          errorMessage={actionError}
          onCancel={() => setActiveModal(null)}
          onConfirm={handleConfirmCopyDraft}
          processing={isCopyingDraft}
        />
      ) : null}

      {activeModal === "correct-signer" && correctingSigner ? (
        <CorrectSignerDialog
          email={correctingSigner.email}
          errorMessage={actionError}
          name={correctingSigner.name}
          whatsappSaved={whatsappPermissions?.recipients[correctingSigner.id]}
          whatsappEnabled={Boolean(
            whatsappPermissions?.enabled &&
            (correctingSigner.role === "signer" ||
              whatsappPermissions.approvalAvailable),
          )}
          onCancel={() => {
            setActiveModal(null);
            setCorrectingSigner(null);
          }}
          onConfirm={handleConfirmCorrectSigner}
          processing={isCorrectingSigner}
        />
      ) : null}

      {activeModal === "save-template" ? (
        <SaveTemplateDialog
          envelopeId={envelopeId}
          initialName={activeRecord.title}
          onCancel={() => setActiveModal(null)}
          onSaved={(templateName) => {
            setActiveModal(null);
            setSavedTemplateName(templateName);
          }}
          signers={[...activeRecord.signers]
            .sort((left, right) => left.order - right.order)
            .map((signer) => ({
              id: signer.id,
              name: signer.name,
              role: signer.role,
            }))}
        />
      ) : null}

      {activeModal === "delete-draft" ? (
        <ConfirmationDialog
          confirmLabel="Excluir rascunho"
          description={[
            "Este rascunho ainda não foi enviado.",
            "A exclusão remove permanentemente o rascunho e seus campos.",
          ]}
          errorMessage={actionError}
          onCancel={() => setActiveModal(null)}
          onConfirm={handleConfirmDeleteDraft}
          processing={isDeletingDraft}
          title="Excluir este rascunho?"
        />
      ) : null}

      {activeModal === "delete-finished" ? (
        <ConfirmationDialog
          confirmDisabled={record.part11 && deleteReason.trim().length === 0}
          confirmLabel="Agendar exclusão"
          description={[
            "O envelope, seu PDF assinado, seu certificado e sua trilha de auditoria serão excluídos permanentemente em 14 dias. Os links de download enviados aos signatários deixarão de funcionar.",
            ...(isOwnEnvelope
              ? []
              : [
                  "O remetente receberá agora um e-mail com um link para baixar o que precisar guardar.",
                ]),
            "Até essa data, qualquer administrador pode cancelar. O registro de auditoria da instalação guarda a solicitação e a exclusão com os resumos criptográficos do documento.",
          ]}
          errorMessage={actionError}
          onCancel={() => setActiveModal(null)}
          onConfirm={handleConfirmDeleteFinished}
          processing={isDeletingFinished}
          title="Agendar a exclusão deste envelope?"
        >
          <label className="grid gap-2 text-sm">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              {record.part11 ? "Motivo (obrigatório)" : "Motivo (opcional)"}
            </span>
            <Textarea
              disabled={isDeletingFinished}
              maxLength={1000}
              onChange={(event) => setDeleteReason(event.target.value)}
              rows={3}
              value={deleteReason}
            />
            <span className="text-xs leading-5 text-(--tertiary)">
              Registrado no log de auditoria da instalação.
            </span>
          </label>
        </ConfirmationDialog>
      ) : null}

      {activeModal === "cancel-deletion" ? (
        <ConfirmationDialog
          confirmLabel="Cancelar exclusão"
          description={[
            "O envelope permanecerá como está e não será excluído.",
            ...(isOwnEnvelope
              ? []
              : [
                  "Se o remetente foi notificado da exclusão, receberá uma notificação do cancelamento.",
                ]),
          ]}
          errorMessage={actionError}
          onCancel={() => setActiveModal(null)}
          onConfirm={handleConfirmCancelDeletion}
          processing={isCancellingDeletion}
          title="Cancelar esta exclusão?"
        />
      ) : null}

      {activeModal === "void-envelope" ? (
        <ConfirmationDialog
          confirmLabel="Cancelar envelope"
          description={[
            "Isso cancelará o processo de assinatura.",
            "Os signatários que receberam o envelope, inclusive os que já assinaram, serão notificados do cancelamento.",
            "Esta ação não pode ser desfeita.",
          ]}
          confirmDisabled={
            !hydrated ||
            voidOutcomeUnknown ||
            (record.part11 && voidReason.trim().length === 0)
          }
          errorMessage={actionError}
          onCancel={() => setActiveModal(null)}
          onConfirm={handleConfirmVoidEnvelope}
          processing={isVoidingEnvelope}
          title="Cancelar este envelope?"
        >
          <label className="grid gap-2 text-sm">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              {record.part11 ? "Motivo (obrigatório)" : "Motivo (opcional)"}
            </span>
            <Textarea
              disabled={isVoidingEnvelope}
              maxLength={1000}
              onChange={(event) => setVoidReason(event.target.value)}
              rows={3}
              value={voidReason}
            />
            <span className="text-xs leading-5 text-(--tertiary)">
              Registrado na trilha de auditoria do envelope.
            </span>
          </label>
        </ConfirmationDialog>
      ) : null}
    </div>
  );
}

type CopyDraftDialogProps = {
  errorMessage?: string | null;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
  processing?: boolean;
};

function CopyDraftDialog({
  errorMessage,
  onCancel,
  onConfirm,
  processing = false,
}: CopyDraftDialogProps) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !processing) {
          onCancel();
        }
      }}
    >
      <DialogContent className="max-w-md sm:p-8" showCloseButton={false}>
        <div className="space-y-4">
          <DialogHeader className="space-y-3">
            <DialogTitle>Copiar para novo rascunho</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2 text-sm leading-6 text-(--secondary)">
                <p>
                  Cria um rascunho com o mesmo documento, participantes e
                  campos. Nenhuma resposta preenchida será copiada.
                </p>
                <p>
                  Os códigos de acesso não são copiados: são armazenados como
                  hashes. Você pode definir novos códigos antes do envio.
                </p>
                <p>
                  Nenhum e-mail será enviado e este envelope permanecerá
                  inalterado.
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>

          {errorMessage ? (
            <div className="notice notice-danger" role="alert">
              <p>{errorMessage}</p>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <ShellButton
              disabled={processing}
              onClick={onCancel}
              variant="secondary"
            >
              Cancelar
            </ShellButton>
            <ShellButton loading={processing} onClick={onConfirm}>
              {processing ? "Copiando..." : "Copiar para novo rascunho"}
            </ShellButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type DeadlineDialogProps = {
  delivery?: "email" | "embedded";
  errorMessage?: string | null;
  expired: boolean;
  onCancel: () => void;
  onConfirm: (expiresInDays: number) => void | Promise<void>;
  processing?: boolean;
};

function DeadlineDialog({
  delivery,
  errorMessage,
  expired,
  onCancel,
  onConfirm,
  processing = false,
}: DeadlineDialogProps) {
  const [days, setDays] = useState<number>(DEFAULT_ENVELOPE_DEADLINE_DAYS);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !processing) {
          onCancel();
        }
      }}
    >
      <DialogContent className="max-w-md sm:p-8" showCloseButton={false}>
        <div className="space-y-4">
          <DialogHeader className="space-y-3">
            <DialogTitle>
              {expired ? "Definir novo prazo" : "Alterar prazo"}
            </DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2 text-sm leading-6 text-(--secondary)">
                <p>{describeDeadlineDialogNote({ delivery, expired })}</p>
              </div>
            </DialogDescription>
          </DialogHeader>

          <label className="grid gap-1.5">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              Prazo para assinatura
            </span>
            <select
              autoFocus
              className="field-input"
              disabled={processing}
              onChange={(event) => setDays(Number(event.target.value))}
              value={days}
            >
              {ENVELOPE_DEADLINE_DAY_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {formatBrCount(option, "dia", "dias")} a partir de agora
                </option>
              ))}
            </select>
          </label>

          {errorMessage ? (
            <div className="notice notice-danger" role="alert">
              <p>{errorMessage}</p>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <ShellButton
              disabled={processing}
              onClick={onCancel}
              variant="secondary"
            >
              Cancelar
            </ShellButton>
            <ShellButton loading={processing} onClick={() => onConfirm(days)}>
              {processing ? "Salvando..." : "Salvar prazo"}
            </ShellButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type RemindersDialogProps = {
  errorMessage?: string | null;
  initialIntervalDays: number | null;
  onCancel: () => void;
  onConfirm: (intervalDays: number | null) => void | Promise<void>;
  processing?: boolean;
};

function RemindersDialog({
  errorMessage,
  initialIntervalDays,
  onCancel,
  onConfirm,
  processing = false,
}: RemindersDialogProps) {
  const [intervalDays, setIntervalDays] = useState<number | null>(
    initialIntervalDays,
  );
  // An interval set some other way than these choices is still offered.
  const options = [
    ...new Set([
      ...ENVELOPE_REMINDER_DAY_OPTIONS,
      ...(initialIntervalDays === null ? [] : [initialIntervalDays]),
    ]),
  ].sort((left, right) => left - right);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !processing) {
          onCancel();
        }
      }}
    >
      <DialogContent className="max-w-md sm:p-8" showCloseButton={false}>
        <div className="space-y-4">
          <DialogHeader className="space-y-3">
            <DialogTitle>Lembretes automáticos</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2 text-sm leading-6 text-(--secondary)">
                <p>
                  Um lembrete é enviado ao signatário da etapa atual após esse
                  intervalo sem contato. Os lembretes param quando todos assinam
                  ou o prazo termina.
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>

          <label className="grid gap-1.5">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              Enviar um lembrete
            </span>
            <select
              autoFocus
              className="field-input"
              disabled={processing}
              onChange={(event) =>
                setIntervalDays(
                  event.target.value === "off"
                    ? null
                    : Number(event.target.value),
                )
              }
              value={intervalDays ?? "off"}
            >
              <option value="off">{formatBrReminderInterval(null)}</option>
              {options.map((option) => (
                <option key={option} value={option}>
                  {formatBrReminderInterval(option)}
                </option>
              ))}
            </select>
          </label>

          {errorMessage ? (
            <div className="notice notice-danger" role="alert">
              <p>{errorMessage}</p>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <ShellButton
              disabled={processing}
              onClick={onCancel}
              variant="secondary"
            >
              Cancelar
            </ShellButton>
            <ShellButton
              loading={processing}
              onClick={() => onConfirm(intervalDays)}
            >
              {processing ? "Salvando..." : "Salvar lembretes"}
            </ShellButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type CorrectSignerDialogProps = {
  email: string;
  errorMessage?: string | null;
  name: string;
  onCancel: () => void;
  onConfirm: (
    next: { email: string; name: string } & DraftWhatsAppEdit,
  ) => void | Promise<void>;
  whatsappSaved?: { maskedPhone: string | null; optedIn: boolean };
  whatsappEnabled?: boolean;
  processing?: boolean;
};

function CorrectSignerDialog({
  email,
  errorMessage,
  name,
  onCancel,
  onConfirm,
  processing = false,
  whatsappSaved,
  whatsappEnabled = false,
}: CorrectSignerDialogProps) {
  const [nextName, setNextName] = useState(name);
  const [nextEmail, setNextEmail] = useState(email);
  const [phone, setPhone] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [removePermission, setRemovePermission] = useState(false);
  const identityChanged =
    nextName !== name || nextEmail.toLowerCase() !== email.toLowerCase();
  const invalidPermission =
    confirmed && !normalizeBrazilianWhatsAppPhone(phone);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !processing) {
          onCancel();
        }
      }}
    >
      <DialogContent className="max-w-md sm:p-8" showCloseButton={false}>
        <div className="space-y-4">
          <DialogHeader className="space-y-3">
            <DialogTitle>Corrigir signatário</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2 text-sm leading-6 text-(--secondary)">
                <p>
                  O link de assinatura já enviado a esta pessoa deixará de
                  funcionar. Se for sua vez, um novo convite será enviado ao
                  endereço corrigido.
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>

          <label className="grid gap-1.5">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              Nome
            </span>
            <input
              autoFocus
              className="field-input"
              disabled={processing}
              onChange={(event) => setNextName(event.target.value)}
              value={nextName}
            />
          </label>

          <label className="grid gap-1.5">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              E-mail
            </span>
            <input
              className="field-input"
              disabled={processing}
              onChange={(event) => setNextEmail(event.target.value)}
              type="email"
              value={nextEmail}
            />
          </label>

          {whatsappSaved?.maskedPhone ? (
            <p className="text-xs text-(--secondary)">
              WhatsApp salvo: {whatsappSaved.maskedPhone}
              {identityChanged
                ? " — a alteração revoga a permissão anterior."
                : ""}
            </p>
          ) : null}
          {whatsappSaved && !identityChanged ? (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={removePermission}
                disabled={processing}
                onChange={(event) => {
                  setRemovePermission(event.target.checked);
                  setConfirmed(false);
                }}
              />
              Remover celular e permissão de WhatsApp
            </label>
          ) : null}
          {whatsappEnabled && !removePermission ? (
            <div className="space-y-2">
              <label className="grid gap-1">
                <span className="text-sm font-semibold">
                  Celular com DDD (novo convite)
                </span>
                <input
                  className="field-input"
                  type="tel"
                  autoComplete="off"
                  maxLength={64}
                  disabled={processing}
                  placeholder="+55 11 91234-5678"
                  value={phone}
                  onChange={(event) => {
                    setPhone(event.target.value);
                    setConfirmed(false);
                  }}
                />
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={processing}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                Confirmo que o destinatário autorizou receber este convite
                também por WhatsApp.
              </label>
              {invalidPermission ? (
                <p role="alert" className="text-xs text-(--danger)">
                  Informe um celular válido com +55 e DDD.
                </p>
              ) : null}
            </div>
          ) : null}

          {errorMessage ? (
            <div className="notice notice-danger" role="alert">
              <p>{errorMessage}</p>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <ShellButton
              disabled={processing}
              onClick={onCancel}
              variant="secondary"
            >
              Cancelar
            </ShellButton>
            <ShellButton
              loading={processing}
              disabled={invalidPermission}
              onClick={() =>
                onConfirm({
                  email: nextEmail,
                  name: nextName,
                  ...(removePermission
                    ? { whatsappPhone: null, whatsappOptIn: null }
                    : confirmed
                      ? {
                          whatsappPhone: phone,
                          whatsappOptIn: {
                            confirmed: true,
                            source: "sender_attestation",
                          },
                        }
                      : {}),
                })
              }
            >
              {processing ? "Salvando..." : "Salvar"}
            </ShellButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type ConfirmationDialogProps = {
  children?: ReactNode;
  confirmDisabled?: boolean;
  confirmLabel: string;
  description: readonly string[];
  errorMessage?: string | null;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
  processing?: boolean;
  title: string;
};

function ConfirmationDialog({
  children,
  confirmDisabled = false,
  confirmLabel,
  description,
  errorMessage,
  onCancel,
  onConfirm,
  processing = false,
  title,
}: ConfirmationDialogProps) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !processing) {
          onCancel();
        }
      }}
    >
      <DialogContent className="max-w-md sm:p-8" showCloseButton={false}>
        <div className="space-y-4">
          <DialogHeader className="space-y-3">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2 text-sm leading-6 text-(--secondary)">
                {description.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </DialogDescription>
          </DialogHeader>

          {children}

          {errorMessage ? (
            <div className="notice notice-danger" role="alert">
              <p>{errorMessage}</p>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <ShellButton
              disabled={processing}
              onClick={onCancel}
              variant="secondary"
            >
              Cancelar
            </ShellButton>
            <ShellButton
              disabled={confirmDisabled}
              loading={processing}
              onClick={onConfirm}
              variant="danger"
            >
              {processing ? `${confirmLabel}...` : confirmLabel}
            </ShellButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
