"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Download, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { eligibleBulkRows, runBulkMutation, type BulkAction, type BulkRow } from "@/lib/dashboard-bulk";

export function DashboardBulkBar({
  rows, selected, ownerView, onClear, onProcessed, onBusy,
}: {
  rows: readonly BulkRow[];
  selected: readonly string[];
  ownerView: boolean;
  onClear: () => void;
  onProcessed: (ids: readonly string[]) => void;
  onBusy: (busy: boolean) => void;
}) {
  const router = useRouter();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "remind" | null>(null);
  const [message, setMessage] = useState("");
  const downloads = eligibleBulkRows(rows, selected, "download", ownerView);
  const reminders = eligibleBulkRows(rows, selected, "remind", ownerView);
  const drafts = eligibleBulkRows(rows, selected, "delete", ownerView);
  const count = rows.filter(row => selected.includes(row.id)).length;

  async function mutate(action: Exclude<BulkAction, "download">) {
    if (lock.current) return;
    const targets = eligibleBulkRows(rows, selected, action, ownerView);
    if (!targets.length) return;
    lock.current = true;
    setBusy(true);
    onBusy(true);
    setConfirm(null);
    try {
      const outcomes = await runBulkMutation(targets, action);
      const ok = outcomes.filter(item => item.state === "ok");
      const refused = outcomes.filter(item => item.state === "refused").length;
      const failed = outcomes.filter(item => item.state === "failed").length;
      const unknown = outcomes.filter(item => item.state === "unknown").length;
      // Clear successful and uncertain targets: never encourage a blind retry.
      onProcessed(outcomes.filter(item => item.state === "ok" || item.state === "unknown").map(item => item.id));
      setMessage(`${ok.length} ${action === "delete" ? "excluído(s)" : "lembrete(s) enviado(s)"}; ${refused} recusado(s); ${failed} com falha; ${unknown} sem confirmação. ${unknown ? "Atualize e confira antes de tentar novamente." : ""}`);
      router.refresh();
    } finally {
      lock.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  function download() {
    // Separate ordinary authorized downloads, not a new unbounded ZIP endpoint.
    for (const row of downloads) {
      const link = document.createElement("a");
      link.href = "/api/envelopes/" + encodeURIComponent(row.id) + "/download?type=signed";
      link.download = "";
      document.body.append(link);
      link.click();
      link.remove();
    }
    setMessage(`Solicitado o download de ${downloads.length} PDF(s). Confira os downloads e permita vários arquivos se o navegador solicitar.`);
  }

  return (
    <>
      {message ? <p role="status" className="panel px-4 py-3 text-sm text-(--secondary)">{message}</p> : null}
      {count ? (
        <div role="toolbar" aria-label="Ações dos documentos selecionados" className="panel sticky bottom-24 z-20 flex flex-wrap items-center gap-2 rounded-2xl p-3 shadow-(--shadow-lift) lg:bottom-5">
          <span aria-live="polite" className="mr-auto text-sm font-semibold">{count} selecionado(s)</span>
          {downloads.length ? <Button type="button" variant="outline" disabled={busy} onClick={download}><Download aria-hidden="true" /> Baixar PDFs ({downloads.length})</Button> : null}
          {reminders.length ? <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirm("remind")}><Bell aria-hidden="true" /> Lembrar ({reminders.length})</Button> : null}
          {drafts.length ? <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirm("delete")}><Trash2 aria-hidden="true" /> Excluir rascunhos ({drafts.length})</Button> : null}
          {!downloads.length && !reminders.length && !drafts.length ? <span className="text-xs text-(--secondary)">Nenhuma ação disponível para esta seleção.</span> : null}
          <Button aria-label="Limpar seleção" type="button" variant="ghost" size="icon" disabled={busy} onClick={onClear}><X aria-hidden="true" /></Button>
        </div>
      ) : null}
      <Dialog open={confirm !== null} onOpenChange={open => { if (!open && !busy) setConfirm(null); }}>
        <DialogContent showCloseButton={false}>
          <DialogTitle>{confirm === "delete" ? "Excluir rascunhos selecionados?" : "Enviar lembretes?"}</DialogTitle>
          <DialogDescription>{confirm === "delete" ? `Serão excluídos até ${drafts.length} rascunhos ainda não enviados. Esta ação não pode ser desfeita.` : `Será solicitado um lembrete para cada um dos ${reminders.length} envelopes selecionados. As regras de intervalo e autorização continuam valendo.`}</DialogDescription>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)}>Cancelar</Button>
            <Button type="button" variant={confirm === "delete" ? "destructive" : "default"} disabled={busy} onClick={() => { if (confirm) void mutate(confirm); }}>{confirm === "delete" ? "Confirmar exclusão" : "Confirmar lembretes"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
