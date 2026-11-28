"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, LayoutTemplate, Search, ArrowRight } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { CommandResults } from "@/lib/command";

const places = [
  { label: "Documentos", href: "/dashboard" },
  { label: "Modelos", href: "/templates" },
  { label: "Atividade", href: "/activity" },
  { label: "Contatos", href: "/contacts" },
  { label: "Configurações", href: "/settings" },
  { label: "Novo envelope", href: "/envelopes/new" },
];
const statusLabels = {
  draft: "Rascunho",
  sent: "Em andamento",
  completed: "Concluído",
  declined: "Recusado",
  voided: "Cancelado",
  expired: "Expirado",
};
const empty: CommandResults = { documents: [], templates: [] };

export function CommandMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? <CommandContent onClose={() => onOpenChange(false)} /> : null}
    </Dialog>
  );
}

function CommandContent({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<CommandResults>(empty);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const normalized = search.trim().toLocaleLowerCase("pt-BR");
  const links = [
    ...places
      .filter(
        (place) =>
          !normalized ||
          place.label.toLocaleLowerCase("pt-BR").includes(normalized),
      )
      .map((place) => ({
        ...place,
        detail: "Área de trabalho",
        icon: ArrowRight,
      })),
    ...results.documents.map((doc) => ({
      label: doc.title,
      href: doc.href,
      detail: statusLabels[doc.status],
      icon: FileText,
    })),
    ...results.templates.map((template) => ({
      label: template.name,
      href: template.href,
      detail: "Modelo",
      icon: LayoutTemplate,
    })),
  ];

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetch("/api/command", {
        method: "POST",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ search }),
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) throw new Error("command");
          return (await response.json()) as CommandResults;
        })
        .then((next) => {
          if (!controller.signal.aborted) setResults(next);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResults(empty);
            setError(true);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setBusy(false);
        });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, attempt]);

  function choose(href: string) {
    onClose();
    router.push(href);
  }

  return (
    <DialogContent
      showCloseButton={false}
      className="max-h-[85dvh] overflow-y-auto sm:max-w-xl"
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        input.current?.focus();
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const rows = Array.from(
          list.current?.querySelectorAll<HTMLButtonElement>(
            "button[data-command]",
          ) ?? [],
        );
        if (!rows.length) return;
        event.preventDefault();
        const index = rows.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          event.key === "ArrowDown"
            ? index + 1
            : index < 0
              ? rows.length - 1
              : index - 1;
        if (next < 0 || next >= rows.length) input.current?.focus();
        else rows[next]?.focus();
      }}
    >
      <DialogTitle>Pesquisar na área de trabalho</DialogTitle>
      <DialogDescription>
        Encontre seus documentos, modelos ou acesse uma seção.
      </DialogDescription>
      <div className="flex items-center gap-2">
        <Search aria-hidden="true" size={18} />
        <input
          ref={input}
          className="field-input"
          aria-label="Pesquisar documentos e modelos"
          type="search"
          maxLength={160}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setResults(empty);
            setError(false);
            setBusy(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && links.length === 1) {
              event.preventDefault();
              choose(links[0]!.href);
            }
          }}
          placeholder="Título, e-mail ou seção"
        />
      </div>
      {error ? (
        <div role="alert">
          Não foi possível carregar a pesquisa.{" "}
          <Button
            variant="outline"
            type="button"
            onClick={() => {
              setBusy(true);
              setError(false);
              setAttempt((value) => value + 1);
            }}
          >
            Tentar novamente
          </Button>
        </div>
      ) : null}
      <div ref={list} aria-busy={busy} className="space-y-1">
        {busy ? (
          <p role="status" className="text-sm text-(--secondary)">
            Pesquisando…
          </p>
        ) : !links.length && !error ? (
          <p role="status">Nenhum resultado encontrado.</p>
        ) : null}
        {links.map((row) => (
          <button
            data-command
            type="button"
            key={row.href}
            onClick={() => choose(row.href)}
            className="well flex w-full items-center gap-3 p-3 text-left hover:ring-1 hover:ring-(--border)"
          >
            <row.icon className="shrink-0" size={18} aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words">
              <span className="block font-semibold">{row.label}</span>
              <span className="block text-xs text-(--secondary)">
                {row.detail}
              </span>
            </span>
          </button>
        ))}
      </div>
      <DialogClose asChild>
        <Button variant="outline" type="button">
          Fechar
        </Button>
      </DialogClose>
    </DialogContent>
  );
}
