import { fieldPlacementListSchema } from "./schemas/field.ts";
import type { TemplateRole } from "./schemas/template.ts";
import type { FieldPlacement } from "./schemas/field.ts";

export type TemplatePreviewPage = {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
};
export type TemplatePreviewField = Pick<
  FieldPlacement,
  "type" | "page" | "x" | "y" | "width" | "height" | "required" | "signerId"
> & { id: string };
export type TemplatePreview = {
  pages: TemplatePreviewPage[];
  fields: TemplatePreviewField[];
};

/** Original-document geometry only. Never project stored answers or keys. */
export function projectTemplatePreview(
  pages: readonly TemplatePreviewPage[],
  roles: readonly TemplateRole[],
  rawFields: unknown,
): TemplatePreview | null {
  if (
    !pages.length ||
    pages.some(
      (page, index) =>
        page.pageNumber !== index + 1 ||
        !Number.isFinite(page.widthPt) ||
        !Number.isFinite(page.heightPt) ||
        page.widthPt <= 0 ||
        page.heightPt <= 0,
    )
  )
    return null;
  const parsed = fieldPlacementListSchema.safeParse(rawFields);
  if (!parsed.success) return null;
  const roleIds = new Set(roles.map((role) => role.id));
  if (
    parsed.data.some(
      (field) => !roleIds.has(field.signerId) || field.page > pages.length,
    )
  )
    return null;
  return {
    pages: pages.map(({ pageNumber, widthPt, heightPt }) => ({
      pageNumber,
      widthPt,
      heightPt,
    })),
    fields: parsed.data.map(
      ({ type, page, x, y, width, height, required, signerId }, index) => ({
        id: "field-" + index,
        type,
        page,
        x,
        y,
        width,
        height,
        required,
        signerId,
      }),
    ),
  };
}

/** Read-only inspection groups only geometry already authorized for preview. */
export function templateFieldPages(
  preview: TemplatePreview,
  roleId: string,
  requiredOnly: boolean,
): {
  pageNumber: number;
  fields: TemplatePreviewField[];
  requiredCount: number;
}[] {
  const byPage = new Map<number, TemplatePreviewField[]>();
  for (const field of preview.fields) {
    if (
      (roleId && field.signerId !== roleId) ||
      (requiredOnly && !field.required)
    )
      continue;
    const list = byPage.get(field.page) ?? [];
    list.push(field);
    byPage.set(field.page, list);
  }
  return preview.pages.map((page) => {
    const fields = (byPage.get(page.pageNumber) ?? []).sort(
      (a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id),
    );
    return {
      pageNumber: page.pageNumber,
      fields,
      requiredCount: fields.filter((field) => field.required).length,
    };
  });
}
