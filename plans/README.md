# Implementation plan index

Revised v1.1.0 on 2026-11-27 against `0fb28ec5781f7c2cd7891f0a8d203c2ebf5df21f`. This is an advisor handoff, now published in the repository root as `plans/`. Publication does not constitute implementation or runtime certification.

| Milestone | Priority | Depends on | Status |
|---|---|---|---|
| M0 Baseline | P0 | — | In progress; fork repair and self-hosted certification pending |
| M1 Localization | P1 | M0 | In progress; batch implementation before final CI |
| M2 Legal | P0 | M1 | TODO; legal sign-off external |
| M3 ICP-Brasil remote + A1 | P0 | M2, approved methods, PSC/policy and local feasibility | TODO; vendor contract, local feasibility and both real tests external |
| M4 WhatsApp + verified receipts | P1 | M1 and M2 privacy decisions | TODO; WABA/template/webhook approval and real status evidence external |
| M5 Release | P0 | M0–M4 applicable gates | TODO |

Read [implementation specification](001-brazilian-signing-platform.md), [acceptance ledger](GATES.md), [decisions](DECISIONS.md), [worklog](WORKLOG.md) and [reference index](REFERENCES.md). All 34 gates start unchecked (5 baseline, 3 locale, 3 legal, 10 ICP, 9 WhatsApp, 4 release). Approved: pt-BR default, remote PSC + browser-local A1, email + optional WhatsApp, verified sent/delivered/read/failed tracking. Serial execution preferred. If scope changes, update the plan and gate definitions before work. No source changes or runtime verification by planner. Excluded scope: new SaaS tenancy, new microservices, new billing, WhatsApp-only, inbound chat, server-side signer key collection, A3 hardware, advanced signature classification without approved mechanism, speculative queues and formal concurrency models.
