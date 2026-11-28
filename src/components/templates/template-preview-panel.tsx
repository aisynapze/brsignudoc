"use client";

import { useState } from "react";
import { formatBrCount } from "@/lib/locale";
import { ChevronLeft, ChevronRight, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PdfPageCanvas,
  type PdfPageRenderState,
} from "@/components/envelopes/pdf-page-canvas";
import { PdfPageNavigator } from "@/components/envelopes/pdf-page-navigator";
import { getSignerPalette } from "@/components/envelopes/signer-palette";
import {
  templateFieldPages,
  type TemplatePreview,
} from "@/lib/template-preview";
import type { TemplateRole } from "@/lib/schemas/template";

const labels = {
  signature: "Assinatura",
  initials: "Rubrica",
  date: "Data",
  name: "Nome",
  text: "Texto",
  checkbox: "Caixa de seleção",
  number: "Número",
  dropdown: "Lista",
  radio: "Opção",
};

export function TemplatePreviewPanel({
  preview,
  roles,
  documentUrl,
}: {
  preview: TemplatePreview;
  roles: readonly TemplateRole[];
  documentUrl: string;
}) {
  const [active, setActive] = useState(1);
  const [showFields, setShowFields] = useState(true);
  const [roleId, setRoleId] = useState("");
  const [requiredOnly, setRequiredOnly] = useState(false);
  const [selectedField, setSelectedField] = useState<string | null>(null);
  const [renderState, setRenderState] = useState<PdfPageRenderState>("loading");
  const page =
    preview.pages.find((page) => page.pageNumber === active) ??
    preview.pages[0]!;
  const groups = templateFieldPages(preview, roleId, requiredOnly);
  const visible = showFields ? groups.flatMap((group) => group.fields) : [];
  const currentGroup = groups.find((group) => group.pageNumber === active)!;
  const onPage = (number: number) => {
    if (number !== active) {
      setRenderState("loading");
      setActive(number);
      setSelectedField(null);
    }
  };
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            size="icon-sm"
            variant="outline"
            aria-label="Página anterior"
            disabled={active <= 1}
            onClick={() => onPage(active - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span role="status" className="text-sm tabular-nums">
            Página {active} de {preview.pages.length}
          </span>
          <Button
            size="icon-sm"
            variant="outline"
            aria-label="Próxima página"
            disabled={active >= preview.pages.length}
            onClick={() => onPage(active + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          aria-pressed={showFields}
          onClick={() => {
            setShowFields((value) => !value);
            setSelectedField(null);
          }}
        >
          {showFields ? (
            <EyeOff aria-hidden="true" />
          ) : (
            <Eye aria-hidden="true" />
          )}
          {showFields ? "Ocultar campos" : "Mostrar campos"}
        </Button>
      </div>
      <label className="grid max-w-sm gap-1.5 text-sm text-(--secondary)">
        Filtrar campos por função
        <select
          className="field-input"
          value={roleId}
          disabled={!showFields}
          onChange={(event) => {
            setRoleId(event.target.value);
            setSelectedField(null);
          }}
        >
          <option value="">Todas as funções</option>
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={requiredOnly}
            disabled={!showFields}
            onChange={(event) => {
              setRequiredOnly(event.target.checked);
              setSelectedField(null);
            }}
          />
          Somente campos obrigatórios
        </label>
        <span role="status" className="text-xs text-(--secondary)">
          {formatBrCount(currentGroup.fields.length, "campo", "campos")} nesta
          página ·{" "}
          {formatBrCount(
            currentGroup.requiredCount,
            "obrigatório",
            "obrigatórios",
          )}
        </span>
      </div>
      <div className="grid min-w-0 gap-3 xl:grid-cols-[90px_minmax(0,1fr)]">
        <PdfPageNavigator
          activePage={active}
          disabled={false}
          documentUrl={documentUrl}
          fields={visible}
          pages={preview.pages}
          onSelect={onPage}
        />
        <div className="min-w-0 rounded-xl bg-(--surface) p-2 sm:p-4">
          <div
            data-field-viewport
            className="relative mx-auto max-w-3xl overflow-hidden rounded-md bg-white shadow-sm"
            style={{ aspectRatio: page.widthPt + "/" + page.heightPt }}
          >
            <PdfPageCanvas
              documentUrl={documentUrl}
              pageNumber={page.pageNumber}
              onRenderStateChange={setRenderState}
            />
            {renderState === "ready"
              ? visible
                  .filter((field) => field.page === page.pageNumber)
                  .map((field) => {
                    const index = roles.findIndex(
                        (role) => role.id === field.signerId,
                      ),
                      palette = getSignerPalette(Math.max(0, index));
                    const label = labels[field.type],
                      name = roles[index]?.name ?? "Participante";
                    return (
                      <div
                        role="img"
                        aria-label={
                          name +
                          " · " +
                          label +
                          " · " +
                          (field.required ? "Obrigatório" : "Opcional")
                        }
                        key={field.id}
                        className={`pointer-events-none absolute flex items-center justify-center overflow-hidden rounded-sm border text-[10px] font-semibold ${selectedField === field.id ? "ring-2 ring-offset-2 ring-(--accent)" : ""}`}
                        style={{
                          left: field.x * 100 + "%",
                          top: field.y * 100 + "%",
                          width: field.width * 100 + "%",
                          height: field.height * 100 + "%",
                          color: palette.color,
                          backgroundColor: palette.tint,
                          borderColor: palette.color,
                        }}
                      >
                        {label}
                      </div>
                    );
                  })
              : null}
          </div>
        </div>
      </div>
      {showFields ? (
        <details className="well p-3">
          <summary className="cursor-pointer text-sm font-semibold">
            Índice de campos
          </summary>
          <div className="mt-3 space-y-3">
            {groups
              .filter((group) => group.fields.length)
              .map((group) => (
                <section
                  key={group.pageNumber}
                  aria-label={`Campos da página ${group.pageNumber}`}
                >
                  <p className="mb-1 text-xs font-medium text-(--secondary)">
                    Página {group.pageNumber} ·{" "}
                    {formatBrCount(group.fields.length, "campo", "campos")}
                  </p>
                  <ul className="grid gap-1">
                    {group.fields.map((field) => (
                      <li key={field.id}>
                        <button
                          type="button"
                          aria-pressed={selectedField === field.id}
                          className={`btn-quiet w-full justify-start text-left ${selectedField === field.id ? "bg-(--accent-soft)" : ""}`}
                          onClick={() => {
                            onPage(field.page);
                            setSelectedField(field.id);
                          }}
                        >
                          {
                            roles.find((role) => role.id === field.signerId)
                              ?.name
                          }{" "}
                          · {labels[field.type]} ·{" "}
                          {field.required ? "Obrigatório" : "Opcional"}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            {!visible.length ? (
              <p className="text-sm text-(--secondary)">
                Nenhum campo corresponde aos filtros.
              </p>
            ) : null}
          </div>
        </details>
      ) : null}
      <ul aria-label="Legenda de funções" className="flex flex-wrap gap-2">
        {roles.map((role, index) => (
          <li
            key={role.id}
            className="flex items-center gap-2 rounded-lg border border-(--border) px-3 py-2 text-xs"
          >
            <span
              aria-hidden="true"
              className="size-3 rounded-full"
              style={{ background: getSignerPalette(index).color }}
            />
            {role.name}
          </li>
        ))}
      </ul>
      <p className="text-xs text-(--secondary)">
        Prévia somente leitura do PDF original. As posições são reutilizadas;
        nenhuma resposta de signatário é exibida.
      </p>
    </div>
  );
}
