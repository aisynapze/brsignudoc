import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_LOCALE } from "./locale.ts";

test("Brazilian Portuguese is the default locale", () => {
  assert.equal(DEFAULT_LOCALE, "pt-BR");
  assert.deepEqual(Intl.DateTimeFormat.supportedLocalesOf(DEFAULT_LOCALE), [
    "pt-BR",
  ]);
  assert.equal(new Intl.NumberFormat(DEFAULT_LOCALE).format(1234.5), "1.234,5");
});
