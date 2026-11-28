import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isWorkspaceThemePath,
  normalizeThemePreference,
  shouldUseDarkTheme,
  themeInitScript,
} from "./theme.ts";

test("theme supports explicit and system choices without changing signing or legal documents", () => {
  assert.equal(normalizeThemePreference("other"), "system");
  assert.equal(shouldUseDarkTheme("system", true, "/activity"), true);
  assert.equal(shouldUseDarkTheme("light", true, "/dashboard"), false);
  assert.equal(shouldUseDarkTheme("dark", false, "/contacts"), true);
  for (const path of [
    "/sign/opaque",
    "/privacy",
    "/terms",
    "/envelopes/e/prepare",
    "/verify",
    "/download/token",
  ]) {
    assert.equal(isWorkspaceThemePath(path), false);
    assert.equal(shouldUseDarkTheme("dark", true, path), false);
  }
  assert.doesNotThrow(() => new Function(themeInitScript));
});
