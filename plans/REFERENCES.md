# Reference index — v1.1.0

For implementation authority see [specification](001-brazilian-signing-platform.md). This index records the references from its source/methodology section for convenient access. Recheck current regulatory texts and actual provider contracts before implementing or certifying any integration. Links are references, not vendor approval or proof of compliance.

## Sources and methodology

Pinned source audit: https://github.com/aisynapze/brsignudoc/tree/0fb28ec5781f7c2cd7891f0a8d203c2ebf5df21f ; commit https://github.com/aisynapze/brsignudoc/commit/0fb28ec5781f7c2cd7891f0a8d203c2ebf5df21f ; Actions https://github.com/aisynapze/brsignudoc/actions . Relevant source anchors in §3, §6–9. Inspect actual source if any line drift. No local runtime verification during plan creation.

Requested skills consulted at pinned revisions:
- improve: https://github.com/aisynapze/improve-skill/blob/cac56e1ebd3c279aa9153616cfeac7b174ab90f9/skills/improve/SKILL.md and [audit playbook](https://github.com/aisynapze/improve-skill/blob/cac56e1ebd3c279aa9153616cfeac7b174ab90f9/skills/improve/references/audit-playbook.md), [plan template](https://github.com/aisynapze/improve-skill/blob/cac56e1ebd3c279aa9153616cfeac7b174ab90f9/skills/improve/references/plan-template.md). Read-only findings, concrete file/line evidence, self-contained handoff, scope, tests, STOP conditions.
- unlazy: https://github.com/aisynapze/unlazy-skill/blob/16671491f6679ad9378f52604d3bc2415b4120c7/SKILL.md and [gates reference](https://github.com/aisynapze/unlazy-skill/blob/16671491f6679ad9378f52604d3bc2415b4120c7/references/gates.md). Single-agent-first ledger, depth-3 decomposition, measurable gates, manual external evidence, explicit approval/reverification. No agents/hooks dispatched or installed; actual checker not executed in this planning session.

Primary sources reviewed (2026-11-27; verify current consolidated texts and provider documentation at implementation):
- MP 2.200-2/2001: https://www.planalto.gov.br/ccivil_03/mpv/antigas_2001/2200-2.htm
- Lei 14.063/2020: https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2020/lei/l14063.htm
- LGPD: https://planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
- ITI developer guide: https://validar.iti.gov.br/guia-desenvolvedor.html ; official validation https://validar.iti.gov.br/ ; service scope https://www.gov.br/pt-br/servicos/realizar-validacao-de-assinaturas-eletronicas-validar
- ITI current documents: https://www.gov.br/iti/pt-br/assuntos/legislacao/documentos-principais ; policy artifacts https://www.gov.br/iti/pt-br/assuntos/repositorio/artefatos-de-assinatura-digital ; DOC-ICP-15.03 consolidated HTML https://repositorio.iti.gov.br/instrucoes-normativas/IN2021_03_DOC-ICP-15.03.htm ; IN 34/2025 https://repositorio.iti.gov.br/instrucoes-normativas/IN2025_34_DOC_ICP_15.03.htm ; DOC-ICP-15.01 https://repositorio.iti.gov.br/instrucoes-normativas/IN2021_01_DOC-ICP-15.01.htm
- ITI PSC list https://www.gov.br/iti/pt-br/assuntos/icp-brasil/lista-de-prestadores-de-servico-de-confianca-psc ; signed LPSC https://www.gov.br/iti/pt-br/assuntos/repositorio/lista-de-prestadores-de-servico-de-confianca-da-icp-brasil ; ICP-Brasil overview https://www.gov.br/iti/pt-br/assuntos/icp-brasil
- Meta Cloud API overview https://developers.facebook.com/documentation/business-messaging/whatsapp/overview ; template API https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/ ; WhatsApp policy https://business.whatsapp.com/policy/preview?lang=pt_BR . Confirm current Cloud-specific URL-button parameters, API version and approval process in selected account before launch. Webhook verification: https://developers.facebook.com/docs/graph-api/webhooks/getting-started/ ; WABA subscription: https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/ ; A1/A3 distinction: https://www.gov.br/iti/pt-br/acesso-a-informacao/perguntas-frequentes/certificacao-digital .

This plan makes implementation choices explicit; it is not legal advice or a claim of official certification. Vendor choice, approved policy and identity binding, legal wording, real A1/PSC certificates, browser feasibility and live Meta credentials/templates/webhooks remain external dependencies. Source code was not modified or tested during this audit.
