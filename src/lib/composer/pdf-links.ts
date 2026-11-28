import { composerLink } from "./link.ts";

type LinkItem = {
  kind: string;
  href?: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
type PageBounds = { width: number; height: number; left: number; top: number };
export type PdfLinkRegion = {
  uri: string;
  rect: [number, number, number, number];
};
const PX_TO_PT = 0.75;

/** Convert measured page-local geometry into PDF coordinates. Merge adjacent
 * words on the same line, never across pages or different destinations. */
export function collectPdfLinkRegions(
  items: readonly LinkItem[],
  bounds: PageBounds,
): PdfLinkRegion[] {
  const regions: PdfLinkRegion[] = [];
  for (const item of items) {
    if ((item.kind !== "text" && item.kind !== "image") || !item.href) continue;
    const uri = composerLink(item.href);
    if (
      !uri ||
      ![item.x, item.y, item.width, item.height].every(Number.isFinite) ||
      item.width <= 0 ||
      item.height <= 0
    )
      continue;
    const x1 = Math.max(0, bounds.left + item.x * PX_TO_PT);
    const x2 = Math.min(
      bounds.width,
      bounds.left + (item.x + item.width) * PX_TO_PT,
    );
    const y1 = Math.max(
      0,
      bounds.height - bounds.top - (item.y + item.height) * PX_TO_PT,
    );
    const y2 = Math.min(
      bounds.height,
      bounds.height - bounds.top - item.y * PX_TO_PT,
    );
    if (x1 >= x2 || y1 >= y2) continue;
    const previous = regions.at(-1);
    if (
      previous?.uri === uri &&
      Math.abs(previous.rect[1] - y1) <= 0.5 &&
      Math.abs(previous.rect[3] - y2) <= 0.5 &&
      x1 >= previous.rect[0] &&
      x1 <= previous.rect[2] + 1
    ) {
      previous.rect[2] = Math.max(previous.rect[2], x2);
      continue;
    }
    regions.push({ uri, rect: [x1, y1, x2, y2] });
    if (regions.length > 2000)
      throw new Error("Documento complexo: muitos links em uma página.");
  }
  return regions;
}

/** URI actions only. Hex strings preserve literal bytes without PDF syntax injection. */
export function appendPdfLinks(
  lib: typeof import("pdf-lib"),
  pdf: import("pdf-lib").PDFDocument,
  page: import("pdf-lib").PDFPage,
  regions: readonly PdfLinkRegion[],
) {
  for (const { uri, rect } of regions) {
    const safe = composerLink(uri);
    if (!safe) continue;
    const hex = Array.from(new TextEncoder().encode(safe), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    const annot = pdf.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: rect,
      Border: [0, 0, 0],
      A: { S: "URI", URI: lib.PDFHexString.of(hex) },
    });
    page.node.addAnnot(pdf.context.register(annot));
  }
}
