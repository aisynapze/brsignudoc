"use client";

import { useRef, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { useRouter } from "next/navigation";
import { Bell, Download, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  eligibleBulkRows,
  runBulkMutation,
  resolveConfirmedBulkRows,
  summarizeBulkOutcomes,
  type BulkOutcome,
  type BulkAction,
  type BulkRow,
} from "@/lib/dashboard-bulk";

export function DashboardBulkBar({
  rows,
  selected,
  ownerView,
  onClear,
  onProcessed,
  onBusy,
}: {
  rows: readonly (BulkRow & { title?: string })[];
  selected: readonly string[];
  ownerView: boolean;
  onClear: () => void;
  onProcessed: (
    outcomes: readonly BulkOutcome[],
    action: Exclude<BulkAction, "download">,
  ) => void;
  onBusy: (busy: boolean) => void;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{
    action: "delete" | "remind";
    ids: string[];
    titles: string[];
  } | null>(null);
  const [results, setResults] = useState<
    { action: "delete" | "remind"; title: string; outcome: BulkOutcome }[]
  >([]);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [message, setMessage] = useState("");
  const downloads = eligibleBulkRows(rows, selected, "download", ownerView);
  const reminders = eligibleBulkRows(rows, selected, "remind", ownerView);
  const drafts = eligibleBulkRows(rows, selected, "delete", ownerView);
  const count = rows.filter((row) => selected.includes(row.id)).length;

  async function mutate(action: Exclude<BulkAction, "download">) {
    if (!hydrated || lock.current || !confirm || confirm.action !== action)
      return;
    const targets = resolveConfirmedBulkRows(
      rows,
      confirm.ids,
      action,
      ownerView,
    );
    if (!targets) {
      setConfirm(null);
      setMessage(
        "A seleção mudou. Confira os documentos antes de confirmar novamente.",
      );
      return;
    }
    setProgress({ completed: 0, total: targets.length });
    setResults([]);
    setMessage("");
    lock.current = true;
    setBusy(true);
    onBusy(true);
    setConfirm(null);
    try {
      const outcomes = await runBulkMutation(
        targets,
        action,
        fetch,
        (outcome, completed, total) => {
          setProgress({ completed, total });
          setResults((current) => [
            ...current,
            {
              action,
              title:
                targets.find((row) => row.id === outcome.id)?.title ??
                "Documento",
              outcome,
            },
          ]);
        },
      );
      const { ok, refused, failed, unknown } = summarizeBulkOutcomes(outcomes);
      onProcessed(outcomes, action);
      setMessage(
        `${ok} ${action === "delete" ? "excluído(s)" : "lembrete(s) enviado(s)"}; ${refused} recusado(s); ${failed} com falha; ${unknown} sem confirmação. ${unknown ? "Confira o estado no servidor antes de repetir." : ""}`,
      );
      router.refresh();
    } finally {
      lock.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  function ask(action: "delete" | "remind") {
    if (!hydrated || lock.current) return;
    const targets = eligibleBulkRows(rows, selected, action, ownerView);
    if (targets.length)
      setConfirm({
        action,
        ids: targets.map((row) => row.id),
        titles: targets.map((row) => row.title ?? "Documento"),
      });
  }
  function download() {
    if (!hydrated || lock.current) return;
    // Separate ordinary authorized downloads, not a new unbounded ZIP endpoint.
    for (const row of downloads) {
      const link = document.createElement("a");
      link.href =
        "/api/envelopes/" +
        encodeURIComponent(row.id) +
        "/download?type=signed";
      link.download = "";
      document.body.append(link);
      link.click();
      link.remove();
    }
    setResults([]);
    setMessage(
      `Solicitado o download de ${downloads.length} PDF(s). Confira os downloads e permita vários arquivos se o navegador solicitar.`,
    );
  }

  return (
    <>
      {busy ? (
        <div role="status" className="panel space-y-2 px-4 py-3">
          <p>
            Processando {progress.completed} de {progress.total} documentos
          </p>
          <progress
            aria-label="Progresso das ações"
            className="w-full"
            value={progress.completed}
            max={progress.total}
          />
        </div>
      ) : null}
      {message ? (
        <div className="panel space-y-2 px-4 py-3 text-sm">
          <p role="status" className="text-(--secondary)">
            {message}
          </p>
          {results.length ? (
            <details>
              <summary className="cursor-pointer font-semibold">
                Detalhes do resultado
              </summary>
              <ul className="mt-2 divide-y divide-(--border)">
                {results.map(({ title, outcome }) => (
                  <li
                    className="flex flex-wrap justify-between gap-2 py-2"
                    key={outcome.id}
                  >
                    <span className="break-words">{title}</span>
                    <span className="font-medium">
                      {
                        {
                          ok: "Confirmado",
                          refused: "Recusado",
                          failed: "Falha",
                          unknown: "Sem confirmação",
                        }[outcome.state]
                      }
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {results.some((item) => item.outcome.state === "unknown") ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => window.location.reload()}
            >
              Atualizar documentos
            </Button>
          ) : null}
        </div>
      ) : null}
      {count ? (
        <div
          role="toolbar"
          aria-label="Ações dos documentos selecionados"
          className="panel sticky bottom-24 z-20 flex flex-wrap items-center gap-2 rounded-2xl p-3 shadow-(--shadow-lift) lg:bottom-5"
        >
          <span aria-live="polite" className="mr-auto text-sm font-semibold">
            {count} selecionado(s)
          </span>
          {downloads.length ? (
            <Button
              type="button"
              variant="outline"
              disabled={busy || !hydrated}
              onClick={download}
            >
              <Download aria-hidden="true" /> Baixar PDFs ({downloads.length})
            </Button>
          ) : null}
          {reminders.length ? (
            <Button
              type="button"
              variant="outline"
              disabled={busy || !hydrated}
              onClick={() => ask("remind")}
            >
              <Bell aria-hidden="true" /> Lembrar ({reminders.length})
            </Button>
          ) : null}
          {drafts.length ? (
            <Button
              type="button"
              variant="outline"
              disabled={busy || !hydrated}
              onClick={() => ask("delete")}
            >
              <Trash2 aria-hidden="true" /> Excluir rascunhos ({drafts.length})
            </Button>
          ) : null}
          {!downloads.length && !reminders.length && !drafts.length ? (
            <span className="text-xs text-(--secondary)">
              Nenhuma ação disponível para esta seleção.
            </span>
          ) : null}
          <Button
            aria-label="Limpar seleção"
            type="button"
            variant="ghost"
            size="icon"
            disabled={busy || !hydrated}
            onClick={onClear}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : null}
      <Dialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirm(null);
        }}
      >
        <DialogContent showCloseButton={false}>
          <DialogTitle>
            {confirm?.action === "delete"
              ? "Excluir rascunhos selecionados?"
              : "Enviar lembretes?"}
          </DialogTitle>
          <DialogDescription>
            {confirm?.action === "delete"
              ? `Serão excluídos ${confirm?.ids.length ?? 0} rascunhos ainda não enviados. Esta ação não pode ser desfeita.`
              : `Será solicitado um lembrete para cada um dos ${confirm?.ids.length ?? 0} envelopes selecionados. As regras de intervalo e autorização continuam valendo.`}
          </DialogDescription>
          <ul
            aria-label="Documentos que serão afetados"
            className="max-h-40 overflow-y-auto text-sm"
          >
            {confirm?.titles.map((title, index) => (
              <li className="break-words py-1" key={confirm.ids[index]}>
                {title}
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirm(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant={confirm?.action === "delete" ? "destructive" : "default"}
              disabled={busy || !hydrated}
              onClick={() => {
                if (confirm) void mutate(confirm.action);
              }}
            >
              {confirm?.action === "delete"
                ? "Confirmar exclusão"
                : "Confirmar lembretes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
