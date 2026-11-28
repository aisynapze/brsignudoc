import assert from "node:assert/strict";
import test from "node:test";
import * as lib from "pdf-lib";
import { collectPdfLinkRegions, appendPdfLinks } from "./pdf-links.ts";

const bounds = { width: 600, height: 800, left: 40, top: 50 };
const item = {
  kind: "text",
  href: "https://example.test/a",
  x: 10,
  y: 20,
  width: 20,
  height: 12,
};

test("adjacent link words merge but separate lines and destinations remain distinct", () => {
  const regions = collectPdfLinkRegions(
    [
      item,
      { ...item, x: 30 },
      { ...item, x: 50, href: "https://example.test/b" },
      { ...item, y: 40 },
    ],
    bounds,
  );
  assert.equal(regions.length, 3);
  assert.deepEqual(regions[0], {
    uri: item.href,
    rect: [47.5, 726, 77.5, 735],
  });
  assert.equal(regions[1].uri, "https://example.test/b");
  assert.equal(regions[2].rect[3], 720);
});

test("invalid destinations and geometry cannot create PDF actions", () => {
  assert.deepEqual(
    collectPdfLinkRegions(
      [
        { ...item, href: "javascript:alert(1)" },
        { ...item, href: "https://user:password@example.test" },
        { ...item, href: "mailto:a@example.test%0d%0aBcc:b@example.test" },
        { ...item, width: NaN },
        { ...item, x: 10000 },
        { ...item, kind: "fill" },
      ],
      bounds,
    ),
    [],
  );
});

test("PDF save/load preserves safe URI annotations and page isolation", async () => {
  const pdf = await lib.PDFDocument.create();
  const first = pdf.addPage([600, 800]);
  pdf.addPage([600, 800]);
  const regions = collectPdfLinkRegions(
    [item, { ...item, href: "https://example.test/a(b)?q=1&v=2", y: 50 }],
    bounds,
  );
  appendPdfLinks(lib, pdf, first, regions);
  const reopened = await lib.PDFDocument.load(await pdf.save());
  const annotations = reopened.getPage(0).node.Annots();
  assert.equal(annotations?.size(), 2);
  const link = annotations!.lookup(1, lib.PDFDict);
  assert.equal(
    link.lookup(lib.PDFName.of("Subtype"), lib.PDFName).asString(),
    "/Link",
  );
  const action = link.lookup(lib.PDFName.of("A"), lib.PDFDict);
  assert.equal(
    action.lookup(lib.PDFName.of("S"), lib.PDFName).asString(),
    "/URI",
  );
  assert.equal(
    new TextDecoder().decode(
      action.lookup(lib.PDFName.of("URI"), lib.PDFHexString).asBytes(),
    ),
    "https://example.test/a(b)?q=1&v=2",
  );
  assert.equal(reopened.getPage(1).node.Annots()?.size() ?? 0, 0);
});
