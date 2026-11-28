import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readdir, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { probeHttps, probeLocalStorage } from "./deployment-probe.ts";

const env = {
  APP_URL: "https://sign.example.test",
  BETTER_AUTH_URL: "https://sign.example.test",
};
const headers = {
  "content-type": "text/html",
  "strict-transport-security": "max-age=31536000",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
};
test("HTTPS probe checks only fixed anonymous public paths and returns no secrets", async () => {
  const seen: string[] = [];
  const request: typeof fetch = async (input, init) => {
    seen.push(String(input));
    assert.equal(init?.redirect, "manual");
    assert.equal(init?.credentials, "omit");
    assert.equal(new Headers(init?.headers).has("authorization"), false);
    return new Response("fixture", { headers });
  };
  assert.deepEqual(await probeHttps(env, request), {
    check: "https",
    outcome: "passed",
  });
  assert.deepEqual(seen, [
    "https://sign.example.test/verify",
    "https://sign.example.test/sign/invalid-production-probe-link",
  ]);
});
test("origin mismatch, redirect, missing security header and TLS failure fail closed", async () => {
  const never: typeof fetch = async () => {
    assert.fail("invalid configuration should not make a request");
  };
  for (const bad of [
    { ...env, APP_URL: "http://sign.example.test" },
    { ...env, BETTER_AUTH_URL: "https://other.example.test" },
    { ...env, APP_URL: "https://secret@sign.example.test" },
  ])
    assert.equal((await probeHttps(bad, never)).outcome, "failed");
  for (const response of [
    new Response(null, {
      status: 302,
      headers: { location: "https://other.example.test" },
    }),
    new Response("fixture", {
      headers: { ...headers, "strict-transport-security": "max-age=0" },
    }),
    new Response("fixture", {
      headers: { ...headers, "content-security-policy": "frame-ancestors *" },
    }),
  ]) {
    assert.equal(
      (await probeHttps(env, async () => response)).outcome,
      "failed",
    );
  }
  assert.equal(
    (
      await probeHttps(env, async () => {
        throw new Error("private fixture");
      })
    ).outcome,
    "failed",
  );
});
test("real filesystem probe reopens exact bytes and removes only its own scratch", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "brsignudoc-storage-e2e-"));
  try {
    await writeFile(path.join(root, "existing.pdf"), "untouched");
    assert.deepEqual(
      await probeLocalStorage({
        STORAGE_DRIVER: "local",
        STORAGE_LOCAL_DIR: root,
      }),
      { check: "local-storage", outcome: "passed" },
    );
    assert.deepEqual(await readdir(root), ["existing.pdf"]);
    assert.equal(
      await readFile(path.join(root, "existing.pdf"), "utf8"),
      "untouched",
    );
    assert.equal(
      (
        await probeLocalStorage({
          STORAGE_DRIVER: "local",
          STORAGE_LOCAL_DIR: path.join(root, "missing"),
        })
      ).outcome,
      "failed",
    );
    assert.equal(
      (await probeLocalStorage({ STORAGE_DRIVER: "blob" })).outcome,
      "not_applicable",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
