export type LayoutField = {
  id: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type LayoutAction =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom"
  | "distribute-x"
  | "distribute-y";

type Axis = "x" | "y";
type Rect = Pick<LayoutField, "x" | "y" | "width" | "height">;
const size = (axis: Axis) => (axis === "x" ? "width" : "height");
const bound = (value: number, length: number) =>
  Math.max(0, Math.min(1 - length, value));

/** Align only explicit same-page selections, keeping their size and metadata. */
export function arrangeFields<T extends LayoutField>(
  fields: T[],
  ids: readonly string[],
  page: number,
  action: LayoutAction,
): T[] {
  const selected = new Set(ids);
  const group = fields.filter(
    (field) => field.page === page && selected.has(field.id),
  );
  const distribute = action === "distribute-x" || action === "distribute-y";
  if (group.length < (distribute ? 3 : 2)) return fields;
  const axis: Axis = ["left", "center", "right", "distribute-x"].includes(
    action,
  )
    ? "x"
    : "y";
  const extent = size(axis);
  const start = Math.min(...group.map((field) => field[axis]));
  const end = Math.max(...group.map((field) => field[axis] + field[extent]));
  const positions = new Map<string, number>();
  if (distribute) {
    const sorted = [...group].sort((a, b) => a[axis] - b[axis]);
    const total = sorted.reduce((sum, field) => sum + field[extent], 0);
    // Do not silently introduce overlaps if there is not enough space.
    if (total > end - start + 1e-9) return fields;
    const gap = Math.max(0, (end - start - total) / (sorted.length - 1));
    let cursor = start;
    for (const field of sorted) {
      positions.set(field.id, bound(cursor, field[extent]));
      cursor += field[extent] + gap;
    }
  } else {
    for (const field of group) {
      const value =
        action === "left" || action === "top"
          ? start
          : action === "right" || action === "bottom"
            ? end - field[extent]
            : (start + end - field[extent]) / 2;
      positions.set(field.id, bound(value, field[extent]));
    }
  }
  return fields.map((field) => {
    const position = positions.get(field.id);
    return position === undefined || Math.abs(position - field[axis]) < 1e-9
      ? field
      : { ...field, [axis]: position };
  });
}

/** Snap a raw drag rectangle, not the last snapped rectangle, in CSS pixels. */
export function snapField(
  raw: Rect,
  field: LayoutField,
  fields: readonly LayoutField[],
  viewport: { width: number; height: number },
  threshold = 6,
): { rect: Rect; guides: Partial<Record<Axis, number>> } {
  const rect = { ...raw };
  const guides: Partial<Record<Axis, number>> = {};
  for (const axis of ["x", "y"] as const) {
    const extent = size(axis);
    const pixels = viewport[extent];
    rect[axis] = bound(raw[axis], raw[extent]);
    if (!Number.isFinite(pixels) || pixels <= 0) continue;
    const targets = [0, 0.5, 1];
    for (const other of fields) {
      if (other.page !== field.page || other.id === field.id) continue;
      targets.push(
        other[axis],
        other[axis] + other[extent] / 2,
        other[axis] + other[extent],
      );
    }
    let closest = threshold / pixels + 1e-12;
    for (const target of targets) {
      for (const offset of [0, raw[extent] / 2, raw[extent]]) {
        const candidate = target - offset;
        if (candidate < -1e-9 || candidate > 1 - raw[extent] + 1e-9) continue;
        const distance = Math.abs(candidate - bound(raw[axis], raw[extent]));
        if (distance >= closest) continue;
        closest = distance;
        rect[axis] = bound(candidate, raw[extent]);
        guides[axis] = target;
      }
    }
  }
  return { rect, guides };
}
