import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { openTestDatabase } from "./db/test-database.ts";
import { searchCommandsForUser } from "./command.ts";

test("command results search all owned rows before limiting and never return other accounts or recipient addresses", async () => {
  const db = await openTestDatabase();
  const mine = randomUUID(),
    theirs = randomUUID(),
    target = randomUUID(),
    foreign = randomUUID(),
    template = randomUUID();
  const email = "private-search@example.test";
  try {
    for (const id of [mine, theirs])
      await db.query(
        'INSERT INTO public."user" (id,name,email) VALUES ($1,$2,$3)',
        [id, "Command fixture", id + "@example.test"],
      );
    for (const [id, owner, title, at] of [
      [target, mine, "Older target", 1],
      [foreign, theirs, "Foreign target", 2],
    ] as const) {
      await db.query(
        "INSERT INTO envelopes (id,user_id,title,status,source_pdf_key,source_pdf_filename,source_pdf_size_bytes,page_count,source_pdf_hash,created_at) VALUES ($1,$2,$3,'draft',$4,'fixture.pdf',100,1,$5,$6)",
        [id, owner, title, id + ".pdf", "a".repeat(64), at],
      );
      await db.query(
        "INSERT INTO signers (id,envelope_id,name,email,sign_order) VALUES ($1,$2,'Fixture',$3,1)",
        [randomUUID(), id, email],
      );
    }
    for (let i = 0; i < 41; i++) {
      const id = randomUUID();
      await db.query(
        "INSERT INTO envelopes (id,user_id,title,status,source_pdf_key,source_pdf_filename,source_pdf_size_bytes,page_count,source_pdf_hash,created_at) VALUES ($1,$2,'Recent fixture','draft',$3,'fixture.pdf',100,1,$4,$5)",
        [id, mine, id + ".pdf", "a".repeat(64), i + 10],
      );
    }
    await db.query(
      "INSERT INTO templates (id,user_id,name,source_pdf_key,source_pdf_filename,source_pdf_size_bytes,page_count,roles,fields) VALUES ($1,$2,'Private template','fixture.pdf','fixture.pdf',100,1,$3::jsonb,'[]'::jsonb)",
      [template, mine, JSON.stringify([{ id: "role-1", name: "Signer" }])],
    );
    assert.equal(
      (await searchCommandsForUser(mine, "", db)).documents.some(
        (d) => d.id === target,
      ),
      false,
    );
    const found = await searchCommandsForUser(mine, email, db);
    assert.deepEqual(
      found.documents.map((d) => d.id),
      [target],
    );
    assert.equal(JSON.stringify(found).includes(email), false);
    assert.deepEqual(
      (await searchCommandsForUser(mine, "Private template", db)).templates.map(
        (t) => t.id,
      ),
      [template],
    );
    assert.deepEqual(
      (await searchCommandsForUser(theirs, "Private template", db)).templates,
      [],
    );
    assert.equal(
      (await searchCommandsForUser(theirs, "Older target", db)).documents
        .length,
      0,
    );
  } finally {
    await db.query('DELETE FROM public."user" WHERE id=ANY($1::text[])', [
      [mine, theirs],
    ]);
    await db.end();
  }
});
