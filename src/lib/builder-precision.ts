export type PrecisionField = {
  id: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  type: string;
  groupId?: string;
};

type Rect = Pick<PrecisionField, "x" | "y" | "width" | "height">;
type Page = { widthPt: number; heightPt: number };

/** Convert top-left PDF points without silently clamping invalid input. */
export function rectFromPoints(
  points: Rect,
  page: Page,
  minimum: { width: number; height: number },
): Rect | null {
  if (
    ![
      page.widthPt,
      page.heightPt,
      points.x,
      points.y,
      points.width,
      points.height,
    ].every(Number.isFinite) ||
    page.widthPt <= 0 ||
    page.heightPt <= 0
  )
    return null;
  const rect = {
    x: points.x / page.widthPt,
    y: points.y / page.heightPt,
    width: points.width / page.widthPt,
    height: points.height / page.heightPt,
  };
  if (
    rect.x < 0 ||
    rect.y < 0 ||
    rect.width < minimum.width ||
    rect.height < minimum.height ||
    rect.x + rect.width > 1 + 1e-9 ||
    rect.y + rect.height > 1 + 1e-9
  )
    return null;
  return rect;
}

/** Copy complete radio groups only; never attach copies to the original group. */
export function duplicatePageFields<T extends PrecisionField>(
  fields: readonly T[],
  ids: readonly string[],
  page: number,
  dimensions: Page,
  newId: () => string,
): T[] | null {
  const selected = new Set(ids);
  const group = fields.filter(
    (field) => field.page === page && selected.has(field.id),
  );
  if (
    !group.length ||
    group.length !== selected.size ||
    dimensions.widthPt <= 0 ||
    dimensions.heightPt <= 0
  )
    return null;
  const radioGroups = new Set(
    group
      .filter((field) => field.type === "radio")
      .map((field) => field.groupId),
  );
  if (
    radioGroups.has(undefined) ||
    fields.some(
      (field) =>
        field.type === "radio" &&
        radioGroups.has(field.groupId) &&
        !selected.has(field.id),
    )
  )
    return null;
  const right = Math.max(...group.map((field) => field.x + field.width));
  const bottom = Math.max(...group.map((field) => field.y + field.height));
  const left = Math.min(...group.map((field) => field.x));
  const top = Math.min(...group.map((field) => field.y));
  const dx =
    right + 12 / dimensions.widthPt <= 1
      ? 12 / dimensions.widthPt
      : left >= 12 / dimensions.widthPt
        ? -12 / dimensions.widthPt
        : 0;
  const dy =
    bottom + 12 / dimensions.heightPt <= 1
      ? 12 / dimensions.heightPt
      : top >= 12 / dimensions.heightPt
        ? -12 / dimensions.heightPt
        : 0;
  if (!dx && !dy) return null;
  const groupIds = new Map<string, string>();
  return group.map((field) => {
    let groupId = field.groupId;
    if (field.type === "radio" && groupId) {
      const existing = groupIds.get(groupId);
      if (existing) groupId = existing;
      else {
        const original = groupId;
        groupId = newId();
        groupIds.set(original, groupId);
      }
    }
    return { ...field, id: newId(), groupId, x: field.x + dx, y: field.y + dy };
  });
}

/** Translate selected fields together, preserving spacing and clamping the
 * entire selection to the page rather than distorting it field by field. */
export function movePageSelection<T extends PrecisionField>(
  fields: readonly T[],
  ids: readonly string[],
  page: number,
  dimensions: Page,
  dxPt: number,
  dyPt: number,
): T[] | null {
  const selected = new Set(ids);
  const group = fields.filter(
    (field) => selected.has(field.id) && field.page === page,
  );
  if (
    !group.length ||
    group.length !== selected.size ||
    ![dimensions.widthPt, dimensions.heightPt, dxPt, dyPt].every(
      Number.isFinite,
    ) ||
    dimensions.widthPt <= 0 ||
    dimensions.heightPt <= 0
  )
    return null;
  const left = Math.min(...group.map((field) => field.x));
  const top = Math.min(...group.map((field) => field.y));
  const right = Math.max(...group.map((field) => field.x + field.width));
  const bottom = Math.max(...group.map((field) => field.y + field.height));
  const dx = Math.max(-left, Math.min(1 - right, dxPt / dimensions.widthPt));
  const dy = Math.max(-top, Math.min(1 - bottom, dyPt / dimensions.heightPt));
  if (Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) return null;
  return fields.map((field) =>
    selected.has(field.id)
      ? { ...field, x: field.x + dx, y: field.y + dy }
      : field,
  );
}

/** Copy fields to a different page using normalized positions and sizes.
 * Preserve complete radio groups, allocating fresh field and group identities.
 * Never silently change source fields, or place a partial radio group. */
export function copySelectionToPage<T extends PrecisionField>(
  fields: readonly T[],
  ids: readonly string[],
  sourcePage: number,
  targetPage: number,
  newId: () => string,
): T[] | null {
  if (
    !Number.isInteger(targetPage) ||
    targetPage < 1 ||
    sourcePage === targetPage
  )
    return null;
  const selected = new Set(ids);
  const group = fields.filter(
    (field) => selected.has(field.id) && field.page === sourcePage,
  );
  if (!group.length || group.length !== selected.size) return null;
  const radioGroups = new Set(
    group
      .filter((field) => field.type === "radio")
      .map((field) => field.groupId),
  );
  if (
    radioGroups.has(undefined) ||
    fields.some(
      (field) =>
        field.type === "radio" &&
        radioGroups.has(field.groupId) &&
        !selected.has(field.id),
    )
  )
    return null;
  const groupIds = new Map<string, string>();
  return group.map((field) => {
    let groupId = field.groupId;
    if (field.type === "radio" && groupId) {
      const original = groupId;
      groupId = groupIds.get(original) ?? newId();
      groupIds.set(original, groupId);
    }
    return { ...field, id: newId(), page: targetPage, groupId };
  });
}
