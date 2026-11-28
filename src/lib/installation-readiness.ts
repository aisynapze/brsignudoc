import { isAbsolute } from "node:path";
import { isBackupStoreTheAppStore, readBackupSettings } from "./backup.ts";
import { RELEASE_MIGRATIONS } from "./release-migrations.ts";
import {
  readEnv,
  resolveAppUrl,
  resolveAuthUrl,
  resolveDatabaseUrl,
  type EnvSource,
} from "./utils/env.ts";
import {
  resolveStorageDriver,
  hasBlobCredentials,
} from "./services/storage/driver.ts";
import { resolveEmailDriver } from "./services/email.ts";

export type ReadinessStatus =
  "configured" | "review" | "blocked" | "unverified";
export type ReadinessCheck = {
  id:
    | "database"
    | "migrations"
    | "setup"
    | "https"
    | "auth-secret"
    | "setup-token"
    | "storage"
    | "email"
    | "support"
    | "retention"
    | "backup"
    | "scheduler"
    | "legal"
    | "psc"
    | "a1"
    | "whatsapp";
  status: ReadinessStatus;
};
export type ReadinessSnapshot = {
  databaseReachable: boolean;
  appliedMigrations: readonly string[] | null;
  setupComplete: boolean | null;
  senderConfigured: boolean | null;
  supportConfigured: boolean | null;
  retentionConfigured: boolean | null;
  legalApproved: boolean | null;
};
export type InstallationReadiness = {
  checks: ReadinessCheck[];
  migrationCounts: {
    expected: number;
    applied: number;
    missing: number;
    unexpected: number;
  } | null;
  configurationReadiness: "configured" | "review_required";
  fullBrazilianRelease: "blocked";
};

function safely(check: () => boolean): boolean {
  try {
    return check();
  } catch {
    return false;
  }
}
function httpsOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ? url.origin
      : null;
  } catch {
    return null;
  }
}
function config(flag: boolean): ReadinessStatus {
  return flag ? "configured" : "blocked";
}
function optional(flag: boolean): ReadinessStatus {
  return flag ? "configured" : "review";
}
function observed(flag: boolean | null): ReadinessStatus {
  return flag === null ? "unverified" : config(flag);
}

/** Read-only configuration assessment. Never return raw values, exceptions,
 * credentials or DB rows. Configured is not proof of live functionality. */
export function assessInstallation(
  env: EnvSource,
  snapshot: ReadinessSnapshot,
): InstallationReadiness {
  const expected = new Set<string>(RELEASE_MIGRATIONS);
  const actual =
    snapshot.appliedMigrations === null
      ? null
      : new Set(snapshot.appliedMigrations);
  const migrationCounts = actual
    ? {
        expected: expected.size,
        applied: [...expected].filter((v) => actual.has(v)).length,
        missing: [...expected].filter((v) => !actual.has(v)).length,
        unexpected: [...actual].filter((v) => !expected.has(v)).length,
      }
    : null;
  const storage = safely(() => {
    const driver = resolveStorageDriver(env);
    return driver === "blob"
      ? hasBlobCredentials(env)
      : env.VERCEL !== "1" &&
          isAbsolute(readEnv(env, "STORAGE_LOCAL_DIR") ?? "");
  });
  const email = safely(
    () =>
      resolveEmailDriver(env) === "resend" &&
      Boolean(readEnv(env, "RESEND_API_KEY")) &&
      (Boolean(readEnv(env, "RESEND_FROM_EMAIL")) ||
        snapshot.senderConfigured === true),
  );
  const schedulerSecrets = [
    readEnv(env, "CRON_SECRET"),
    readEnv(env, "RETENTION_JOB_SECRET"),
  ].filter((secret): secret is string => Boolean(secret));
  const backupSettings = readBackupSettings(env);
  const checks: ReadinessCheck[] = [
    {
      id: "database",
      status: config(
        snapshot.databaseReachable &&
          safely(() => Boolean(resolveDatabaseUrl(env))),
      ),
    },
    {
      id: "migrations",
      status: migrationCounts
        ? config(
            migrationCounts.missing === 0 && migrationCounts.unexpected === 0,
          )
        : "unverified",
    },
    { id: "setup", status: observed(snapshot.setupComplete) },
    {
      id: "https",
      status: config(
        safely(() => {
          const app = httpsOrigin(resolveAppUrl(env));
          return app !== null && app === httpsOrigin(resolveAuthUrl(env));
        }),
      ),
    },
    {
      id: "auth-secret",
      status: config((readEnv(env, "BETTER_AUTH_SECRET")?.length ?? 0) >= 32),
    },
    {
      id: "setup-token",
      status: optional((readEnv(env, "SETUP_TOKEN")?.length ?? 0) >= 32),
    },
    { id: "storage", status: optional(storage) },
    { id: "email", status: config(email) },
    { id: "support", status: observed(snapshot.supportConfigured) },
    {
      id: "retention",
      status:
        snapshot.retentionConfigured === null
          ? "unverified"
          : optional(snapshot.retentionConfigured),
    },
    {
      id: "backup",
      status: optional(
        safely(
          () =>
            resolveStorageDriver(env) === "blob" &&
            backupSettings !== null &&
            backupSettings.token !== readEnv(env, "BLOB_READ_WRITE_TOKEN") &&
            !isBackupStoreTheAppStore(backupSettings, env),
        ),
      ),
    },
    {
      id: "scheduler",
      status: config(
        schedulerSecrets.length > 0 &&
          schedulerSecrets.every(
            (secret) =>
              secret.length >= 32 &&
              secret !== readEnv(env, "BETTER_AUTH_SECRET") &&
              secret !== readEnv(env, "SETUP_TOKEN"),
          ),
      ),
    },
    { id: "legal", status: observed(snapshot.legalApproved) },
    { id: "psc", status: "blocked" },
    { id: "a1", status: "blocked" },
    { id: "whatsapp", status: "blocked" },
  ];
  const required = new Set<ReadinessCheck["id"]>([
    "database",
    "migrations",
    "setup",
    "https",
    "auth-secret",
    "setup-token",
    "storage",
    "email",
    "support",
    "scheduler",
  ]);
  const configurationReadiness = checks.every(
    (check) => !required.has(check.id) || check.status === "configured",
  )
    ? "configured"
    : "review_required";
  return {
    checks,
    migrationCounts,
    configurationReadiness,
    fullBrazilianRelease: "blocked",
  };
}
