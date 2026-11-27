type NavigableField = { id: string; page: number; x: number; y: number; required: boolean; type: string };

/** Prefer invalid entries, then the first required incomplete answer in
 * reading order. Auto-filled fields are never interactive destinations. */
export function findNextSigningField<T extends NavigableField>(
  fields: readonly T[],
  isComplete: (field: T) => boolean,
  isInvalid: (field: T) => boolean,
): T | undefined {
  const ordered = fields.filter(field => field.type !== "name" && field.type !== "date")
    .sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
  return ordered.find(isInvalid) ?? ordered.find(field => field.required && !isComplete(field));
}
