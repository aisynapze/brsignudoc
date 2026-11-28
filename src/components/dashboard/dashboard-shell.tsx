"use client";

import Link from "next/link";
import type { DocumentsOverview } from "@/lib/activity";
import { PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import {
  selectableDashboardIds,
  type BulkOutcome,
  type BulkAction,
} from "@/lib/dashboard-bulk";
import { DashboardBulkBar } from "./dashboard-bulk-bar";
import { Button } from "@/components/ui/button";

import type { DashboardEnvelopeListItem } from "@/lib/envelopes";
import {
  DashboardDocumentsHeader,
  DashboardDocumentsPanel,
  dashboardStatusFilterMap,
  dashboardViewHref,
  type DashboardFilter,
  type DashboardPagination,
  type DashboardShellState,
  type DashboardView,
} from "@/components/dashboard/dashboard-documents-surface";
import { DocumentThumbnail } from "@/components/shared/document-thumbnail";
import { ShellButton } from "@/components/shared/form-shell";

type DashboardShellProps = {
  envelopes?: readonly DashboardEnvelopeListItem[];
  overview?: DocumentsOverview;
  initialFilter?: DashboardFilter;
  /** The search the page was loaded with, run on the server. */
  initialSearch?: string;
  initialState?: DashboardShellState;
  pagination?: DashboardPagination;
  /** Whose envelopes are listed, when there is a choice. */
  view?: DashboardView;
  /** The views this person can choose from. */
  views?: readonly DashboardView[];
};

export function DashboardShell({
  envelopes: providedEnvelopes,
  overview,
  initialFilter = "All",
  initialSearch = "",
  initialState = "default",
  pagination,
  view,
  views,
}: DashboardShellProps) {
  const hydrated = useHydrated();
  const [removed, setRemoved] = useState<string[]>([]);
  const [uncertain, setUncertain] = useState<string[]>([]);
  const [searchValue, setSearchValue] = useState(initialSearch);
  const [selectedFilter, setSelectedFilter] =
    useState<DashboardFilter>(initialFilter);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        !bulkBusy &&
        !document.querySelector('[role="dialog"]')
      ) {
        setSelectedIds([]);
        setSelecting(false);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [bulkBusy]);
  useEffect(() => {
    if (!bulkBusy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [bulkBusy]);

  const envelopes =
    initialState === "empty"
      ? ([] as readonly DashboardEnvelopeListItem[])
      : (providedEnvelopes ?? []).filter((row) => !removed.includes(row.id));
  const normalizedSearchValue = searchValue.trim().toLowerCase();
  const filteredEnvelopes = envelopes.filter((envelope) => {
    const matchesFilter =
      selectedFilter === "All"
        ? true
        : envelope.status === dashboardStatusFilterMap[selectedFilter];
    const matchesSearch =
      normalizedSearchValue.length === 0 ||
      envelope.title.toLowerCase().includes(normalizedSearchValue) ||
      (envelope.senderLabel?.toLowerCase().includes(normalizedSearchValue) ??
        false) ||
      envelope.searchableEmails.some((email) =>
        email.toLowerCase().includes(normalizedSearchValue),
      );

    return matchesFilter && matchesSearch;
  });
  const isError = initialState === "error";
  const eligibleIds = selectableDashboardIds(filteredEnvelopes, uncertain);
  const visibleIds = selectedIds.filter((id) => eligibleIds.includes(id));
  const allSelected =
    eligibleIds.length > 0 &&
    eligibleIds.every((id) => visibleIds.includes(id));
  function onProcessed(
    outcomes: readonly BulkOutcome[],
    action: Exclude<BulkAction, "download">,
  ) {
    const settled = outcomes.filter(
      (item) => item.state === "ok" || item.state === "unknown",
    );
    setSelectedIds((current) =>
      current.filter((id) => !settled.some((item) => item.id === id)),
    );
    setUncertain((current) => [
      ...new Set([
        ...current,
        ...outcomes
          .filter((item) => item.state === "unknown")
          .map((item) => item.id),
      ]),
    ]);
    if (action === "delete")
      setRemoved((current) => [
        ...new Set([
          ...current,
          ...outcomes
            .filter((item) => item.state === "ok")
            .map((item) => item.id),
        ]),
      ]);
  }

  function handleSearchChange(value: string) {
    if (bulkBusy) return;
    setSelectedIds([]);
    setSearchValue(value);
  }

  function handleFilterChange(filter: DashboardFilter) {
    if (bulkBusy) return;
    setSelectedIds([]);
    if (initialFilter !== "All" || overview) {
      const params = new URLSearchParams();
      if (view && view !== "mine") params.set("view", view);
      if (searchValue.trim()) params.set("q", searchValue.trim());
      if (filter !== "All")
        params.set("status", dashboardStatusFilterMap[filter]);
      window.location.assign(
        params.size ? `/dashboard?${params}` : "/dashboard",
      );
      return;
    }
    setSelectedFilter(filter);
  }

  function handleResetFilters() {
    if (bulkBusy) return;
    setSelectedIds([]);
    if (initialSearch || initialFilter !== "All" || pagination?.newerHref) {
      // The list itself was searched, or is a later page: load the start.
      window.location.assign(dashboardViewHref(view ?? "mine"));
      return;
    }

    setSearchValue("");
    setSelectedFilter("All");
  }

  function handleRetry() {
    window.location.reload();
  }

  return (
    <div
      className="space-y-5"
      onClickCapture={(event) => {
        if (
          bulkBusy &&
          event.target instanceof Element &&
          event.target.closest("a")
        )
          event.preventDefault();
      }}
      onSubmitCapture={(event) => {
        if (bulkBusy) event.preventDefault();
      }}
    >
      <DashboardDocumentsHeader view={view} views={views} />
      {overview && !isError ? (
        <>
          <OverviewCards overview={overview} />
          <NeedsYou overview={overview} />
        </>
      ) : null}

      {initialState === "empty" ? (
        view === "all" ? (
          <EmptyInstallState />
        ) : (
          <EmptyDashboardState />
        )
      ) : (
        <>
          {!isError && filteredEnvelopes.length ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={!hydrated || bulkBusy}
                aria-pressed={selecting}
                onClick={() => {
                  setSelecting(!selecting);
                  setSelectedIds([]);
                }}
              >
                {selecting ? "Sair da seleção" : "Selecionar documentos"}
              </Button>
              {selecting ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={!hydrated || bulkBusy || !eligibleIds.length}
                  onClick={() => setSelectedIds(allSelected ? [] : eligibleIds)}
                >
                  {allSelected
                    ? "Desmarcar esta página"
                    : "Selecionar esta página"}
                </Button>
              ) : null}
            </div>
          ) : null}
          <DashboardDocumentsPanel
            envelopes={envelopes}
            filteredEnvelopes={filteredEnvelopes}
            isError={isError}
            onFilterChange={handleFilterChange}
            onReset={handleResetFilters}
            onRetry={handleRetry}
            onSearchChange={handleSearchChange}
            pagination={pagination}
            searchValue={searchValue}
            view={view}
            selectedFilter={selectedFilter}
            selection={
              selecting
                ? {
                    ids: visibleIds,
                    disabled: !hydrated || bulkBusy,
                    blockedIds: uncertain,
                    onToggle: (id) => {
                      if (!eligibleIds.includes(id) || bulkBusy) return;
                      setSelectedIds((current) =>
                        current.includes(id)
                          ? current.filter((value) => value !== id)
                          : [...current, id],
                      );
                    },
                  }
                : undefined
            }
          />
        </>
      )}
      <DashboardBulkBar
        rows={filteredEnvelopes}
        selected={visibleIds}
        ownerView={!view || view === "mine"}
        onClear={() => {
          setSelectedIds([]);
          setSelecting(false);
        }}
        onProcessed={onProcessed}
        onBusy={setBulkBusy}
      />
    </div>
  );
}

function EmptyInstallState() {
  return (
    <section
      className="panel px-6 py-14 text-center sm:py-20"
      data-animate="enter"
      data-animate-delay="1"
    >
      <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-(--fg)">
        Nenhum envelope ainda
      </h2>
      <p className="mt-2 text-[0.9375rem] leading-6 text-(--secondary)">
        Nenhuma pessoa da organização iniciou um envelope.
      </p>
    </section>
  );
}

function EmptyDashboardState() {
  return (
    <section
      className="panel px-6 py-14 sm:py-20"
      data-animate="enter"
      data-animate-delay="1"
    >
      <div className="mx-auto flex max-w-md flex-col items-center gap-5 text-center">
        <span className="flex h-28 items-center justify-center">
          <DocumentThumbnail title="" />
        </span>
        <div className="space-y-2">
          <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-(--fg)">
            Nenhum documento ainda
          </h2>
          <p className="text-[0.9375rem] leading-6 text-(--secondary)">
            Envie um PDF para assinatura em poucos minutos.
          </p>
        </div>
        <ShellButton href="/envelopes/new">
          <PlusIcon
            aria-hidden="true"
            className="size-[1.125rem]"
            strokeWidth={2.4}
          />
          Novo envelope
        </ShellButton>
      </div>
    </section>
  );
}

function OverviewCards({ overview }: { overview: DocumentsOverview }) {
  const cards = [
    {
      label: "Rascunhos",
      count: overview.drafts + overview.templateDrafts,
      status: "draft",
      detail: overview.templateDrafts
        ? `${overview.templateDrafts} de modelo`
        : "Aguardando preparação",
    },
    {
      label: "Enviados",
      count: overview.waiting + overview.expired,
      status: "sent",
      detail: `${overview.waiting} em andamento · ${overview.expired} expirados`,
    },
    {
      label: "Concluídos",
      count: overview.completedTotal,
      status: "completed",
      detail: `${overview.completedThisMonth} neste mês (UTC)`,
    },
  ];
  return (
    <section
      aria-label="Visão geral dos meus documentos"
      className="grid gap-3 sm:grid-cols-3"
    >
      {cards.map((card) => (
        <Link
          key={card.status}
          href={`/dashboard?status=${card.status}`}
          className="panel block p-5 hover:ring-1 hover:ring-(--border-strong)"
        >
          <p className="text-sm font-semibold text-(--secondary)">
            {card.label}
          </p>
          <p className="my-2 text-3xl font-extrabold tabular-nums">
            {card.count.toLocaleString("pt-BR")}
          </p>
          <p className="text-xs text-(--secondary)">{card.detail}</p>
          {card.status === "sent" ? (
            <p className="mt-2 text-xs text-(--secondary)">
              {overview.signaturesIn} de {overview.signaturesNeeded} assinaturas
              nos envelopes em andamento
            </p>
          ) : null}
          {card.status === "completed" ? (
            <div
              aria-label="Conclusões nas últimas oito semanas"
              className="mt-3 flex h-8 items-end gap-1"
              role="img"
            >
              {overview.completedByWeek.map((count, i) => (
                <span
                  key={i}
                  title={`Semana ${i + 1}: ${count}`}
                  className="flex-1 rounded-sm bg-(--accent)"
                  style={{
                    height: `${count === 0 ? 4 : Math.max(12, (count / Math.max(1, ...overview.completedByWeek)) * 100)}%`,
                  }}
                />
              ))}
            </div>
          ) : null}
        </Link>
      ))}
    </section>
  );
}

function NeedsYou({ overview }: { overview: DocumentsOverview }) {
  if (overview.drafts + overview.templateDrafts + overview.expired === 0)
    return null;
  return (
    <section
      aria-label="Precisa da sua atenção"
      className="panel flex flex-wrap items-center justify-between gap-3 p-4"
    >
      <div>
        <h2 className="font-semibold">Precisa da sua atenção</h2>
        <p className="mt-1 text-sm text-(--secondary)">
          Conclua a preparação ou revise os prazos vencidos.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {overview.drafts + overview.templateDrafts > 0 ? (
          <ShellButton href="/dashboard?status=draft" variant="secondary">
            {overview.drafts + overview.templateDrafts} rascunhos
          </ShellButton>
        ) : null}
        {overview.expired > 0 ? (
          <ShellButton href="/dashboard?status=sent" variant="secondary">
            {overview.expired} expirados · revisar enviados
          </ShellButton>
        ) : null}
      </div>
    </section>
  );
}
