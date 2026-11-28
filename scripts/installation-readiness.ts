import { resolveDatabaseUrl } from "../src/lib/utils/env.ts";
import { readInstallationReadiness } from "../src/lib/installation-readiness-server.ts";
import pg from "pg";
import { existsSync } from "node:fs";
for (const file of [".env.local", ".env"])
  if (existsSync(file)) process.loadEnvFile(file);
let pool: pg.Pool | undefined;
try {
  const connectionString = resolveDatabaseUrl();
  if (!connectionString) throw new Error();
  pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
  });
  const report = await readInstallationReadiness(pool);
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  process.exitCode = report.fullBrazilianRelease === "blocked" ? 2 : 0;
} catch {
  process.stderr.write(
    "Não foi possível executar o diagnóstico da instalação.\n",
  );
  process.exitCode = 2;
} finally {
  await pool?.end();
}
