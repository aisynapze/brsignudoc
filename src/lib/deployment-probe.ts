import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, rm, stat } from "node:fs/promises";
import path from "node:path";
import { createLocalStorageService } from "./services/storage/local.ts";
import { resolveStorageDriver } from "./services/storage/driver.ts";
import {
  readEnv,
  resolveAppUrl,
  resolveAuthUrl,
  type EnvSource,
} from "./utils/env.ts";

export type ProbeResult = {
  check: "https" | "local-storage";
  outcome: "passed" | "failed" | "not_applicable";
};
function digest(data: Uint8Array) {
  return createHash("sha256").update(data).digest("hex");
}

/** Explicit operator CLI only. Normal requests and readiness never make network calls. */
export async function probeHttps(
  env: EnvSource,
  request: typeof fetch = fetch,
): Promise<ProbeResult> {
  const fail: ProbeResult = { check: "https", outcome: "failed" };
  try {
    const app = new URL(resolveAppUrl(env) ?? "");
    const auth = new URL(resolveAuthUrl(env) ?? "");
    if (
      [app, auth].some(
        (url) =>
          url.protocol !== "https:" ||
          url.username ||
          url.password ||
          url.pathname !== "/" ||
          url.search ||
          url.hash,
      ) ||
      app.origin !== auth.origin ||
      ["localhost", "127.0.0.1", "[::1]"].includes(app.hostname)
    )
      return fail;
    // Fixed public, read-only paths. No cookies, tokens, real signing links or redirects.
    for (const route of ["/verify", "/sign/invalid-production-probe-link"]) {
      const response = await request(new URL(route, app), {
        redirect: "manual",
        credentials: "omit",
        signal: AbortSignal.timeout(10000),
        headers: { accept: "text/html", "cache-control": "no-cache" },
      });
      try {
        if (
          !response.ok ||
          !response.headers.get("content-type")?.includes("text/html") ||
          !/max-age\s*=\s*[1-9][0-9]*/i.test(
            response.headers.get("strict-transport-security") ?? "",
          ) ||
          response.headers.get("x-content-type-options")?.toLowerCase() !==
            "nosniff" ||
          !/(?:^|;)\s*frame-ancestors\s+'none'\s*(?:;|$)/i.test(
            response.headers.get("content-security-policy") ?? "",
          )
        )
          return fail;
        if (
          route.startsWith("/sign/") &&
          response.headers.get("referrer-policy") !== "no-referrer"
        )
          return fail;
      } finally {
        await response.body?.cancel();
      }
    }
    return { check: "https", outcome: "passed" };
  } catch {
    return fail;
  }
}

/** Exercise actual filesystem writes in a fresh private scratch directory.
 * Never touch an existing document or claim that this proves durable volumes. */
export async function probeLocalStorage(env: EnvSource): Promise<ProbeResult> {
  const fail: ProbeResult = { check: "local-storage", outcome: "failed" };
  let scratch: string | undefined;
  let outcome: ProbeResult = fail;
  try {
    if (resolveStorageDriver(env) !== "local")
      return { check: "local-storage", outcome: "not_applicable" };
    const root = readEnv(env, "STORAGE_LOCAL_DIR");
    if (
      env.VERCEL === "1" ||
      !root ||
      !path.isAbsolute(root) ||
      !(await stat(root)).isDirectory()
    )
      return fail;
    scratch = await mkdtemp(path.join(root, ".release-probe-"));
    const key = "synthetic.pdf",
      bytes = randomBytes(128);
    const writer = createLocalStorageService({ rootDir: scratch, env });
    await writer.putObject({
      key,
      body: bytes,
      contentType: "application/pdf",
      keepExisting: true,
    });
    // Reopen via a separate driver instance, verify exact bytes and metadata.
    const reader = createLocalStorageService({ rootDir: scratch, env });
    const head = await reader.headObject(key);
    const file = await reader.getObject(key);
    if (
      !head.exists ||
      head.contentLength !== bytes.length ||
      file.contentType !== "application/pdf" ||
      digest(file.body) !== digest(bytes)
    )
      return fail;
    await reader.deleteObject(key);
    if ((await reader.headObject(key)).exists) return fail;
    outcome = { check: "local-storage", outcome: "passed" };
  } catch {
    outcome = fail;
  } finally {
    if (scratch) {
      try {
        await rm(scratch, { recursive: true, force: true });
      } catch {
        outcome = fail;
      }
    }
  }
  return outcome;
}
