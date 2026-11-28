import { existsSync } from "node:fs";
import { probeHttps, probeLocalStorage } from "../src/lib/deployment-probe.ts";

for (const file of [".env.local", ".env"])
  if (existsSync(file)) process.loadEnvFile(file);
const args = process.argv.slice(2).filter((arg) => arg !== "--");
if (args.length !== 1 || !["--https", "--local-storage"].includes(args[0]!)) {
  process.stderr.write("Use --https ou --local-storage explicitamente.\n");
  process.exitCode = 2;
} else {
  const result = await (args[0] === "--https"
    ? probeHttps(process.env)
    : probeLocalStorage(process.env));
  process.stdout.write(JSON.stringify(result) + "\n");
  process.exitCode = result.outcome === "passed" ? 0 : 2;
}
