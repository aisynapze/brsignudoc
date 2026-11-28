# M1 localization inventory

Source path coverage reconciled through the signer localization batch. Historical legal snapshots, administrator-authored text, technical/API identifiers and provider names are intentional exceptions. Remaining source reviews and runtime acceptance are open; do not claim BR_LOCALIZATION_OK.

| Source file | Review status |
|---|---|
| `src/app/(app)/activity/loading.tsx` | Reviewed — Portuguese loading state |
| `src/app/(app)/activity/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(app)/contacts/loading.tsx` | Reviewed — Portuguese loading state |
| `src/app/(app)/contacts/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(app)/dashboard/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(app)/envelopes/[id]/page.tsx` | pt-BR presentation implemented; remaining server-error translations and runtime acceptance pending |
| `src/app/(app)/envelopes/[id]/review/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(app)/envelopes/[id]/signers/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(app)/envelopes/new/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(app)/error.tsx` | Portuguese presentation implemented; residual provider/API errors and runtime acceptance pending |
| `src/app/(app)/layout.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(app)/loading.tsx` | Portuguese presentation implemented; residual provider/API errors and runtime acceptance pending |
| `src/app/(app)/settings/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(app)/templates/[id]/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(app)/templates/[id]/send-many/page.tsx` | Reviewed — delegates to localized bulkMessage projection in BulkSendShell |
| `src/app/(app)/templates/[id]/use/page.tsx` | Reviewed — delegates to localized bulkMessage projection in UseTemplateShell |
| `src/app/(app)/templates/new/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(app)/templates/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(auth)/error.tsx` | pt-BR presentation implemented; focused regression evidence pending |
| `src/app/(auth)/layout.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(auth)/loading.tsx` | pt-BR presentation implemented; focused regression evidence pending |
| `src/app/(auth)/login/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(auth)/signup/page.tsx` | pt-BR presentation implemented; focused regression evidence pending |
| `src/app/(auth)/two-step-setup/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(canvas)/envelopes/[id]/prepare/page.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(canvas)/error.tsx` | Portuguese sender UI implemented; runtime evidence pending |
| `src/app/(canvas)/layout.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/(canvas)/loading.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/app/accessibility/page.tsx` | Reviewed — Portuguese metadata, accessibility information and assistance |
| `src/app/api/account/closure-request/route.ts` | Pending source and line review |
| `src/app/api/account/profile/route.ts` | Pending source and line review |
| `src/app/api/activity/route.ts` | Pending source and line review |
| `src/app/api/admin/api-keys/[id]/route.ts` | Pending source and line review |
| `src/app/api/admin/api-keys/route.ts` | Pending source and line review |
| `src/app/api/admin/audit/route.ts` | Pending source and line review |
| `src/app/api/admin/br-legal/route.ts` | Pending source and line review |
| `src/app/api/admin/email/route.ts` | Pending source and line review |
| `src/app/api/admin/embed-origins/route.ts` | Pending source and line review |
| `src/app/api/admin/invitations/route.ts` | Portuguese responses; route acceptance pending |
| `src/app/api/admin/logo/route.ts` | Pending source and line review |
| `src/app/api/admin/part11/route.ts` | Pending source and line review |
| `src/app/api/admin/people/[id]/part11/route.ts` | Pending source and line review |
| `src/app/api/admin/people/[id]/route.ts` | Pending source and line review |
| `src/app/api/admin/people/[id]/two-factor/route.ts` | Pending source and line review |
| `src/app/api/admin/people/route.ts` | Pending source and line review |
| `src/app/api/admin/security/route.ts` | Pending source and line review |
| `src/app/api/admin/settings/route.ts` | Pending source and line review |
| `src/app/api/admin/signer-data/route.ts` | Pending source and line review |
| `src/app/api/admin/teams/[id]/members/[userId]/route.ts` | Pending source and line review |
| `src/app/api/admin/teams/[id]/members/route.ts` | Pending source and line review |
| `src/app/api/admin/teams/[id]/route.ts` | Pending source and line review |
| `src/app/api/admin/teams/route.ts` | Pending source and line review |
| `src/app/api/admin/updates/route.ts` | Pending source and line review |
| `src/app/api/admin/webhooks/[id]/deliveries/route.ts` | Pending source and line review |
| `src/app/api/admin/webhooks/[id]/rotate/route.ts` | Pending source and line review |
| `src/app/api/admin/webhooks/[id]/route.ts` | Pending source and line review |
| `src/app/api/admin/webhooks/[id]/test/route.ts` | Pending source and line review |
| `src/app/api/admin/webhooks/deliveries/[id]/resend/route.ts` | Pending source and line review |
| `src/app/api/admin/webhooks/route.ts` | Pending source and line review |
| `src/app/api/auth/[...all]/route.ts` | Pending source and line review |
| `src/app/api/brand/logo/route.ts` | Pending source and line review |
| `src/app/api/command/route.ts` | Pending source and line review |
| `src/app/api/contact/route.ts` | Pending source and line review |
| `src/app/api/contacts/route.ts` | Pending source and line review |
| `src/app/api/download/[token]/renew/route.ts` | Reviewed — legacy response strings retained; renewal button projects via localizeEnvelopeError |
| `src/app/api/download/[token]/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/audit/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/copy/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/deadline/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/deletion/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/document/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/download/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/fields/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/nudge/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/reminders/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/send/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/signers/[signerId]/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/signers/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/template/route.ts` | Reviewed — legacy API responses and receipt retained; save-as-template dialog uses safe Portuguese projection |
| `src/app/api/envelopes/[id]/thumbnail/route.ts` | Pending source and line review |
| `src/app/api/envelopes/[id]/void/route.ts` | Pending source and line review |
| `src/app/api/envelopes/route.ts` | Pending source and line review |
| `src/app/api/internal/backup/route.ts` | Intentional technical exception: scheduler JSON/status and operator diagnostics; not UI text |
| `src/app/api/internal/retention/route.ts` | Intentional technical exception: scheduler JSON/status and operator diagnostics; not UI text |
| `src/app/api/internal/webhooks/route.ts` | Intentional technical exception: scheduler JSON/status and operator diagnostics; not UI text |
| `src/app/api/setup/route.ts` | Pending source and line review |
| `src/app/api/signing/[token]/approve/route.ts` | Pending source and line review |
| `src/app/api/signing/[token]/consent/route.ts` | Pending source and line review |
| `src/app/api/signing/[token]/decline/route.ts` | Pending source and line review |
| `src/app/api/signing/[token]/document/route.ts` | Pending source and line review |
| `src/app/api/signing/[token]/fit/route.ts` | Pending source and line review |
| `src/app/api/signing/[token]/provider/start/route.ts` | Pending source and line review |
| `src/app/api/signing/[token]/route.ts` | Pending source and line review |
| `src/app/api/signing/[token]/submit/route.ts` | Pending source and line review |
| `src/app/api/signing/[token]/verify/email-code/route.ts` | Pending source and line review |
| `src/app/api/signing/[token]/verify/route.ts` | Pending source and line review |
| `src/app/api/signing/provider/return/route.ts` | Pending source and line review |
| `src/app/api/templates/[id]/bulk-send/route.ts` | Pending source and line review |
| `src/app/api/templates/[id]/document/route.ts` | Pending source and line review |
| `src/app/api/templates/[id]/route.ts` | Pending source and line review |
| `src/app/api/templates/[id]/use/route.ts` | Pending source and line review |
| `src/app/api/uploads/route.ts` | Pending source and line review |
| `src/app/api/v1/envelopes/[id]/events/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/envelopes/[id]/files/[file]/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/envelopes/[id]/remind/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/envelopes/[id]/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/envelopes/[id]/send/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/envelopes/[id]/signers/[signerId]/embed-link/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/envelopes/[id]/void/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/envelopes/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/me/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/openapi.json/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/templates/[id]/envelopes/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/templates/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/uploads/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/v1/webhook-deliveries/route.ts` | Intentional technical exception: versioned integration API JSON/status/error contract; preserve external compatibility |
| `src/app/api/verify/route.ts` | Pending source and line review |
| `src/app/contact/page.tsx` | Portuguese presentation implemented; residual provider/API errors and runtime acceptance pending |
| `src/app/download/[token]/page.tsx` | Portuguese presentation implemented; residual provider/API errors and runtime acceptance pending |
| `src/app/electronic-signatures/page.tsx` | Portuguese legacy policy page implemented; browser acceptance pending |
| `src/app/embed/sign/[token]/done/page.tsx` | Intentional technical exception: receipt routing; localized done shell handles presentation |
| `src/app/embed/sign/[token]/layout.tsx` | Intentional technical exception: metadata and branding delegation |
| `src/app/embed/sign/[token]/page.tsx` | Intentional technical exception: origin/token binding and shell state identifiers |
| `src/app/layout.tsx` | Reviewed — pt-BR document language and product metadata |
| `src/app/not-found.tsx` | Pending source and line review |
| `src/app/page.tsx` | Intentional technical exception: installation and hosted-route selection |
| `src/app/privacy/page.tsx` | Self-hosted pt-BR factual page and Portuguese metadata; hosted historical contract retained |
| `src/app/setup/page.tsx` | Portuguese presentation implemented; residual provider/API errors and runtime acceptance pending |
| `src/app/sign/[token]/done/page.tsx` | Intentional technical exception: receipt lookup and localized shell delegation |
| `src/app/sign/[token]/layout.tsx` | Intentional technical exception: metadata and branding delegation |
| `src/app/sign/[token]/page.tsx` | Intentional technical exception: signing and verification state routing |
| `src/app/signer-privacy/page.tsx` | Reviewed — Portuguese metadata and technical privacy notice; existing organization policy retained |
| `src/app/terms/page.tsx` | Self-hosted pt-BR factual page and Portuguese metadata; hosted historical contract retained |
| `src/app/verify/page.tsx` | pt-BR presentation implemented; regression evidence pending |
| `src/components/activity/activity-shell.tsx` | Reviewed — Portuguese activity actions, states and pagination; reasons are participant-authored |
| `src/components/auth/login-shell.tsx` | pt-BR presentation implemented; focused regression evidence pending |
| `src/components/auth/signup-shell.tsx` | pt-BR presentation implemented; focused regression evidence pending |
| `src/components/auth/sso-button.tsx` | pt-BR presentation implemented; focused regression evidence pending |
| `src/components/auth/two-step-setup-required.tsx` | pt-BR presentation implemented; focused regression evidence pending |
| `src/components/command/command-menu.tsx` | Reviewed — Portuguese search/navigation labels and failure states |
| `src/components/composer/document-composer.tsx` | Pending source and line review |
| `src/components/contact/contact-form.tsx` | Portuguese placeholders and validation implemented; runtime pending |
| `src/components/contacts/contact-input.tsx` | Reviewed — Portuguese contact dialog and explicit selection |
| `src/components/contacts/contact-search.ts` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/contacts/contacts-shell.tsx` | Reviewed — Portuguese contact labels, statuses and details |
| `src/components/dashboard/dashboard-bulk-bar.tsx` | Portuguese presentation implemented; browser acceptance pending |
| `src/components/dashboard/dashboard-documents-surface.tsx` | pt-BR presentation implemented; regression evidence pending |
| `src/components/dashboard/dashboard-shell.tsx` | pt-BR presentation implemented; regression evidence pending |
| `src/components/downloads/renew-download-button.tsx` | Reviewed — Portuguese controls, safe known errors and synchronous request guard |
| `src/components/envelopes/envelope-detail-shell.tsx` | pt-BR presentation implemented; remaining server-error translations and runtime acceptance pending |
| `src/components/envelopes/envelope-field-preview.tsx` | Reviewed — Portuguese map, legend, numeric and other field labels |
| `src/components/envelopes/field-precision-editor.tsx` | Portuguese geometry inspector; browser acceptance pending |
| `src/components/envelopes/interactive-placed-field.tsx` | Portuguese sender UI implemented; runtime evidence pending |
| `src/components/envelopes/pdf-page-canvas.tsx` | Portuguese presentation implemented; runtime acceptance pending |
| `src/components/envelopes/pdf-page-navigator.tsx` | pt-BR page navigation and accessible names implemented; runtime evidence pending |
| `src/components/envelopes/prepare-live-shell.tsx` | Portuguese sender UI implemented; runtime evidence pending; shared PDF preview and choice validation messages pending |
| `src/components/envelopes/review-shell.tsx` | Portuguese sender UI implemented; runtime evidence pending; legacy legal/Part 11 text preserved, remaining server error mapping pending |
| `src/components/envelopes/signer-palette.ts` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/envelopes/signers-shell.tsx` | Portuguese sender UI implemented; runtime evidence pending; legacy legal/Part 11 text preserved, remaining server error mapping pending |
| `src/components/envelopes/upload-shell.tsx` | Portuguese sender UI implemented; runtime evidence pending |
| `src/components/envelopes/whatsapp-delivery-history.tsx` | Localized owner delivery history and refresh; browser visual review pending |
| `src/components/landing/dashboard-preview.tsx` | pt-BR presentation implemented; regression evidence pending |
| `src/components/landing/landing-session-actions.tsx` | Portuguese presentation implemented; residual provider/API errors and runtime acceptance pending |
| `src/components/landing/landing-shell.tsx` | Portuguese presentation implemented; residual provider/API errors and runtime acceptance pending |
| `src/components/layout/app-shell.tsx` | Reviewed — navigation, email status notice, skip link, account actions and labels Portuguese; routes and keyboard names technical. |
| `src/components/layout/auth-shell.tsx` | pt-BR presentation implemented; focused regression evidence pending |
| `src/components/layout/br-legal-public.tsx` | Reviewed — Portuguese legal presentation; approved text rendered verbatim |
| `src/components/layout/brand.tsx` | Reviewed; dynamic configured brand, no layout change |
| `src/components/layout/branding-provider.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/layout/canvas-shell.tsx` | Portuguese sender UI implemented; runtime evidence pending |
| `src/components/layout/legal-inline-text.tsx` | Reviewed — renders caller-supplied policy text verbatim |
| `src/components/layout/nav-items.tsx` | Navigation labels updated; browser checks pending |
| `src/components/layout/public-document-shell.tsx` | pt-BR presentation implemented; focused regression evidence pending; legal substance/date text deferred to M2 |
| `src/components/layout/public-legal-links.tsx` | pt-BR presentation implemented; focused regression evidence pending; legal substance/date text deferred to M2 |
| `src/components/layout/public-session-menu.tsx` | Reviewed — account menu names, action, failure message Portuguese; user-provided name/email unchanged. |
| `src/components/layout/theme-sync.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/layout/theme-toggle.tsx` | Reviewed — Portuguese theme choices and accessibility label |
| `src/components/not-found/not-found-shell.tsx` | Portuguese presentation implemented; residual provider/API errors and runtime acceptance pending |
| `src/components/settings/api-keys-panel.tsx` | pt-BR administration UI implemented; raw server/provider messages, remaining copy and runtime acceptance pending |
| `src/components/settings/br-legal-panel.tsx` | Reviewed — Portuguese legal draft controls, fixed recovery messages and no raw provider errors; approved policy contents unchanged |
| `src/components/settings/branding-panel.tsx` | pt-BR administration UI implemented; raw server/provider messages, remaining copy and runtime acceptance pending |
| `src/components/settings/embedding-panel.tsx` | Reviewed — Portuguese UI, status and safe error mapping; technical URL examples retained |
| `src/components/settings/installation-readiness-panel.tsx` | Reviewed — descriptions/status labels/refresh and warning text Portuguese; environment variable names technical. |
| `src/components/settings/organization-settings.tsx` | pt-BR administration UI implemented; raw server/provider messages, remaining copy and runtime acceptance pending; original legal disclosure and notice preserved |
| `src/components/settings/part11-panel.tsx` | pt-BR administration UI implemented; raw server/provider messages, remaining copy and runtime acceptance pending |
| `src/components/settings/people-panel.tsx` | pt-BR administration UI implemented; raw server/provider messages, remaining copy and runtime acceptance pending |
| `src/components/settings/registration-invitations-panel.tsx` | Portuguese UI; browser acceptance pending |
| `src/components/settings/security-panel.tsx` | pt-BR administration UI implemented; raw server/provider messages, remaining copy and runtime acceptance pending |
| `src/components/settings/sessions-panel.tsx` | Reviewed — sign-out and confirmation text Portuguese; auth path technical. |
| `src/components/settings/settings-action-dialog.tsx` | Reviewed — full component: Portuguese pending/cancel/error defaults; caller-provided labels reviewed at each consumer, no provider text. Runtime acceptance separate. |
| `src/components/settings/settings-navigation.tsx` | Reviewed — Portuguese account/admin navigation; API, webhooks and Part 11 technical names |
| `src/components/settings/settings-shell.tsx` | pt-BR administration UI implemented; raw server/provider messages, remaining copy and runtime acceptance pending |
| `src/components/settings/signer-data-panel.tsx` | pt-BR administration UI implemented; raw server/provider messages, remaining copy and runtime acceptance pending |
| `src/components/settings/teams-panel.tsx` | Reviewed — team editor, member controls, dialogs, search and error presentation Portuguese; stored names/emails remain original. |
| `src/components/settings/two-factor-panel.tsx` | pt-BR presentation implemented; focused regression evidence pending |
| `src/components/settings/updates-panel.tsx` | Portuguese presentation implemented; residual provider/API errors and runtime acceptance pending; upstream release notes and workflow names preserved |
| `src/components/settings/webhooks-panel.tsx` | pt-BR administration UI implemented; raw server/provider messages, remaining copy and runtime acceptance pending |
| `src/components/setup/setup-shell.tsx` | Portuguese presentation implemented; residual provider/API errors and runtime acceptance pending |
| `src/components/shared/document-thumbnail.tsx` | Reviewed — Portuguese thumbnail alternative text; decorative samples hidden from accessibility tree |
| `src/components/shared/document-viewport.tsx` | pt-BR zoom controls implemented; runtime review pending |
| `src/components/shared/form-shell.tsx` | Reviewed — caller-supplied content; technical button variants only |
| `src/components/shared/interactive-field-shell.tsx` | Reviewed — full component: Portuguese password visibility names; caller text remains caller responsibility; input names and HTML attrs technical. |
| `src/components/shared/local-time.tsx` | Reviewed — pt-BR formatter; ISO title is machine-readable timestamp |
| `src/components/shared/page-header.tsx` | Reviewed — caller-supplied headings and descriptions |
| `src/components/shared/shell-state.ts` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/shared/status-panel.tsx` | Reviewed — Portuguese default error/loading/ready badges |
| `src/components/shared/step-indicator.tsx` | Portuguese sender UI implemented; runtime evidence pending |
| `src/components/signing/embed-parent-message.tsx` | Intentional technical exception: documented parent-window message protocol |
| `src/components/signing/local-a1-panel.tsx` | Portuguese recipient A1 states; browser review pending |
| `src/components/signing/local-a1.worker.ts` | Pending source and line review |
| `src/components/signing/signer-verification-screen.tsx` | pt-BR verification and error projection implemented; runtime acceptance pending |
| `src/components/signing/signing-done-shell.tsx` | Portuguese presentation implemented; runtime acceptance pending |
| `src/components/signing/signing-live-shell.tsx` | pt-BR consent controls and signature dialog implemented; historical snapshots preserved; runtime review pending |
| `src/components/signing/signing-shell.tsx` | Portuguese presentation implemented; runtime acceptance pending |
| `src/components/signing/signing-state-screen.tsx` | Reviewed — caller-supplied localized terminal presentation |
| `src/components/templates/bulk-send-shell.tsx` | Portuguese interaction updates implemented; residual server-error and browser review pending |
| `src/components/templates/save-template-dialog.tsx` | Reviewed — Portuguese labels, safe errors, and receipt-driven recovery |
| `src/components/templates/template-detail.tsx` | Portuguese interaction updates implemented; residual server-error and browser review pending |
| `src/components/templates/template-preview-panel.tsx` | Reviewed — Portuguese controls, labels and Brazilian plural/count presentation; browser acceptance pending |
| `src/components/templates/template-studio-finish.tsx` | Portuguese interaction updates implemented; residual server-error and browser review pending |
| `src/components/templates/templates-shell.tsx` | Portuguese interaction updates implemented; residual server-error and browser review pending |
| `src/components/templates/use-template-shell.tsx` | Portuguese interaction updates implemented; residual server-error and browser review pending |
| `src/components/ui/button.tsx` | Intentional technical exception: design variants and native props, no built-in text. |
| `src/components/ui/card.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/checkbox.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/dialog.tsx` | Reviewed — dialog.tsx close labels in content/footer; Portuguese; data-slot and Radix props remain technical. Browser acceptance separate. |
| `src/components/ui/dropdown-menu.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/field.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/input.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/label.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/search-input.tsx` | Portuguese clear action; shared controlled search; browser acceptance pending |
| `src/components/ui/separator.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/skeleton.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/tabs.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/textarea.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/toggle.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/ui/tooltip.tsx` | Intentional technical exception: routing, presentation wrapper or internal identifiers; no authored human-facing English |
| `src/components/verify/verify-form.tsx` | pt-BR presentation implemented; regression evidence pending |
| `src/lib/account.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/activity-display.ts` | Reviewed — Portuguese activity labels and sentences; internal ISO-like grouping key |
| `src/lib/activity.ts` | Pending source and line review |
| `src/lib/api-keys.ts` | Pending source and line review |
| `src/lib/api/body.ts` | Intentional technical exception: request byte-limit helper, no display text |
| `src/lib/api/envelope-view.ts` | Pending source and line review |
| `src/lib/api/envelopes.ts` | Pending source and line review |
| `src/lib/api/http.ts` | Intentional technical exception: versioned API JSON and error code contract |
| `src/lib/api/idempotency.ts` | Intentional technical exception: database idempotency protocol and state identifiers |
| `src/lib/api/openapi.ts` | Pending source and line review |
| `src/lib/api/route.ts` | Pending source and line review |
| `src/lib/api/uploads.ts` | Intentional technical exception: integration signed-URL contract and internal exception |
| `src/lib/audit-export.ts` | Intentional technical exception: stable machine-readable CSV contract, raw events and UTC timestamps |
| `src/lib/auth/admin.ts` | Pending source and line review |
| `src/lib/auth/api-key.ts` | Pending source and line review |
| `src/lib/auth/better-auth.config.ts` | Pending source and line review |
| `src/lib/auth/client.ts` | Pending source and line review |
| `src/lib/auth/route-session.ts` | Pending source and line review |
| `src/lib/auth/server.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/auth/setup-context.ts` | Pending source and line review |
| `src/lib/auth/sign-in-events.ts` | Pending source and line review |
| `src/lib/auth/sso.ts` | Pending source and line review |
| `src/lib/backup.ts` | Pending source and line review |
| `src/lib/br-legal-draft-text.ts` | Pending source and line review |
| `src/lib/br-legal-profile-contract.ts` | Reviewed — Portuguese provider labels and legal acknowledgement; technical enums unchanged |
| `src/lib/br-legal-profile.ts` | Pending source and line review |
| `src/lib/brand-color.ts` | Pending source and line review |
| `src/lib/brand-logo.ts` | Pending source and line review |
| `src/lib/branding.ts` | Default product name updated; upstream attribution retained |
| `src/lib/builder-history.ts` | Pending source and line review |
| `src/lib/builder-layout.ts` | Pending source and line review; pure geometry, no UI strings |
| `src/lib/builder-precision.ts` | Pending source and line review; pure geometry |
| `src/lib/bulk-send-csv.ts` | Pending source and line review |
| `src/lib/bulk-send-presentation.ts` | Reviewed — Portuguese result and template error projection; CSV/API unchanged |
| `src/lib/bulk-send.ts` | Pending source and line review |
| `src/lib/certificate-cleanup.ts` | Pending source and line review |
| `src/lib/certificate-revision.ts` | Pending source and line review |
| `src/lib/cn.ts` | Intentional technical exception: CSS class composition only |
| `src/lib/command.ts` | Pending source and line review |
| `src/lib/composer/doc-styles.ts` | Pending source and line review |
| `src/lib/composer/docx.ts` | Pending source and line review |
| `src/lib/composer/editor.ts` | Pending source and line review |
| `src/lib/composer/fonts.ts` | Pending source and line review |
| `src/lib/composer/import.ts` | Pending source and line review |
| `src/lib/composer/layout.ts` | Pending source and line review |
| `src/lib/composer/link.ts` | Pending source and line review; URL validation only |
| `src/lib/composer/markdown.ts` | Pending source and line review |
| `src/lib/composer/page.ts` | Pending source and line review |
| `src/lib/composer/pdf.ts` | Pending source and line review |
| `src/lib/composer/sanitize.ts` | Pending source and line review |
| `src/lib/composer/zip.ts` | Pending source and line review |
| `src/lib/consent-disclosure-notice.ts` | pt-BR versioned administrator notice implemented; runtime pending |
| `src/lib/contact-words.ts` | Reviewed — Portuguese relative times, counts and status labels |
| `src/lib/contact.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/contacts.ts` | Pending source and line review |
| `src/lib/dashboard-bulk.ts` | Reviewed — technical request/outcome identifiers; no user-facing English |
| `src/lib/dashboard-groups.ts` | Pending source and line review |
| `src/lib/db/connection.ts` | Pending source and line review |
| `src/lib/db/test-database.ts` | Pending source and line review |
| `src/lib/disclosure-snapshot.ts` | New versioned pt-BR legacy snapshot implemented; original historical snapshot and D02 draft preserved; tests pending |
| `src/lib/download-renewal.ts` | Reviewed — Portuguese renewal email subject, HTML and text; delivery/audit identifiers unchanged |
| `src/lib/download-response.ts` | Pending source and line review |
| `src/lib/downloads.ts` | Pending source and line review |
| `src/lib/draft-pdf-cache.ts` | Pending source and line review |
| `src/lib/electronic-records-disclosure.ts` | Localized default and settings template implemented; immutable original English policy retained; custom literal wording preserved |
| `src/lib/email-status.ts` | Pending source and line review |
| `src/lib/email-test.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/embed-origin.ts` | Intentional technical exception: origin parsing and CSP protocol |
| `src/lib/embedding.ts` | Pending source and line review |
| `src/lib/envelope-access.ts` | Pending source and line review |
| `src/lib/envelope-deadline.ts` | Pending source and line review |
| `src/lib/envelope-deletion.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/envelope-schedule.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/envelopes.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/field-choices.ts` | Reviewed — Portuguese sender presentation helper; existing entry/error API strings intentionally unchanged and localized at UI boundary |
| `src/lib/hooks/use-mobile.ts` | Pending source and line review |
| `src/lib/hosted-pages.ts` | Pending source and line review |
| `src/lib/initials.ts` | Intentional technical exception: participant name grapheme processing |
| `src/lib/install.ts` | Pending source and line review |
| `src/lib/installation-readiness-server.ts` | Intentional technical exception: read-only DB projection of booleans/counts; no exposed errors or human-facing strings. |
| `src/lib/installation-readiness.ts` | Intentional technical exception: machine status/ID enums and count projection; localized in installation-readiness-panel.tsx. |
| `src/lib/legal.ts` | Pending source and line review |
| `src/lib/local-a1-binding.ts` | Pending source and line review; technical session binding |
| `src/lib/local-a1-contract.ts` | Pending source and line review |
| `src/lib/local-a1-http.ts` | Generic Portuguese request rejection |
| `src/lib/local-a1-session-contract.ts` | Pending source and line review |
| `src/lib/local-a1-signing.ts` | Pending source and line review |
| `src/lib/local-a1-test-boundary.ts` | Internal synthetic test boundary only |
| `src/lib/local-time.ts` | Reviewed — pt-BR dates and reader timezone; no evidence changes |
| `src/lib/locale.ts` | Reviewed — Portuguese human-facing labels; internal identifiers and UTC retained |
| `src/lib/name-match.ts` | Pending source and line review |
| `src/lib/organization-settings.ts` | Localized default template wired; remaining validation errors under review |
| `src/lib/part11.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/password-messages.ts` | pt-BR presentation implemented; focused regression evidence pending; existing API messages retained |
| `src/lib/pdf-preview-error.ts` | Intentional technical exception: shared legacy upload error values; UploadShell projects via localizeUploadMessage |
| `src/lib/pdf-thumbnail.ts` | Pending source and line review |
| `src/lib/pdfjs-client.ts` | Pending source and line review |
| `src/lib/people.ts` | Pending source and line review |
| `src/lib/permitted-uses.ts` | Portuguese legacy policy projection implemented with separate version; original legacy values retained; D02 pending |
| `src/lib/prepare-shortcuts.ts` | Pending source and line review |
| `src/lib/provider-signing.ts` | Pending source and line review |
| `src/lib/public-contact.ts` | Pending source and line review |
| `src/lib/registration-invitations.ts` | Pending source and line review; policy helper |
| `src/lib/release-migrations.ts` | Intentional historical exception: database migration version identifiers must remain unchanged. |
| `src/lib/reminders.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/restore-privacy.ts` | Pending source and line review |
| `src/lib/retention-job.ts` | Pending source and line review |
| `src/lib/retention.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/schemas/auth.ts` | Pending source and line review |
| `src/lib/schemas/bulk-send.ts` | Pending source and line review |
| `src/lib/schemas/common.ts` | Pending source and line review |
| `src/lib/schemas/contact.ts` | Pending source and line review |
| `src/lib/schemas/envelope.ts` | Pending source and line review |
| `src/lib/schemas/field.ts` | Pending source and line review |
| `src/lib/schemas/signer.ts` | Pending source and line review |
| `src/lib/schemas/signing.ts` | Pending source and line review |
| `src/lib/schemas/template.ts` | Pending source and line review |
| `src/lib/security/botid-routes.ts` | Pending source and line review |
| `src/lib/security/botid.ts` | Pending source and line review |
| `src/lib/security/logging.ts` | Pending source and line review |
| `src/lib/security/rate-limit.ts` | Pending source and line review |
| `src/lib/security/request.ts` | Pending source and line review |
| `src/lib/security/route-controls.ts` | Pending source and line review |
| `src/lib/sending-domain.ts` | Pending source and line review |
| `src/lib/services/admin-activity.ts` | Pending source and line review |
| `src/lib/services/audit.ts` | Portuguese display formatter alongside immutable raw event/CSV behavior; tests pending |
| `src/lib/services/captured-email.ts` | Pending source and line review |
| `src/lib/services/der.ts` | Pending source and line review |
| `src/lib/services/direct-upload.ts` | Pending source and line review |
| `src/lib/services/document-import.ts` | Pending source and line review |
| `src/lib/services/downloads.ts` | Pending source and line review |
| `src/lib/services/email-addresses.ts` | Pending source and line review |
| `src/lib/services/email-legal-footer.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/services/email.ts` | Pending source and line review |
| `src/lib/services/icp-brasil-policy.ts` | Pending source and line review |
| `src/lib/services/icp-certificate-constraints.ts` | Portuguese generic certificate constraint rejection; technical preflight |
| `src/lib/services/icp-chain-preflight.ts` | Portuguese generic trust-chain failure; structural validation only |
| `src/lib/services/icp-revocation-evidence.ts` | Technical offline revocation evidence; no UI strings |
| `src/lib/services/local-a1-client.ts` | Pending source and line review |
| `src/lib/services/local-a1-crypto.ts` | Pending source and line review |
| `src/lib/services/local-a1-flow.ts` | Technical flow states |
| `src/lib/services/local-a1-revision.ts` | Pending source and line review |
| `src/lib/services/local-a1-transport.ts` | Portuguese transport failures |
| `src/lib/services/opaque-tokens.ts` | Pending source and line review |
| `src/lib/services/pdf-finalize.ts` | Portuguese certificate event labels, actors, methods and correction descriptions; PDF regression pending |
| `src/lib/services/pdf-fonts.ts` | Pending source and line review |
| `src/lib/services/pdf-incremental.ts` | Pending source and line review |
| `src/lib/services/pdf-ltv.ts` | Pending source and line review |
| `src/lib/services/pdf-page-geometry.ts` | Pending source and line review |
| `src/lib/services/pdf-revision.ts` | Pending source and line review |
| `src/lib/services/pdf-seal.ts` | Pending source and line review |
| `src/lib/services/pending-uploads.ts` | Pending source and line review |
| `src/lib/services/pki-test-support.ts` | Pending source and line review |
| `src/lib/services/private-address.ts` | Pending source and line review |
| `src/lib/services/reminders.ts` | Pending source and line review |
| `src/lib/services/seal-identity.ts` | Pending source and line review |
| `src/lib/services/service-config.ts` | Pending source and line review |
| `src/lib/services/signer-cms.ts` | Pending source and line review |
| `src/lib/services/signing-invitation-email.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/services/signing-links.ts` | Pending source and line review |
| `src/lib/services/signing-provider-test-support.ts` | Pending source and line review |
| `src/lib/services/signing-providers.ts` | Pending source and line review |
| `src/lib/services/storage-keys.ts` | Pending source and line review |
| `src/lib/services/storage.ts` | Pending source and line review |
| `src/lib/services/storage/blob.ts` | Pending source and line review |
| `src/lib/services/storage/driver.ts` | Pending source and line review |
| `src/lib/services/storage/local.ts` | Pending source and line review |
| `src/lib/services/storage/types.ts` | Pending source and line review |
| `src/lib/services/system-audit.ts` | Intentional technical exception: stored raw audit data, hash-chain and machine identifiers preserved; localized presentation in settings |
| `src/lib/services/thumbnails.ts` | Pending source and line review |
| `src/lib/services/whatsapp-receipts.ts` | Technical provider wire fields preserved; no live route |
| `src/lib/services/whatsapp.ts` | Pending source and line review |
| `src/lib/session-choices.ts` | Pending source and line review |
| `src/lib/session-controls.ts` | Pending source and line review |
| `src/lib/settings-error-message.ts` | Reviewed — fixed Portuguese display messages and bounded numeric interpolation; raw API unchanged |
| `src/lib/settings.ts` | Pending source and line review |
| `src/lib/setup-wizard.ts` | Pending source and line review; technical stage mapping |
| `src/lib/setup.ts` | Pending source and line review |
| `src/lib/shared-serial-queue.ts` | Intentional technical exception: internal queue exceptions; no authored UI text |
| `src/lib/sign-in-security.ts` | Pending source and line review |
| `src/lib/signature-meanings.ts` | Portuguese meaning labels and new PDF manifestations; Part 11 acceptance pending |
| `src/lib/signature-policy.ts` | Pending source and line review |
| `src/lib/signer-checks.ts` | Pending source and line review |
| `src/lib/signer-data-scope.ts` | Pending source and line review |
| `src/lib/signer-data.ts` | Pending source and line review |
| `src/lib/signer-limit.ts` | Pending source and line review |
| `src/lib/signing-next-field.ts` | Reviewed — Portuguese human-facing labels; internal identifiers and UTC retained |
| `src/lib/signing-receipt.ts` | Pending source and line review; status-only technical contract |
| `src/lib/signing-route.ts` | Pending source and line review |
| `src/lib/signing-steps.ts` | Pending source and line review |
| `src/lib/signing.ts` | Email presentation localized; non-email surface review and runtime evidence pending |
| `src/lib/signup-policy.ts` | pt-BR presentation implemented; focused regression evidence pending; existing API messages retained |
| `src/lib/software-update.ts` | Pending source and line review |
| `src/lib/team-routes.ts` | Pending source and line review |
| `src/lib/teams.ts` | Pending source and line review |
| `src/lib/template-preview.ts` | Reviewed — internal read-only geometry and filters; no user-facing English |
| `src/lib/templates.ts` | pt-BR presentation implemented; remaining server-error translations and runtime acceptance pending |
| `src/lib/text-truncate.ts` | Intentional technical exception: Unicode-safe text truncation |
| `src/lib/theme.ts` | Pending source and line review |
| `src/lib/two-factor-view.ts` | pt-BR presentation implemented; focused regression evidence pending |
| `src/lib/types/domain.ts` | Pending source and line review |
| `src/lib/upload-validation.ts` | Portuguese sender UI implemented; runtime evidence pending; original classifier/API strings retained |
| `src/lib/utils/canonical-json.ts` | Pending source and line review |
| `src/lib/utils/env.ts` | Pending source and line review |
| `src/lib/utils/html.ts` | Pending source and line review |
| `src/lib/utils/limited-body.ts` | Pending source and line review |
| `src/lib/utils/pdf-coords.ts` | Pending source and line review |
| `src/lib/verify-result.ts` | pt-BR presentation implemented; regression evidence pending |
| `src/lib/verify.ts` | Pending source and line review |
| `src/lib/webhooks/admin-route.ts` | Pending source and line review |
| `src/lib/webhooks/deliver.ts` | Pending source and line review |
| `src/lib/webhooks/endpoints.ts` | Pending source and line review |
| `src/lib/webhooks/events.ts` | Pending source and line review |
| `src/lib/webhooks/log.ts` | Pending source and line review |
| `src/lib/webhooks/outbox.ts` | Pending source and line review |
| `src/lib/webhooks/safe-post.ts` | Pending source and line review |
| `src/lib/webhooks/signing.ts` | Pending source and line review |
| `src/lib/whatsapp-delivery.ts` | Pending source and line review |
| `src/lib/whatsapp-draft-contract.ts` | Pending source and line review |
| `src/lib/whatsapp-invites.ts` | Pending source and line review |
| `src/lib/whatsapp-permissions.ts` | Pending source and line review |
| `src/lib/whatsapp-phone.ts` | Brazilian mobile validation and permission core; not wired |
| `src/lib/whatsapp-runtime.ts` | Pending source and line review |
| `src/lib/whatsapp-status-view.ts` | Pending source and line review |
| `src/lib/whatsapp-webhook.ts` | Pending source and line review |
| `src/lib/whole-characters.ts` | Pending source and line review |

The strict checker requires complete reviewed inventory and pt-BR fixtures. Inventory-only never emits full acceptance marker.

| `src/lib/signing-error-localization.ts` | Reviewed — Portuguese known errors and safe fallback, no protocol changes |

| `src/lib/envelope-error-localization.ts` | Reviewed — Portuguese known errors and safe fallback; legacy API values retained |
| `src/lib/auth/sso-errors.ts` | Reviewed — Portuguese SSO error presentation; provider codes unchanged |
| `src/lib/builder-persistence.ts` | Reviewed — Portuguese builder save errors; technical wire and float32 contracts unchanged |
| `src/lib/composer/pdf-links.ts` | Reviewed — Portuguese complexity-limit message; PDF URI and geometry identifiers unchanged |
| `src/lib/dialog-focus.ts` | Intentional technical exception: structural DOM focus helpers without user-facing text |
| `src/lib/envelope-detail-copy.ts` | Reviewed — Portuguese copy recipient and deadline explanations |
| `src/lib/signer-privacy-deployment.ts` | Reviewed — Portuguese deployment notices and provider names |
| `src/lib/use-hydrated.ts` | Intentional technical exception: hydration guard without display text |
