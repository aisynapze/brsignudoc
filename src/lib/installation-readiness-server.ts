import { getDb, type DbExecutor } from "./db/connection.ts";
import { readBrLegalProfile } from "./br-legal-profile.ts";
import {
  readSetupState,
  readStoredSettings,
  resolveSettings,
} from "./settings.ts";
import {
  assessInstallation,
  type ReadinessSnapshot,
  type InstallationReadiness,
} from "./installation-readiness.ts";
import type { EnvSource } from "./utils/env.ts";

/** Admin page and CLI only; not a public health endpoint. */
export async function readInstallationReadiness(
  database: DbExecutor = getDb(),
  env: EnvSource = process.env,
): Promise<InstallationReadiness> {
  const snapshot: ReadinessSnapshot = {
    databaseReachable: false,
    appliedMigrations: null,
    setupComplete: null,
    senderConfigured: null,
    supportConfigured: null,
    retentionConfigured: null,
    legalApproved: null,
  };
  try {
    const result = await database.query<{ version: string }>(
      "select version from public.signudoc_migrations",
    );
    snapshot.databaseReachable = true;
    snapshot.appliedMigrations = result.rows.map((row) => row.version);
  } catch {
    try {
      await database.query("select 1");
      snapshot.databaseReachable = true;
    } catch {}
  }
  if (snapshot.databaseReachable) {
    await Promise.all([
      (async () => {
        try {
          snapshot.setupComplete =
            (await readSetupState(database)).status === "complete";
        } catch {}
      })(),
      (async () => {
        try {
          const settings = resolveSettings(
            await readStoredSettings(database),
            env,
          );
          snapshot.senderConfigured = Boolean(settings.senderAddress);
          snapshot.supportConfigured = Boolean(settings.supportAddress);
          snapshot.retentionConfigured = settings.retentionDays !== null;
        } catch {}
      })(),
      (async () => {
        try {
          snapshot.legalApproved = (
            await readBrLegalProfile(database)
          ).approved;
        } catch {}
      })(),
    ]);
  }
  return assessInstallation(env, snapshot);
}
