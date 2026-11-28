"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { rectFromPoints, type PrecisionField } from "@/lib/builder-precision";

type Rect = Pick<PrecisionField, "x" | "y" | "width" | "height">;
type Props = {
  field: PrecisionField;
  page: { widthPt: number; heightPt: number };
  minimum: { width: number; height: number };
  disabled: boolean;
  onApply: (rect: Rect) => void;
};

const axes = [
  ["x", "X"],
  ["y", "Y"],
  ["width", "Largura"],
  ["height", "Altura"],
] as const;

export function FieldPrecisionEditor({
  field,
  page,
  minimum,
  disabled,
  onApply,
}: Props) {
  const [draft, setDraft] = useState(() => ({
    x: String(Number((field.x * page.widthPt).toFixed(6))),
    y: String(Number((field.y * page.heightPt).toFixed(6))),
    width: String(Number((field.width * page.widthPt).toFixed(6))),
    height: String(Number((field.height * page.heightPt).toFixed(6))),
  }));
  const [error, setError] = useState("");
  function apply() {
    if (disabled) return;
    const values = {
      x: Number(draft.x),
      y: Number(draft.y),
      width: Number(draft.width),
      height: Number(draft.height),
    };
    const rect = Object.values(draft).every((value) => value.trim())
      ? rectFromPoints(values, page, minimum)
      : null;
    if (!rect) {
      setError(
        "Informe dimensões válidas dentro da página e do tamanho mínimo do campo.",
      );
      return;
    }
    setError("");
    onApply(rect);
  }
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3 rounded-xl border border-(--border) p-3"
    >
      <legend className="px-1 text-xs font-semibold text-(--secondary)">
        Posição e tamanho (pt)
      </legend>
      <p className="text-xs text-(--secondary)">
        Coordenadas a partir do canto superior esquerdo. Página de{" "}
        {page.widthPt.toFixed(1)} × {page.heightPt.toFixed(1)} pt.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {axes.map(([axis, label]) => (
          <label key={axis} className="grid min-w-0 gap-1 text-xs font-medium">
            {label} (pt)
            <input
              type="number"
              step="any"
              inputMode="decimal"
              className="field-input min-w-0 w-full"
              value={draft[axis]}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  [axis]: event.target.value,
                }));
                setError("");
              }}
            />
          </label>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-(--danger)">
          {error}
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={apply}
        disabled={disabled}
      >
        Aplicar posição e tamanho
      </Button>
    </fieldset>
  );
}
