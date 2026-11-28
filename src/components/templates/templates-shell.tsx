"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { SearchInput } from "@/components/ui/search-input";
import { formatBrCount } from "@/lib/locale";

import { DocumentThumbnail } from "@/components/shared/document-thumbnail";
import { ShellButton } from "@/components/shared/form-shell";
import { PageHeader } from "@/components/shared/page-header";
import { StatusPanel } from "@/components/shared/status-panel";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TemplateListItem } from "@/lib/templates";

type TemplatesShellProps = {
  initialState?: "error";
  templates?: readonly TemplateListItem[];
};

const pageDescription =
  "Documentos que você envia com frequência, com campos e ordem de assinatura já definidos.";

export function TemplatesShell({
  initialState,
  templates = [],
}: TemplatesShellProps) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"recent" | "name">("recent");
  const [deleted, setDeleted] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const deleting = useRef(false);
  const available = templates.filter(
    (template) => !deleted.includes(template.id),
  );
  const normalize = (value: string) =>
    value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
  const filtered = available.filter((template) =>
    [template.name, ...template.roleNames].some((value) =>
      normalize(value).includes(normalize(search.trim())),
    ),
  );
  if (sort === "name")
    filtered.sort(
      (a, b) =>
        a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }) ||
        a.id.localeCompare(b.id),
    );
  const [pendingDelete, setPendingDelete] = useState<TemplateListItem | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [unknownDelete, setUnknownDelete] = useState(false);

  async function handleConfirmDelete() {
    if (!hydrated || unknownDelete || !pendingDelete || deleting.current) {
      return;
    }

    deleting.current = true;
    setDeleteError(null);
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/templates/${pendingDelete.id}`, {
        method: "DELETE",
      });

      // Already gone is as good as deleted.
      if (!response.ok && response.status !== 404) {
        if (response.status >= 500) {
          setUnknownDelete(true);
          setDeleteError(
            "Exclusão sem confirmação. Atualize a lista antes de tentar novamente.",
          );
        } else setDeleteError("Não foi possível excluir o modelo.");
        return;
      }

      setDeleted((current) => [...current, pendingDelete.id]);
      setNotice("Modelo excluído.");
      setPendingDelete(null);
      router.refresh();
    } catch {
      setUnknownDelete(true);
      setDeleteError(
        "Exclusão sem confirmação. Atualize a lista antes de tentar novamente.",
      );
    } finally {
      deleting.current = false;
      setIsDeleting(false);
    }
  }

  if (initialState === "error") {
    return (
      <div className="space-y-5">
        <PageHeader description={pageDescription} title="Modelos" />
        <StatusPanel
          action={{ href: "/templates", label: "Tentar novamente" }}
          description="Não foi possível carregar os modelos. Tente novamente."
          title="Não foi possível carregar os modelos"
          tone="error"
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        description={pageDescription}
        title="Modelos"
        action={<ShellButton href="/templates/new">Novo modelo</ShellButton>}
      />
      {unknownDelete ? (
        <div className="notice notice-danger" role="alert">
          Exclusão sem confirmação.{" "}
          <ShellButton
            variant="secondary"
            onClick={() => window.location.reload()}
          >
            Atualizar lista
          </ShellButton>
        </div>
      ) : null}
      {notice ? (
        <p role="status" className="notice notice-success">
          {notice}
        </p>
      ) : null}
      {available.length ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-medium">
            Pesquisar modelos
            <SearchInput
              aria-label="Pesquisar modelos"
              value={search}
              onValueChange={setSearch}
              placeholder="Nome do modelo ou função"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Ordenar
            <select
              className="field-input"
              value={sort}
              onChange={(event) =>
                setSort(event.target.value === "name" ? "name" : "recent")
              }
            >
              <option value="recent">Mais recentes</option>
              <option value="name">Nome (A–Z)</option>
            </select>
          </label>
          <p role="status" className="pb-2 text-xs text-(--secondary)">
            {formatBrCount(filtered.length, "modelo", "modelos")}
          </p>
        </div>
      ) : null}

      {available.length === 0 ? (
        <section
          className="panel px-6 py-14 sm:py-16"
          data-animate="enter"
          data-animate-delay="1"
        >
          <div className="mx-auto flex max-w-lg flex-col items-center gap-5 text-center">
            <span className="flex h-28 items-center justify-center">
              <DocumentThumbnail title="" />
            </span>
            <div className="space-y-2">
              <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-(--fg)">
                Nenhum modelo ainda
              </h2>
              <p className="text-[0.9375rem] leading-6 text-(--secondary)">
                Abra um documento preparado ou enviado e selecione Salvar como
                modelo. Na próxima vez, basta informar os participantes.
              </p>
            </div>
            <ShellButton href="/templates/new">
              Criar primeiro modelo
            </ShellButton>
            <Link
              href="/dashboard"
              className="text-sm underline underline-offset-4"
            >
              Usar um documento existente
            </Link>
          </div>
        </section>
      ) : (
        <section
          className="panel p-5 sm:p-7"
          data-animate="enter"
          data-animate-delay="1"
        >
          {filtered.length === 0 ? (
            <p
              role="status"
              className="py-8 text-center text-sm text-(--secondary)"
            >
              Nenhum modelo corresponde à busca.
            </p>
          ) : null}
          <ul className="space-y-3">
            {filtered.map((template) => (
              <li
                className="well flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                key={template.id}
              >
                <div className="min-w-0 space-y-2">
                  <h2 className="break-words text-[1.0625rem] font-semibold text-(--fg)">
                    <Link
                      href={`/templates/${template.id}`}
                      className="hover:underline"
                    >
                      {template.name}
                    </Link>
                  </h2>
                  <p className="text-sm leading-6 text-(--secondary)">
                    {template.pageCountLabel} · {template.fieldCountLabel} ·
                    Salvo em {template.createdAtLabel}
                  </p>
                  <ul
                    aria-label={`Funções em ${template.name}`}
                    className="flex flex-wrap gap-2"
                  >
                    {template.roleNames.map((roleName, index) => (
                      <li
                        className="pill pill-neutral"
                        key={`${String(index)}-${roleName}`}
                      >
                        {index + 1}. {roleName}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    aria-label={`Excluir o modelo ${template.name}`}
                    className="btn-quiet btn-quiet-danger min-h-11 px-4"
                    disabled={!hydrated || unknownDelete || isDeleting}
                    onClick={() => {
                      setDeleteError(null);
                      setPendingDelete(template);
                    }}
                    type="button"
                  >
                    Excluir
                  </button>
                  <ShellButton
                    className="min-h-11"
                    href={`/templates/${template.id}/send-many`}
                    variant="secondary"
                  >
                    Envio em lote
                  </ShellButton>
                  <ShellButton
                    className="min-h-11"
                    href={`/templates/${template.id}/use`}
                  >
                    Usar modelo
                  </ShellButton>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pendingDelete ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !isDeleting) {
              setPendingDelete(null);
            }
          }}
        >
          <DialogContent className="max-w-md sm:p-8" showCloseButton={false}>
            <div className="space-y-4">
              <DialogHeader className="space-y-3">
                <DialogTitle>Excluir este modelo?</DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-2 text-sm leading-6 text-(--secondary)">
                    <p>
                      &ldquo;{pendingDelete.name}&rdquo; será excluído
                      permanentemente.
                    </p>
                    <p>
                      Os documentos já criados com este modelo não serão
                      afetados.
                    </p>
                  </div>
                </DialogDescription>
              </DialogHeader>

              {deleteError ? (
                <div className="notice notice-danger" role="alert">
                  <p>{deleteError}</p>
                </div>
              ) : null}

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <ShellButton
                  disabled={isDeleting}
                  onClick={() => setPendingDelete(null)}
                  variant="secondary"
                >
                  Cancelar
                </ShellButton>
                <ShellButton
                  disabled={unknownDelete || !hydrated}
                  loading={isDeleting}
                  onClick={handleConfirmDelete}
                  variant="danger"
                >
                  {isDeleting ? "Excluindo..." : "Excluir modelo"}
                </ShellButton>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
