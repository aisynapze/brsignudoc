import assert from "node:assert/strict";
import { test } from "node:test";

import {
  BR_DRAFT_CONSENT_STATEMENT,
  BR_DRAFT_DISCLOSURE_VERSION,
  buildBrazilianDraftDisclosure,
  createDisclosureSnapshot,
  createBrazilianDraftDisclosureSnapshot,
  parseDisclosureSnapshot,
} from "./disclosure-snapshot.ts";
import {
  CONSENT_STATEMENT,
  ELECTRONIC_RECORDS_DISCLOSURE_VERSION,
  getDisclosureVersion,
} from "./electronic-records-disclosure.ts";

const party = { senderName: "Empresa São José & Cia", contactAddress: "ajuda@example.test" };

test("legacy standard and custom policies retain existing version identifiers", () => {
  const standard = createDisclosureSnapshot(party, null);
  assert.equal(standard.version, ELECTRONIC_RECORDS_DISCLOSURE_VERSION);
  assert.equal(standard.statement, CONSENT_STATEMENT);
  const custom = createDisclosureSnapshot(party, "## Olá\n{sender} — <script>literal</script>");
  assert.equal(custom.version, getDisclosureVersion("Olá\nEmpresa São José & Cia — <script>literal</script>"));
  assert.deepEqual(parseDisclosureSnapshot(JSON.parse(JSON.stringify(custom))), custom);
  assert.notEqual(custom.digest, standard.digest);
  assert.notEqual(createDisclosureSnapshot({ ...party, senderName: "Outra" }, null).digest, standard.digest);
});

test("a snapshot digest covers each visible field and rejects invalid shape", () => {
  const snapshot = createDisclosureSnapshot(party, null);
  for (const changed of [
    { ...snapshot, version: "different" },
    { ...snapshot, statement: "different" },
    { ...snapshot, sections: [{ heading: "", text: "different" }] },
    { ...snapshot, digest: "a".repeat(64) },
  ]) {
    assert.throws(() => parseDisclosureSnapshot(changed), /Invalid disclosure snapshot digest/);
  }
  assert.throws(() => parseDisclosureSnapshot({}));
  assert.throws(() => parseDisclosureSnapshot(null));
});

test("Brazilian proposal is reviewable but cannot be selected by the live snapshot builder", () => {
  assert.equal(BR_DRAFT_DISCLOSURE_VERSION, "br-2026-11-v1");
  assert.match(BR_DRAFT_CONSENT_STATEMENT, /concordo em assinar/);
  const draft = buildBrazilianDraftDisclosure(party);
  assert.ok(draft.some(section => section.text.includes("não equivale à validação")));
  assert.ok(draft.some(section => section.text.includes("WhatsApp")));
  assert.notEqual(createDisclosureSnapshot(party, null).version, BR_DRAFT_DISCLOSURE_VERSION);
});


test("Brazilian review snapshot freezes the exact proposal without activating it", () => {
  const draft = createBrazilianDraftDisclosureSnapshot(party);
  assert.equal(draft.version, BR_DRAFT_DISCLOSURE_VERSION);
  assert.equal(draft.statement, BR_DRAFT_CONSENT_STATEMENT);
  assert.deepEqual(draft.sections, buildBrazilianDraftDisclosure(party));
  assert.deepEqual(parseDisclosureSnapshot(JSON.parse(JSON.stringify(draft))), draft);
  assert.notEqual(
    createBrazilianDraftDisclosureSnapshot({ ...party, contactAddress: null }).digest,
    draft.digest,
  );
  assert.throws(() => parseDisclosureSnapshot({ ...draft, statement: "Alterado" }));
  assert.notEqual(createDisclosureSnapshot(party, null).version, draft.version);
});
