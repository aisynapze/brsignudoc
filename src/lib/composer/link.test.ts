import assert from "node:assert/strict";
import { test } from "node:test";
import { composerLink } from "./link.ts";

test("explicit supported links are normalized", () => {
  assert.equal(
    composerLink(" https://example.com/path "),
    "https://example.com/path",
  );
  assert.equal(
    composerLink("mailto:contato@example.com"),
    "mailto:contato@example.com",
  );
  assert.equal(composerLink("tel:+5511999999999"), "tel:+5511999999999");
});

test("unsafe, ambiguous, credential-bearing and header-bearing URLs are rejected", () => {
  for (const value of [
    "",
    "example.com",
    "//example.com",
    "javascript:alert(1)",
    "data:text/html,x",
    "https://user:pass@example.com",
    "https://exa mple.com",
    "mailto:a@example.com?bcc=b@example.com",
    "tel:abc",
    "file:///tmp/a",
  ]) {
    assert.equal(composerLink(value), null, value);
  }
});

test("encoded control characters and excessive URI lengths are refused", () => {
  assert.equal(
    composerLink("mailto:a@example.test%0d%0aBcc:b@example.test"),
    null,
  );
  assert.equal(composerLink("https://example.test/" + "a".repeat(2048)), null);
});
