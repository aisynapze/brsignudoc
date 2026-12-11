import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_LOCALE,
  formatBrCount,
  formatBrReminderInterval,
  formatBrUtcDate,
  formatBrUtcTimestamp,
  formatSigningDate,
} from "./locale.ts";

test("Brazilian Portuguese is the default locale", () => {
  assert.equal(DEFAULT_LOCALE, "pt-BR");
  assert.deepEqual(Intl.DateTimeFormat.supportedLocalesOf(DEFAULT_LOCALE), [
    "pt-BR",
  ]);
  assert.equal(new Intl.NumberFormat(DEFAULT_LOCALE).format(1234.5), "1.234,5");
});

test("localized UTC dates retain the original instant and calendar day", () => {
  const timestamp = Date.UTC(2026, 0, 1, 1, 30) / 1000;
  assert.equal(formatBrUtcDate(timestamp), "01/01/2026");
  assert.match(
    formatBrUtcTimestamp(timestamp),
    /1 de janeiro de 2026.*01:30 UTC$/,
  );
});

test("Portuguese counts support explicit singular and plural forms", () => {
  assert.equal(formatBrCount(0, "campo", "campos"), "0 campos");
  assert.equal(formatBrCount(1, "signatário", "signatários"), "1 signatário");
  assert.equal(formatBrCount(1234, "campo", "campos"), "1.234 campos");
});

test("Portuguese reminder labels preserve each numeric choice", () => {
  assert.equal(formatBrReminderInterval(null), "Desativados");
  assert.equal(formatBrReminderInterval(1), "Todos os dias");
  assert.equal(formatBrReminderInterval(7), "Toda semana");
  assert.equal(formatBrReminderInterval(2), "A cada 2 dias");
});

test("signing dates use Portuguese and the signer's calendar day at midnight", () => {
  const timestamp = Date.UTC(2026, 0, 1, 1, 30) / 1000;
  assert.equal(formatSigningDate(timestamp, 180), "31 de dezembro de 2025");
  assert.equal(formatSigningDate(timestamp, 0), "1 de janeiro de 2026");
});
