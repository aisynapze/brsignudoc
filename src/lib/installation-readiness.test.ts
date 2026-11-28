import assert from "node:assert/strict";
import { test } from "node:test";
import { readdirSync } from "node:fs";
import { assessInstallation,type ReadinessSnapshot } from "./installation-readiness.ts";
import { RELEASE_MIGRATIONS } from "./release-migrations.ts";

const snapshot:ReadinessSnapshot={databaseReachable:true,appliedMigrations:RELEASE_MIGRATIONS,setupComplete:true,senderConfigured:true,
 supportConfigured:true,retentionConfigured:true,legalApproved:false};
const env={APP_URL:"https://sign.example.test",BETTER_AUTH_URL:"https://sign.example.test",
 DATABASE_URL:"postgres://user:private-fixture-password@db.example.test/signudoc",BETTER_AUTH_SECRET:"synthetic-secret-012345678901234567890123",
 SETUP_TOKEN:"synthetic-setup-012345678901234567890123",STORAGE_DRIVER:"local",STORAGE_LOCAL_DIR:"/private/fixture",
 EMAIL_DRIVER:"resend",RESEND_API_KEY:"synthetic-email-credential",BACKUP_BLOB_READ_WRITE_TOKEN:"synthetic-backup-credential"};
test("release migration manifest matches actual files",()=>{
  assert.deepEqual([...RELEASE_MIGRATIONS],readdirSync(new URL("../../db/migrations/",import.meta.url)).filter(x=>x.endsWith(".sql")).map(x=>x.slice(0,-4)).sort());
});
test("configuration report never serializes credentials or promotes external gates",()=>{
  const report=assessInstallation({...env,WHATSAPP_ENABLED:"true",ICP_LOCAL_A1_ENABLED:"true",WHATSAPP_ACCESS_TOKEN:"private-token"},snapshot);
  const checks=Object.fromEntries(report.checks.map(c=>[c.id,c.status]));
  assert.equal(checks.database,"configured");assert.equal(checks.migrations,"configured");
  assert.equal(checks.email,"configured");assert.equal(checks.https,"configured");
  for(const id of ["legal","psc","a1","whatsapp"])assert.equal(checks[id],"blocked");
  assert.equal(report.fullBrazilianRelease,"blocked");
  const output=JSON.stringify(report);
  for(const value of Object.values(env))if(value.length>10)assert.ok(!output.includes(value));
  assert.ok(!output.includes("private-token"));
});
test("invalid config, capture mode and missing or future migrations are not ready",()=>{
  const report=assessInstallation({...env,APP_URL:"http://localhost:3000",EMAIL_DRIVER:"capture",
    BETTER_AUTH_SECRET:"short",STORAGE_DRIVER:"invalid-secret"},{
      ...snapshot,appliedMigrations:[...RELEASE_MIGRATIONS.slice(1),"future-private-version"],setupComplete:null,legalApproved:null,
  });
  const statuses=Object.fromEntries(report.checks.map(c=>[c.id,c.status]));
  assert.equal(statuses.https,"blocked");assert.equal(statuses.email,"blocked");assert.equal(statuses["auth-secret"],"blocked");
  assert.equal(statuses.storage,"review");assert.equal(statuses.setup,"unverified");assert.equal(statuses.migrations,"blocked");
  assert.equal(report.migrationCounts?.missing,1);assert.equal(report.migrationCounts?.unexpected,1);
  assert.ok(!JSON.stringify(report).includes("future-private-version"));
});
