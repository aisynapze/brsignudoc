type NavigableField = {
  id: string;
  page: number;
  x: number;
  y: number;
  required: boolean;
  type: string;
  groupId?: string;
};

export function orderedSigningFields<T extends NavigableField>(
  fields: readonly T[],
): T[] {
  const groups = new Set<string>();
  return fields
    .filter((field) => field.type !== "name" && field.type !== "date")
    .sort(
      (a, b) =>
        a.page - b.page || a.y - b.y || a.x - b.x || a.id.localeCompare(b.id),
    )
    .filter((field) => {
      if (field.type !== "radio" || !field.groupId) return true;
      if (groups.has(field.groupId)) return false;
      groups.add(field.groupId);
      return true;
    });
}

/** Prefer invalid entries, then the first required incomplete answer in
 * reading order. Auto-filled fields are never interactive destinations. */
export function findNextSigningField<T extends NavigableField>(
  fields: readonly T[],
  isComplete: (field: T) => boolean,
  isInvalid: (field: T) => boolean,
): T | undefined {
  const ordered = orderedSigningFields(fields);
  return (
    ordered.find(isInvalid) ??
    ordered.find((field) => field.required && !isComplete(field))
  );
}

export function signingFieldStatus(
  required: boolean,
  complete: boolean,
  invalid: boolean,
): "Corrigir" | "Preenchido" | "Obrigatório" | "Opcional" {
  return invalid
    ? "Corrigir"
    : complete
      ? "Preenchido"
      : required
        ? "Obrigatório"
        : "Opcional";
}
