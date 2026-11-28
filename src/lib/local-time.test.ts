import assert from "node:assert/strict";
import test from "node:test";

import { formatLocalTime } from "./local-time.ts";

const unix = (iso: string) => Date.parse(iso) / 1000;

test("pt-BR viewer time names the offset and preserves the instant", () => {
  const at = unix("2026-11-18T23:00:23Z");
  assert.match(
    formatLocalTime(at, "shortDateTime", "America/Sao_Paulo"),
    /20:00.*GMT-3$/,
  );
  assert.match(
    formatLocalTime(at, "shortDateTime", "America/Manaus"),
    /19:00.*GMT-4$/,
  );
  assert.match(
    formatLocalTime(at, "shortDateTime", "UTC"),
    /23:00.*GMT(?:\+0)?$/,
  );
});

test("the reader's calendar date can differ from UTC", () => {
  const at = unix("2026-12-19T02:00:00Z");
  assert.equal(
    formatLocalTime(at, "date", "America/Sao_Paulo"),
    "18 de dezembro de 2026",
  );
  assert.equal(formatLocalTime(at, "date", "UTC"), "19 de dezembro de 2026");
  assert.match(
    formatLocalTime(at, "dateTime", "America/Sao_Paulo"),
    /23:00.*GMT-3$/,
  );
});

test("repeated DST hours have distinct offsets", () => {
  assert.match(
    formatLocalTime(
      unix("2026-11-01T05:30:00Z"),
      "shortDateTime",
      "America/Detroit",
    ),
    /01:30.*GMT-4$/,
  );
  assert.match(
    formatLocalTime(
      unix("2026-11-01T06:30:00Z"),
      "shortDateTime",
      "America/Detroit",
    ),
    /01:30.*GMT-5$/,
  );
});
