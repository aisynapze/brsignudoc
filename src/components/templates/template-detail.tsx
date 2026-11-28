"use client";
import { useRef, useState, type FormEvent } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileText, Pencil } from "lucide-react";
import Link from "next/link";
import { ShellButton } from "@/components/shared/form-shell";
import { TemplatePreviewPanel } from "./template-preview-panel";
import type { TemplateDetailData } from "@/lib/templates";

export function TemplateDetail({ template }: { template: TemplateDetailData }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [confirmedName, setConfirmedName] = useState(template.name);
  const [name, setName] = useState(template.name);
  const saving = useRef(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const documentUrl = `/api/templates/${encodeURIComponent(template.id)}/document`;
  async function rename(event: FormEvent) {
    event.preventDefault();
    if (
      !hydrated ||
      unknown ||
      saving.current ||
      !name.trim() ||
      name.trim() === confirmedName
    )
      return;
    saving.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/templates/${encodeURIComponent(template.id)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: name.trim() }),
        },
      );
      const result = await response.json().catch(() => null);
      if (
        response.status >= 500 ||
        (response.ok &&
          (result?.id !== template.id || result?.name !== name.trim()))
      ) {
        setUnknown(true);
        setError(
          "Alteração sem confirmação. Atualize a página para conferir o nome salvo.",
        );
        return;
      }
      if (!response.ok) {
        setError(
          response.status === 409
            ? "O nome não está disponível. Confira os modelos."
            : "Não foi possível renomear.",
        );
        return;
      }

      setConfirmedName(result.name);
      setName(result.name);
      setEditing(false);
      setNotice("Modelo renomeado.");
      router.refresh();
    } catch {
      setUnknown(true);
      setError(
        "Alteração sem confirmação. Atualize a página para conferir o nome salvo.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <Link
        href="/templates"
        className="inline-flex min-h-11 items-center gap-2 text-sm text-(--secondary)"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Todos os modelos
      </Link>
      <header className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 w-full sm:flex-1">
          <h1 className="break-words text-2xl font-semibold">
            {confirmedName}
          </h1>
          <p className="mt-1 text-sm text-(--secondary)">
            {template.pageCountLabel} · {template.fieldCountLabel}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 sm:shrink-0">
          <ShellButton
            href={`/templates/${template.id}/send-many`}
            disabled={!template.bulkReady}
            variant="secondary"
          >
            Envio em lote
          </ShellButton>
          <ShellButton href={`/templates/${template.id}/use`}>
            Usar modelo
          </ShellButton>
        </div>
      </header>
      {notice ? (
        <p role="status" className="notice notice-success">
          {notice}
        </p>
      ) : null}
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="panel min-w-0 space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Documento original</h2>
            <ShellButton href={documentUrl} inNewTab variant="secondary">
              <FileText size={16} aria-hidden="true" /> Abrir PDF
            </ShellButton>
          </div>
          <p className="break-all text-xs text-(--secondary)">
            {template.filename}
          </p>
          {template.preview ? (
            <TemplatePreviewPanel
              preview={template.preview}
              roles={template.roles}
              documentUrl={documentUrl}
            />
          ) : (
            <p className="notice notice-warning" role="status">
              Não foi possível carregar a prévia e os campos do modelo. Você
              pode abrir o PDF original ou voltar à lista.
            </p>
          )}
          {!template.bulkReady ? (
            <p className="notice notice-warning">
              Este modelo precisa de revisão dos campos antes do envio em lote.
              Use o modelo para preparar um rascunho, sem enviar.
            </p>
          ) : null}
        </section>
        <aside className="min-w-0 space-y-4">
          <section className="panel space-y-3 p-5">
            <h2 className="font-semibold">Participantes</h2>
            <ol className="divide-y divide-(--border)">
              {template.roles.map((role, index) => (
                <li key={role.id} className="py-3">
                  <p className="break-words font-medium">{role.name}</p>
                  <p className="text-xs text-(--secondary)">
                    Etapa {role.step ?? index + 1} ·{" "}
                    {role.kind === "approver" ? "Aprovador" : "Signatário"}
                  </p>
                </li>
              ))}
            </ol>
          </section>
          <section className="panel space-y-3 p-5">
            <h2 className="font-semibold">Gerenciar modelo</h2>
            {editing ? (
              <form className="space-y-3" onSubmit={rename}>
                <label className="block text-sm">
                  Nome do modelo
                  <input
                    className="field-input mt-1 w-full"
                    maxLength={160}
                    required
                    value={name}
                    disabled={busy || unknown}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                {error ? (
                  <p role="alert" className="notice notice-danger">
                    {error}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <ShellButton
                    type="submit"
                    disabled={
                      unknown || !name.trim() || name.trim() === confirmedName
                    }
                    loading={busy}
                  >
                    Salvar nome
                  </ShellButton>
                  {unknown ? (
                    <ShellButton
                      variant="secondary"
                      onClick={() => window.location.reload()}
                    >
                      Atualizar página
                    </ShellButton>
                  ) : (
                    <ShellButton
                      variant="secondary"
                      disabled={busy}
                      onClick={() => {
                        setEditing(false);
                        setName(confirmedName);
                        setError(null);
                      }}
                    >
                      Cancelar
                    </ShellButton>
                  )}
                </div>
              </form>
            ) : (
              <ShellButton
                disabled={!hydrated}
                variant="secondary"
                onClick={() => {
                  setName(confirmedName);
                  setEditing(true);
                  setNotice(null);
                }}
              >
                <Pencil size={16} aria-hidden="true" /> Renomear modelo
              </ShellButton>
            )}
            <p className="text-xs text-(--secondary)">
              Para excluir, volte à lista de modelos.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
