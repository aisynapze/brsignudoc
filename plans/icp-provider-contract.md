# ICP-Brasil provider and policy contract — pending approval

## Official source review (2026-11-27)

- ITI developer guidance: https://validar.iti.gov.br/guia-desenvolvedor.html — ICP-Brasil PAdES uses RB or RT.
- Official signature policy artifacts: https://www.gov.br/iti/pt-br/assuntos/repositorio/artefatos-de-assinatura-digital
- Current policy list: https://www.gov.br/iti/pt-br/assuntos/repositorio/lista-de-politicas-de-assinatura
- AD-RB artifacts: https://www.gov.br/iti/pt-br/assuntos/repositorio/assinatura-digital-com-referencia-basica-ad-rb
- AD-RT artifacts: https://www.gov.br/iti/pt-br/assuntos/repositorio/assinatura-digital-com-referencia-de-tempo-ad-rt
- Current documents: https://www.gov.br/iti/pt-br/assuntos/legislacao/documentos-principais
- RFC 5126 generic CMS signed policy attribute: https://www.rfc-editor.org/rfc/rfc5126.html

Official artifacts must be acquired and reviewed with signed LPA, applicable DOC-ICP-15.03 version and approved certificate/identity scope. No pinned production OID, digest, root, ACT or commercial provider is authorized by this file. Generic CMS attribute encoding is not sufficient for ICP-Brasil conformance.

## Remaining concrete prerequisites

| Input | Status |
|---|---|
| Selected accredited PSC and authorized test account | Missing |
| Actual digest/CMS API, callback auth and maximum CMS size | Missing |
| Approved AD-RB/AD-RT policy, artifact digest semantics and required attributes | Missing |
| Pinned official root/intermediate trust and reviewed update procedure | Missing |
| Vetted PKIX/path, certificate-policy and signed revocation validator | Missing |
| Approved minimal signer identifier binding | Missing |
| ACT trust and required timestamp validation | Missing for AD-RT |
| A1 browser bundle/worker/CSP feasibility and authorized real certificate | Not executed |
| Session and revision completion integration | Pending |
| Independent final PDF VALIDAR evidence | Pending |

The staging validation-report boundary must be called only with locally verified authoritative evidence from a reviewed server validator. Synthetic test reports never represent a real trust result. No production adapter may use client or unauthenticated callback claims as evidence. The worker must never collect A3 credentials, upload private keys or reuse installation seal secrets.

### Implemented session/revision staging

The unmounted local A1 session functions now prepare a real incremental PDF revision, store a token-bound encrypted session, validate the exact response and candidate signed PDF, and discard it without changing the envelope. They need an approved server validator that performs actual identity, path, policy, revocation and final profile validation. Neither the injected test report nor the returned staging hash authorizes a final signature. Browser/network integration, final seal policy, actual committed submit and live routes are still pending.

### Staging session integrity

Encrypted challenge metadata now binds the immutable persisted session context. Policy, preflight and final report must still be current when the final envelope lock is obtained; no live commit is authorized. Existing generic eIDAS LTV/timestamp finalization must not be substituted for an approved ICP-Brasil final-artifact policy. Old temporary staging sessions lacking the binding are rejected and left for normal expiry cleanup.

### Structural trust-chain preflight

`linkPinnedIcpChain` accepts server-supplied DER trust anchors plus matching pinned fingerprints, never implicit system roots. It checks linkage, signatures, certificate roles and validity intersection. Its result is structural linkage only, not `path=valid`; a reviewed PKIX and policy validator must check the selected chain and identity. No live root bundle chosen. OpenSSL is used only to generate synthetic test fixtures, not in application runtime.

### Offline revocation evidence subset

The staging verifier requires one raw signed CRL or issuer-signed byName OCSP response for every non-anchor chain member, with explicit current nextUpdate. Delegated/byKey OCSP, optional OCSP extensions, SHA-1 signatures, incomplete/expired evidence and unsupported profiles fail closed; this deliberately narrow subset is not a claim of real ICP-Brasil provider compatibility. The existing LTV collector retains its default behavior. The actual approved policy and reviewed PKIX validator must establish certificate constraints, issuer authorization, identity, policy semantics and evidence acquisition before production use.

### Certificate profile constraint preflight

`checkIcpCertificateConstraints` requires independently pinned chain linkage and an explicit certificate-policy OID allowlist, distinct from the PAdES policy OID. It checks basic constraints, path length, critical key usage, duplicate/unknown critical extensions and an intentionally narrow policy subset. Name/policy constraints, mappings, inhibitAnyPolicy and EKU are rejected rather than ignored. The selected certificate-policy OIDs remain unapproved and no defaults are set. This is not RFC 5280 path/policy processing, identity verification or authorization to issue a qualified signature.

### Exact final artifact candidate (staging only)

`checkLocalFinalArtifact` checks that the final PDF exactly matches the last signed revision; expected signatures are server-ordered, with distinct signer-binding references and per-signature CMS/digest/certificate checks. Every trusted report must cover the same full final PDF hash and its corresponding signature digest and identity. For the proposed narrow AD-RB subset, no generic installation seal, unsigned append, or timestamp is permitted. No claim that this subset matches a currently approved ITI policy; no production use until reviewed. AD-RT and any approved later append require their own validated contract.

### Transaction implementation boundary

The shared signing transaction now has an internal synthetic-only test entry point (Node test context and disposable e2e database required). Ordinary submission remains disabled for ICP. The final artifact writer requires an exact validated revision hash for ICP and skips generic LTV mutation; separate internal/recipient evidence certificates continue using the install seal. No production adapter, policy approval or route is inferred from the test entry.

The disposable completion harness revalidates earlier signer CMS chains using the same validator and compares their historical audit identity-binding hash, policy fingerprint and signed revision prefix. It commits through the existing signer transaction; session completion, token consumption, field updates, routing and audit events are atomic. Separate evidence certificates remain install-sealed; exact signed PDF is not re-sealed. The harness requires Node test context, an e2e-named database and synthetic-only policy/trust versions. Public endpoints and ordinary staging remain unchanged. Actual policy and trust approval are still mandatory.

### Recipient transport and UI

Strict start/complete/cancel request parsers are unmounted. Browser-only transport requires exact same-token relative URLs, same-origin credentials, no redirects and bounded JSON; the only start data is the public chain and original signing submission, and completion only session ID and signature. The UI explicitly separates local preparation and user confirmation; ambiguous completion requires reopening the link rather than replay. Server payload currently emits explicit unavailable ICP capability and suppresses legacy provider redirect. The panel is wired only for a future explicit ready capability; no production routes exist. Start cap 16 MiB, complete 4 KiB, cancel 512 bytes and responses 64 KiB; the local limit is separate from legacy flows. Full browser/CSP/network acceptance and production validator remain prerequisites.

The dedicated Playwright fixture is a separate test-only Next project, with intercepted same-origin requests and a generated synthetic certificate. It never mounts synthetic endpoints in the real app. Browser feasibility evidence is limited to this fixture's bundler/CSP, not the real deployment or ITI acceptance.
