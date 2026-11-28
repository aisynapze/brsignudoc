import assert from "node:assert/strict";
import test from "node:test";
import { boundedPdfOutputScale } from "./pdfjs-client.ts";

test("PDF backing pixels are bounded while ordinary DPR is preserved", () => {
  assert.equal(boundedPdfOutputScale(600, 800, 2), 2);
  for (const [w, h, dpr] of [
    [4000, 6000, 3],
    [10000, 200, 2],
    [5000, 5000, 4],
  ]) {
    const scale = boundedPdfOutputScale(w!, h!, dpr!);
    assert.ok(Math.max(w!, h!) * scale <= 4096 + 1e-8);
    assert.ok(w! * h! * scale * scale <= 8_000_000 + 1e-8);
  }
  assert.equal(boundedPdfOutputScale(600, 800, NaN), 1);
  assert.throws(() => boundedPdfOutputScale(0, 800, 1), /Invalid/);
});
