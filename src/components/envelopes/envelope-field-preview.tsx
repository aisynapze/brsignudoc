"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Eye, EyeOff } from "lucide-react";
import { ShellButton } from "@/components/shared/form-shell";
import { PdfPageCanvas } from "./pdf-page-canvas";
import { getSignerPalette } from "./signer-palette";
import type { EnvelopeDetailData } from "@/lib/envelopes";

const labels: Record<string, string> = {
  signature: "Assinatura",
  initials: "Rubrica",
  date: "Data",
  name: "Nome",
  text: "Texto",
  number: "Número",
  checkbox: "Caixa de seleção",
  dropdown: "Lista",
  radio: "Opção",
};

export function EnvelopeFieldPreview({
  record,
}: {
  record: EnvelopeDetailData;
}) {
  const [open, setOpen] = useState(false);
  const [showFields, setShowFields] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);
  const pages = record.pages ?? [];
  const fields = record.fieldPlacements ?? [];
  const page = pages[pageIndex];
  if (!page || !fields.length) return null;
  const documentUrl = `/api/envelopes/${encodeURIComponent(record.envelopeId)}/document`;
  return (
    <section className="panel space-y-4 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Mapa de campos</h2>
          <p className="text-sm text-(--secondary)">
            Posições no PDF original, sem expor os valores preenchidos.
          </p>
        </div>
        <ShellButton
          variant="secondary"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Fechar prévia" : "Visualizar campos"}
        </ShellButton>
      </div>
      {open && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Página anterior"
                className="btn-quiet size-11"
                disabled={pageIndex === 0}
                onClick={() => setPageIndex((i) => i - 1)}
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <span className="text-sm tabular-nums">
                Página {pageIndex + 1} de {pages.length}
              </span>
              <button
                type="button"
                aria-label="Próxima página"
                className="btn-quiet size-11"
                disabled={pageIndex === pages.length - 1}
                onClick={() => setPageIndex((i) => i + 1)}
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
            <ShellButton
              variant="secondary"
              onClick={() => setShowFields((value) => !value)}
            >
              {showFields ? (
                <EyeOff size={16} aria-hidden="true" />
              ) : (
                <Eye size={16} aria-hidden="true" />
              )}
              {showFields ? "Ocultar campos" : "Mostrar campos"}
            </ShellButton>
          </div>
          <div className="rounded-xl bg-(--surface) p-3 sm:p-6">
            <div
              data-field-viewport
              className="relative mx-auto max-w-3xl overflow-hidden rounded-md bg-white shadow-sm"
              style={{ aspectRatio: `${page.widthPt}/${page.heightPt}` }}
            >
              <PdfPageCanvas
                documentUrl={documentUrl}
                pageNumber={page.pageNumber}
              />
              {showFields &&
                fields
                  .filter((field) => field.page === page.pageNumber)
                  .map((field) => {
                    const index = record.signers.findIndex(
                      (s) => s.id === field.signerId,
                    );
                    const palette = getSignerPalette(Math.max(0, index));
                    const label = labels[field.type] ?? "Campo";
                    const name = record.signers[index]?.name ?? "Participante";
                    return (
                      <div
                        key={field.id}
                        role="img"
                        aria-label={`${name} · ${label} · ${field.filled ? "Preenchido" : "Não preenchido"}`}
                        title={`${name} · ${label}`}
                        className="pointer-events-none absolute flex items-center justify-center overflow-hidden rounded-sm border text-[10px] font-semibold"
                        style={{
                          left: `${field.x * 100}%`,
                          top: `${field.y * 100}%`,
                          width: `${field.width * 100}%`,
                          height: `${field.height * 100}%`,
                          borderColor: palette.color,
                          color: palette.color,
                          backgroundColor: palette.tint,
                        }}
                      >
                        {label}
                      </div>
                    );
                  })}
            </div>
          </div>
          <ul
            className="flex flex-wrap gap-2"
            aria-label="Legenda de participantes"
          >
            {record.signers.map((signer, index) => (
              <li
                key={signer.id}
                className="flex items-center gap-2 rounded-lg border border-(--border) px-3 py-2 text-sm"
              >
                <span
                  className="size-3 rounded-full"
                  style={{ background: getSignerPalette(index).color }}
                  aria-hidden="true"
                />
                {signer.name}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
