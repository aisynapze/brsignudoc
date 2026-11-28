import { queryOne, type DbPool } from "./db/connection.ts";

/** The synthetic completion harness may mutate only a disposable test DB.
 * There is no production runtime/route capable of calling this harness.
 */
export async function requireDisposableA1Database(
  database: DbPool,
): Promise<void> {
  if (!process.env.NODE_TEST_CONTEXT)
    throw new Error("Local A1 completion is not activated.");
  const row = await queryOne<{ name: string }>(
    database,
    "select current_database() as name",
  );
  if (!row?.name.toLowerCase().includes("e2e"))
    throw new Error("Local A1 completion requires a disposable test database.");
}
