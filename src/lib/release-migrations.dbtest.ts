import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, copyFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import pg from "pg";
import { runMigrations } from "../../db/migrate.mjs";
import { RELEASE_MIGRATIONS } from "./release-migrations.ts";
import { readInstallationReadiness } from "./installation-readiness-server.ts";
import { recordAuditEvent, verifyAuditChain } from "./services/audit.ts";

const sourceDir = fileURLToPath(
  new URL("../../db/migrations/", import.meta.url),
);
const baseline = "20261124120000_verify_deleted_audit_indexes";
const baselineVersions = RELEASE_MIGRATIONS.filter(
  (version) => version <= baseline,
);
const additions = RELEASE_MIGRATIONS.filter((version) => version > baseline);
const fixtureHash = "a".repeat(64);
const clock = Math.floor(Date.now() / 1000);

async function schema(pool: pg.Pool) {
  const columns = await pool.query(`
    select table_name,column_name,data_type,is_nullable,column_default,is_identity,identity_generation
    from information_schema.columns where table_schema='public'
    order by table_name,ordinal_position
  `);
  const constraints = await pool.query(`
    select t.relname as table_name,c.conname,pg_get_constraintdef(c.oid) as definition
    from pg_constraint c join pg_class t on t.oid=c.conrelid join pg_namespace n on n.oid=t.relnamespace
    where n.nspname='public' order by t.relname,c.conname
  `);
  const indexes = await pool.query(
    "select tablename,indexname,indexdef from pg_indexes where schemaname='public' order by tablename,indexname",
  );
  return {
    columns: columns.rows,
    constraints: constraints.rows,
    indexes: indexes.rows,
  };
}

test("Brazilian release fresh and legacy upgrade preserve records, constraints and transactional migration rollback", async () => {
  const configured = process.env.E2E_DATABASE_URL;
  assert.ok(configured, "Explicit disposable E2E_DATABASE_URL required");
  const base = new URL(configured);
  assert.ok(
    base.pathname.toLowerCase().includes("e2e"),
    "Refusing non-disposable database",
  );
  const maintenance = new URL(base);
  maintenance.pathname = "/postgres";
  const admin = new pg.Client({ connectionString: maintenance.toString() });
  const dir = await mkdtemp(join(tmpdir(), "brsignudoc-migration-"));
  const id = randomUUID().replaceAll("-", "");
  const names = ["signudoc_e2e_upgrade_" + id, "signudoc_e2e_fresh_" + id];
  const created: string[] = [];
  const pools: pg.Pool[] = [];
  const urlFor = (name: string) => {
    const url = new URL(base);
    url.pathname = "/" + name;
    return url.toString();
  };
  try {
    await admin.connect();
    for (const name of names) {
      await admin.query('CREATE DATABASE "' + name + '"');
      created.push(name);
    }
    const upgrade = new pg.Pool({ connectionString: urlFor(names[0]!) }),
      fresh = new pg.Pool({ connectionString: urlFor(names[1]!) });
    pools.push(upgrade, fresh);
    for (const version of baselineVersions)
      await copyFile(
        join(sourceDir, version + ".sql"),
        join(dir, version + ".sql"),
      );
    const previous = await runMigrations({
      connectionString: urlFor(names[0]!),
      migrationsDir: dir,
      log: () => undefined,
    });
    assert.deepEqual(previous.applied, baselineVersions);
    const before = await readInstallationReadiness(upgrade, {
      DATABASE_URL: urlFor(names[0]!),
    });
    assert.equal(before.migrationCounts?.missing, additions.length);
    const owner = randomUUID(),
      simple = randomUUID(),
      qualified = randomUUID(),
      signer = randomUUID(),
      session = randomUUID();
    await upgrade.query(
      'insert into public."user"(id,name,email,role) values($1,$2,$3,$4)',
      [owner, "Legacy owner", "legacy@example.test", "admin"],
    );
    for (const [envelope, level, provider] of [
      [simple, "simple", null],
      [qualified, "qualified", "eideasy"],
    ]) {
      await upgrade.query(
        `
        insert into envelopes(id,user_id,title,status,source_pdf_key,source_pdf_filename,source_pdf_size_bytes,page_count,source_pdf_hash,sent_at,expires_at,signature_level,signature_provider)
        values($1,$2,'Legacy fixture','sent',$3,'legacy.pdf',10,1,$4,$5,$6,$7,$8)
      `,
        [
          envelope,
          owner,
          "legacy/" + envelope + ".pdf",
          fixtureHash,
          clock,
          clock + 3600,
          level,
          provider,
        ],
      );
    }
    await upgrade.query(
      `
      insert into signers(id,envelope_id,name,email,sign_order,status,signing_token_hash,signing_token_expires_at,turn_started_at,last_notified_at)
      values($1,$2,'Legacy signer','signer@example.test',1,'notified',$3,$4,$5,$5)
    `,
      [signer, qualified, fixtureHash, clock + 3600, clock],
    );
    await upgrade.query(
      `
      insert into provider_signing_sessions(id,envelope_id,signer_id,provider,level,state,revision_key,content_digest,secret_data,submitted_at,created_at,expires_at)
      values($1,$2,$3,'eideasy','qualified','pending','legacy/revision.pdf',$4,'synthetic-encrypted-state',$5,$5,$6)
    `,
      [session, qualified, signer, fixtureHash, clock, clock + 600],
    );
    await recordAuditEvent(
      {
        actorType: "system",
        envelopeId: qualified,
        event: "sent",
        metadata: { fixture: "legacy" },
      },
      upgrade,
    );
    const oldAudit = (
      await upgrade.query(
        "select * from audit_events where envelope_id=$1 order by sequence",
        [qualified],
      )
    ).rows;
    assert.equal((await verifyAuditChain(qualified, upgrade)).ok, true);
    // Compare all old fields, not only the newly introduced defaults.
    const oldEnvelope = (
      await upgrade.query("select * from envelopes order by id")
    ).rows;
    const oldSigner = (
      await upgrade.query("select * from signers where id=$1", [signer])
    ).rows[0];
    const oldSession = (
      await upgrade.query(
        "select * from provider_signing_sessions where id=$1",
        [session],
      )
    ).rows[0];
    for (const version of additions)
      await copyFile(
        join(sourceDir, version + ".sql"),
        join(dir, version + ".sql"),
      );
    const result = await runMigrations({
      connectionString: urlFor(names[0]!),
      migrationsDir: dir,
      log: () => undefined,
    });
    assert.deepEqual(result.applied, additions);
    assert.deepEqual(
      (
        await runMigrations({
          connectionString: urlFor(names[0]!),
          migrationsDir: dir,
          log: () => undefined,
        })
      ).applied,
      [],
    );
    const freshResult = await runMigrations({
      connectionString: urlFor(names[1]!),
      log: () => undefined,
    });
    assert.deepEqual(freshResult.applied, [...RELEASE_MIGRATIONS]);
    assert.deepEqual(await schema(upgrade), await schema(fresh));
    assert.deepEqual(
      (await upgrade.query("select * from envelopes order by id")).rows,
      oldEnvelope.map((row) => ({
        ...row,
        disclosure_snapshot: null,
        signature_policy: null,
        is_template_draft: false,
        completion_email_status: {},
      })),
    );
    assert.deepEqual(
      (await upgrade.query("select * from signers where id=$1", [signer]))
        .rows[0],
      {
        ...oldSigner,
        whatsapp_recipient_revision: 0,
        whatsapp_phone: null,
        whatsapp_opt_in_at: null,
        whatsapp_opt_in_source: null,
      },
    );
    assert.deepEqual(
      (
        await upgrade.query(
          "select * from provider_signing_sessions where id=$1",
          [session],
        )
      ).rows[0],
      { ...oldSession, signature_policy: null },
    );
    assert.deepEqual(
      (
        await upgrade.query(
          "select * from audit_events where envelope_id=$1 order by sequence",
          [qualified],
        )
      ).rows,
      oldAudit,
    );
    assert.equal((await verifyAuditChain(qualified, upgrade)).ok, true);
    const report = await readInstallationReadiness(upgrade, {
      DATABASE_URL: urlFor(names[0]!),
    });
    assert.deepEqual(report.migrationCounts, {
      expected: RELEASE_MIGRATIONS.length,
      applied: RELEASE_MIGRATIONS.length,
      missing: 0,
      unexpected: 0,
    });
    assert.equal(report.fullBrazilianRelease, "blocked");
    // Legacy qualified envelopes cannot be mislabeled as ICP-Brasil; a
    // sent envelope cannot become a template draft; malformed consent is rejected.
    await assert.rejects(
      upgrade.query(
        "update envelopes set signature_policy='icp_brasil_pades_v1' where id=$1",
        [qualified],
      ),
      { code: "23514" },
    );
    await assert.rejects(
      upgrade.query("update envelopes set is_template_draft=true where id=$1", [
        simple,
      ]),
      { code: "23514" },
    );
    await assert.rejects(
      upgrade.query(
        "update signers set whatsapp_opt_in_at=$2,whatsapp_opt_in_source='sender_attestation' where id=$1",
        [signer, clock],
      ),
      { code: "23514" },
    );
    const broken = "20990101000000_fixture_rollback";
    await writeFile(
      join(dir, broken + ".sql"),
      "create table public.fixture_rollback(id int); select * from public.nonexistent_fixture_table;",
    );
    await assert.rejects(
      runMigrations({
        connectionString: urlFor(names[0]!),
        migrationsDir: dir,
        log: () => undefined,
      }),
      /fixture_rollback/,
    );
    assert.equal(
      (
        await upgrade.query(
          "select to_regclass('public.fixture_rollback') as name",
        )
      ).rows[0]?.name,
      null,
    );
    assert.equal(
      (
        await upgrade.query(
          "select 1 from signudoc_migrations where version=$1",
          [broken],
        )
      ).rowCount,
      0,
    );
    assert.equal((await verifyAuditChain(qualified, upgrade)).ok, true);
  } finally {
    await Promise.all(pools.map((pool) => pool.end()));
    for (const name of created)
      await admin.query('DROP DATABASE IF EXISTS "' + name + '" WITH (FORCE)');
    await admin.end();
    await rm(dir, { recursive: true, force: true });
  }
});
