"use client";
import { useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import {
  ChevronDown,
  RefreshCw,
  MessageCircle,
  Check,
  CheckCheck,
  Clock,
  AlertCircle,
} from "lucide-react";
import { LocalTime } from "@/components/shared/local-time";
import { Button } from "@/components/ui/button";
import {
  WHATSAPP_STATUS_LABELS,
  WHATSAPP_PURPOSE_LABELS,
  type WhatsAppRecipientHistory,
  type WhatsAppStatusView,
} from "@/lib/whatsapp-status-view";

const statusIcons = {
  accepted: Clock,
  sent: Check,
  delivered: CheckCheck,
  read: CheckCheck,
  failed: AlertCircle,
  unknown: Clock,
};
function ReceiptTimes({ attempt }: { attempt: WhatsAppStatusView }) {
  return (
    <dl className="grid gap-1 text-xs text-(--secondary)">
      {attempt.sentAt !== null ? (
        <div className="flex flex-wrap gap-x-2">
          <dt>Enviado</dt>
          <dd>
            <LocalTime timestamp={attempt.sentAt} />
          </dd>
        </div>
      ) : null}
      {attempt.deliveredAt !== null ? (
        <div className="flex flex-wrap gap-x-2">
          <dt>Entregue</dt>
          <dd>
            <LocalTime timestamp={attempt.deliveredAt} />
          </dd>
        </div>
      ) : null}
      {attempt.readAt !== null ? (
        <div className="flex flex-wrap gap-x-2">
          <dt>Lido</dt>
          <dd>
            <LocalTime timestamp={attempt.readAt} />
          </dd>
        </div>
      ) : null}
      {attempt.failedAt !== null ? (
        <div className="flex flex-wrap gap-x-2">
          <dt>Falha registrada</dt>
          <dd>
            <LocalTime timestamp={attempt.failedAt} />
          </dd>
        </div>
      ) : null}
    </dl>
  );
}
export function WhatsAppDeliveryHistory({
  history,
  legacyStatus,
}: {
  history?: WhatsAppRecipientHistory;
  legacyStatus?: WhatsAppStatusView;
}) {
  const [expanded, setExpanded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const hydrated = useHydrated();
  const latest = history?.attempts[0] ?? legacyStatus;
  if (!latest) return null;
  const Icon = statusIcons[latest.status];
  return (
    <section
      className="mt-3 rounded-xl border border-(--border) bg-(--paper) p-3"
      aria-label="Entrega por WhatsApp"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-(--fg)">
          <MessageCircle className="size-4" aria-hidden="true" />
          WhatsApp
        </p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!hydrated || refreshing}
          aria-busy={refreshing}
          aria-label="Atualizar status do WhatsApp"
          onClick={() => {
            setRefreshing(true);
            window.location.reload();
          }}
        >
          <RefreshCw
            aria-hidden="true"
            className={
              refreshing ? "size-4 motion-safe:animate-spin" : "size-4"
            }
          />
          {refreshing ? "Atualizando…" : "Atualizar"}
        </Button>
      </div>
      <div
        className="mt-1 grid gap-1.5"
        aria-live="polite"
        aria-busy={refreshing}
      >
        <p className="flex items-center gap-1.5 text-sm font-medium text-(--fg)">
          <Icon className="size-4" aria-hidden="true" />
          {WHATSAPP_STATUS_LABELS[latest.status]}
        </p>
        <p className="text-xs text-(--secondary)">
          Última tentativa em <LocalTime timestamp={latest.attemptedAt} />
        </p>
        <ReceiptTimes attempt={latest} />
        {latest.status === "unknown" ? (
          <p className="text-xs text-(--secondary)">
            O serviço ainda não confirmou o resultado. Não reenvie
            automaticamente.
          </p>
        ) : null}
      </div>
      {history && history.attempts.length > 0 ? (
        <details
          open={expanded}
          onToggle={(event) => setExpanded(event.currentTarget.open)}
          className="mt-3 border-t border-(--border) pt-2"
        >
          <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-(--fg)">
            Histórico de tentativas{" "}
            <ChevronDown
              aria-hidden="true"
              className={expanded ? "size-4 rotate-180" : "size-4"}
            />
          </summary>
          <ol className="grid gap-2">
            {history.attempts.map((attempt, index) => (
              <li key={index} className="rounded-lg bg-(--surface) p-2.5">
                <p className="text-xs font-semibold text-(--fg)">
                  {WHATSAPP_PURPOSE_LABELS[attempt.purpose]} ·{" "}
                  {WHATSAPP_STATUS_LABELS[attempt.status]}
                </p>
                <p className="my-1 text-xs text-(--secondary)">
                  <LocalTime timestamp={attempt.attemptedAt} />
                </p>
                <ReceiptTimes attempt={attempt} />
              </li>
            ))}
          </ol>
          {history.hasMore ? (
            <p className="mt-2 text-xs text-(--secondary)">
              Mostrando as 10 tentativas mais recentes.
            </p>
          ) : null}
        </details>
      ) : null}
      <p className="mt-2 text-xs leading-5 text-(--secondary)">
        Entrega e leitura não comprovam identidade, consentimento ou assinatura.
        O e-mail continua sendo o canal principal.
      </p>
    </section>
  );
}
