"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Activity, ArrowDown, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { LocalTime } from "@/components/shared/local-time";
import { Button } from "@/components/ui/button";
import type { ActivityFilter, ActivityPage } from "@/lib/activity";
import {
  activityDay,
  activityDayLabel,
  activityLabels,
  activitySentence,
} from "@/lib/activity-display";

const empty: ActivityPage = { items: [], nextCursor: null };
const filters = Object.keys(activityLabels) as ActivityFilter[];

function subscribe(listener: () => void) {
  window.addEventListener("focus", listener);
  return () => window.removeEventListener("focus", listener);
}
function browserZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
function serverZone() {
  return "UTC";
}

export function ActivityShell({
  initialPage,
  initialError,
}: {
  initialPage: ActivityPage;
  initialError: boolean;
}) {
  const [page, setPage] = useState(initialPage);
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const active = useRef<AbortController | null>(null);
  const zone = useSyncExternalStore(subscribe, browserZone, serverZone);

  const load = useCallback(
    async (selected: ActivityFilter, cursor?: string) => {
      active.current?.abort();
      const controller = new AbortController();
      active.current = controller;
      setBusy(true);
      setError(false);
      const params = new URLSearchParams({ filter: selected });
      if (cursor) params.set("cursor", cursor);
      try {
        const response = await fetch(`/api/activity?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("activity");
        const next = (await response.json()) as ActivityPage;
        if (controller.signal.aborted) return;
        setPage((current) =>
          cursor
            ? {
                items: [
                  ...current.items,
                  ...next.items.filter(
                    (item) =>
                      !current.items.some(
                        (previous) => previous.id === item.id,
                      ),
                  ),
                ],
                nextCursor: next.nextCursor,
              }
            : next,
        );
        setExpanded(Boolean(cursor));
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (active.current === controller) {
          active.current = null;
          setBusy(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    // Refresh replaces both first page and cursor, never skips unseen events.
    // Pause when reviewing older events instead of moving rows mid-read.
    const refresh = () => {
      if (
        !expanded &&
        !active.current &&
        document.visibilityState === "visible"
      )
        void load(filter);
    };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [expanded, filter, load]);
  useEffect(() => () => active.current?.abort(), []);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Atividade"
        description="Acompanhe os acontecimentos nos seus próprios envelopes."
        action={
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void load(filter)}
          >
            <RefreshCw aria-hidden="true" /> Atualizar
          </Button>
        }
      />
      <section
        className="panel space-y-4 p-4 sm:p-6"
        aria-label="Histórico de atividade"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            Filtrar atividade
            <select
              className="field-input max-w-64"
              value={filter}
              onChange={(event) => {
                const selected = event.target.value as ActivityFilter;
                setFilter(selected);
                setPage(empty);
                setExpanded(false);
                void load(selected);
              }}
            >
              {filters.map((value) => (
                <option key={value} value={value}>
                  {activityLabels[value]}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-(--secondary)">
            {expanded
              ? "Atualização automática pausada ao consultar eventos anteriores."
              : "Atualização automática a cada 30 segundos."}
          </p>
        </div>
        {error ? (
          <div
            role="alert"
            className="notice notice-danger flex flex-wrap items-center justify-between gap-3"
          >
            Não foi possível carregar a atividade.
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void load(filter)}
            >
              Tentar novamente
            </Button>
          </div>
        ) : null}
        <div aria-busy={busy}>
          {page.items.length === 0 && !error ? (
            <p role="status" className="py-10 text-center text-(--secondary)">
              {busy ? "Carregando atividade…" : "Nenhuma atividade encontrada."}
            </p>
          ) : null}
          {page.items.map((item, index) => {
            const previous = page.items[index - 1];
            const firstOfDay =
              !previous ||
              activityDay(previous.at, zone) !== activityDay(item.at, zone);
            return (
              <div key={item.id}>
                {firstOfDay ? (
                  <h2 className="pb-2 pt-5 text-sm font-bold capitalize text-(--secondary)">
                    {activityDayLabel(item.at, zone)}
                  </h2>
                ) : null}
                <Link
                  href={`/envelopes/${encodeURIComponent(item.envelopeId)}`}
                  className="well mb-2 flex items-start gap-3 p-4 hover:ring-1 hover:ring-(--border)"
                >
                  <span className="rounded-xl bg-(--surface-strong) p-2 text-(--secondary)">
                    <Activity size={19} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 break-words">
                    <p className="font-semibold">{activitySentence(item)}</p>
                    {item.reason ? (
                      <p className="mt-1 text-sm text-(--secondary)">
                        {item.reason}
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs text-(--secondary)">
                      <LocalTime timestamp={item.at} format="shortDateTime" />
                    </p>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
        {page.nextCursor ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void load(filter, page.nextCursor ?? undefined)}
          >
            <ArrowDown aria-hidden="true" />{" "}
            {busy ? "Carregando…" : "Mostrar anteriores"}
          </Button>
        ) : null}
      </section>
    </div>
  );
}
