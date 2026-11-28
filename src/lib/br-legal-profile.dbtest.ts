import assert from "node:assert/strict";
import { test } from "node:test";
import { openTestDatabase } from "./db/test-database.ts";
import { withTransaction } from "./db/connection.ts";
import { readBrLegalProfile, saveBrLegalProfile } from "./br-legal-profile.ts";

test("first legal profile write is serialized, stale writes fail and rollback leaves the prior draft intact", async () => {
  const db = await openTestDatabase();
  const previous = await db.query(
    "SELECT profile, updated_at FROM public.br_legal_profile WHERE id",
  );
  const profile = {
    operatorName: "Operador de teste",
    controllerName: "Controlador de teste",
    privacyEmail: "privacy@example.test",
    terms: "Minuta de termos",
    privacy: "Minuta de privacidade",
    permittedUse: "Minuta de usos",
  };
  try {
    await db.query("DELETE FROM public.br_legal_profile WHERE id");
    const results = await Promise.all([
      withTransaction((tx) => saveBrLegalProfile(profile, null, tx), db),
      withTransaction(
        (tx) =>
          saveBrLegalProfile({ ...profile, terms: "Outra minuta" }, null, tx),
        db,
      ),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    const saved = await readBrLegalProfile(db);
    assert.ok(saved.digest);
    assert.ok(saved.reviewDigest);
    assert.equal(saved.approved, false);
    assert.equal(
      await withTransaction((tx) => saveBrLegalProfile(profile, null, tx), db),
      null,
    );
    await assert.rejects(
      withTransaction(async (tx) => {
        const changed = await saveBrLegalProfile(
          { ...profile, privacy: "Alterada" },
          saved.digest,
          tx,
        );
        assert.ok(changed);
        throw new Error("simulated audit failure");
      }, db),
      /simulated audit failure/,
    );
    assert.deepEqual(await readBrLegalProfile(db), saved);
  } finally {
    await db.query("DELETE FROM public.br_legal_profile WHERE id");
    if (previous.rows[0]) {
      await db.query(
        "INSERT INTO public.br_legal_profile (id, profile, updated_at) VALUES (true, $1::jsonb, $2)",
        [JSON.stringify(previous.rows[0].profile), previous.rows[0].updated_at],
      );
    }
    await db.end();
  }
});
