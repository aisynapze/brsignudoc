"use client";

import { settingsErrorMessage } from "@/lib/settings-error-message";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

import { FieldShell, ShellButton } from "@/components/shared/form-shell";
import { ApiKeysPanel } from "@/components/settings/api-keys-panel";
import { BrandingPanel } from "@/components/settings/branding-panel";
import { EmbeddingPanel } from "@/components/settings/embedding-panel";
import { Part11Panel } from "@/components/settings/part11-panel";
import { PeoplePanel } from "@/components/settings/people-panel";
import { RegistrationInvitationsPanel } from "@/components/settings/registration-invitations-panel";
import { SecurityPanel } from "@/components/settings/security-panel";
import { BrLegalPanel } from "@/components/settings/br-legal-panel";
import { SignerDataPanel } from "@/components/settings/signer-data-panel";
import { TeamsPanel } from "@/components/settings/teams-panel";
import { WebhooksPanel } from "@/components/settings/webhooks-panel";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  CUSTOM_DISCLOSURE_LEGAL_NOTE,
  CUSTOM_DISCLOSURE_NOTICE,
  CUSTOM_DISCLOSURE_NOTICE_VERSION,
  tidyDisclosureText,
} from "@/lib/consent-disclosure-notice";
import type { EmailDnsRecord, EmailStatus } from "@/lib/email-status";
import type {
  OrganizationSettingsField,
  OrganizationSettingsView,
} from "@/lib/organization-settings";
import type { SignupMode } from "@/lib/signup-policy";

// The administrator's part of Settings: what the install is called, who can
// sign up, where email comes from, and whether email works yet.

const GENERIC_ERROR_MESSAGE = "Algo deu errado. Tente novamente.";
const RESEND_DOMAINS_URL = "https://resend.com/domains";
const RESEND_MARKETPLACE_URL = "https://vercel.com/marketplace/resend";

type OrganizationSettingsProps = {
  initialSettings: OrganizationSettingsView;
};

type FormErrors = Partial<Record<OrganizationSettingsField, string>>;

function localizeOrganizationErrors(errors: FormErrors): FormErrors {
  const localized: FormErrors = {};
  const messages: Record<string, string> = {
    allowedEmailDomains: "Informe um ou mais domínios, como suaempresa.com.",
    brandColor:
      "Informe uma cor hexadecimal com seis caracteres, como #1a73e8.",
    consentDisclosure:
      "Informe um texto de aceite válido ou deixe o campo em branco.",
    organizationName: "Informe o nome da organização.",
    privacyUrl: "Informe um endereço completo que comece com https://.",
    retentionDays:
      "Informe um número de dias igual ou superior a 30, ou deixe em branco.",
    senderAddress: "Informe um e-mail válido ou deixe em branco.",
    signupMode: "Escolha quem pode criar uma conta.",
    supportAddress: "Informe um e-mail de suporte válido.",
    termsUrl: "Informe um endereço completo que comece com https://.",
  };
  for (const [field, message] of Object.entries(errors)) {
    if (!Object.hasOwn(messages, field) || typeof message !== "string")
      continue;
    let text = messages[field]!;
    if (field === "consentDisclosure") {
      if (message.startsWith("Keep this to "))
        text = "O texto de aceite deve ter no máximo 6.000 caracteres.";
      else if (message.startsWith("Put some words under each heading."))
        text = "Inclua um texto abaixo de cada título iniciado por ##.";
      else if (
        message ===
        'Leia o aviso atualizado sobre o texto de aceite e confirme "Concordo" antes de salvar suas próprias palavras.'
      )
        text = message;
    } else if (
      field === "retentionDays" &&
      message.startsWith("Part 11 mode is on,")
    ) {
      text =
        "O modo Part 11 está ativo. Os envelopes concluídos são mantidos até a exclusão manual. Deixe este campo em branco.";
    }
    localized[field as OrganizationSettingsField] = text;
  }
  return localized;
}

type Feedback = {
  message: string;
  tone: "error" | "success";
} | null;

type SettingsResponse = {
  error?: string;
  fieldErrors?: FormErrors;
  settings?: OrganizationSettingsView;
} | null;

type EmailResponse = {
  error?: string;
  status?: EmailStatus;
  test?: { sent: true; to: string } | { sent: false; message: string };
} | null;

type EmailAction = "add_domain" | "recheck" | "send_test";

const signupModeOptions: Array<{
  description: string;
  label: string;
  value: SignupMode;
}> = [
  {
    description:
      "Somente pessoas com e-mail em um dos seus domínios podem criar uma conta.",
    label: "Pessoas da minha organização",
    value: "domains",
  },
  {
    description: "Não é possível criar novas contas.",
    label: "Ninguém",
    value: "closed",
  },
  {
    description: "Qualquer pessoa que acesse este site pode criar uma conta.",
    label: "Qualquer pessoa",
    value: "open",
  },
];

export function OrganizationSettings({
  initialSettings,
}: OrganizationSettingsProps) {
  const router = useRouter();
  const [values, setValues] = useState(initialSettings);
  const [errors, setErrors] = useState<FormErrors>({});
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isSaving, setIsSaving] = useState(false);
  // Bumped after a save, so the email panel looks again: a new sender
  // address means a different domain to check.
  const [emailRevision, setEmailRevision] = useState(0);
  // The disclosure as last saved, to tell whether a save changes it.
  const [savedConsentDisclosure, setSavedConsentDisclosure] = useState(
    initialSettings.consentDisclosure,
  );
  const [isDisclosureNoticeOpen, setIsDisclosureNoticeOpen] = useState(false);

  function handleChange(field: OrganizationSettingsField) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const nextValue = event.target.value;

      setValues((currentValues) => ({ ...currentValues, [field]: nextValue }));
      setErrors((currentErrors) => ({ ...currentErrors, [field]: undefined }));
      setFeedback(null);
    };
  }

  function setConsentDisclosure(consentDisclosure: string) {
    setValues((currentValues) => ({ ...currentValues, consentDisclosure }));
    setErrors((currentErrors) => ({
      ...currentErrors,
      consentDisclosure: undefined,
    }));
    setFeedback(null);
  }

  function handleBrandColorChange(brandColor: string) {
    setValues((currentValues) => ({ ...currentValues, brandColor }));
    setErrors((currentErrors) => ({ ...currentErrors, brandColor: undefined }));
    setFeedback(null);
  }

  function handleSignupModeChange(signupMode: SignupMode) {
    setValues((currentValues) => ({ ...currentValues, signupMode }));
    setErrors((currentErrors) => ({
      ...currentErrors,
      allowedEmailDomains: undefined,
      signupMode: undefined,
    }));
    setFeedback(null);
  }

  /**
   * Whether saving puts the administrator's own words in place of what
   * signers read now, which needs them to agree to the notice first. Going
   * back to the standard text, or saving the same words again, does not.
   */
  function savingChangesToOwnDisclosure(): boolean {
    const next = tidyDisclosureText(values.consentDisclosure);

    return (
      !values.hosted &&
      next.length > 0 &&
      next !== tidyDisclosureText(values.defaultConsentDisclosure) &&
      next !== tidyDisclosureText(savedConsentDisclosure)
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving) {
      return;
    }

    if (savingChangesToOwnDisclosure()) {
      setIsDisclosureNoticeOpen(true);
      return;
    }

    void saveSettings(false);
  }

  async function saveSettings(disclosureNoticeAgreed: boolean) {
    setIsDisclosureNoticeOpen(false);
    setErrors({});
    setFeedback(null);
    setIsSaving(true);

    try {
      const response = await fetch("/api/admin/settings", {
        body: JSON.stringify({
          allowedEmailDomains: values.allowedEmailDomains,
          brandColor: values.brandColor,
          consentDisclosure: values.consentDisclosure,
          consentDisclosureAcknowledged: disclosureNoticeAgreed,
          consentDisclosureNoticeVersion: CUSTOM_DISCLOSURE_NOTICE_VERSION,
          organizationName: values.organizationName,
          privacyUrl: values.privacyUrl,
          retentionDays: values.retentionDays,
          senderAddress: values.senderAddress,
          signupMode: values.signupMode,
          supportAddress: values.supportAddress,
          termsUrl: values.termsUrl,
        }),
        headers: { "content-type": "application/json" },
        method: "PUT",
      });
      const payload = (await response
        .json()
        .catch(() => null)) as SettingsResponse;

      if (!response.ok || !payload?.settings) {
        setErrors(localizeOrganizationErrors(payload?.fieldErrors ?? {}));
        setFeedback({
          message: settingsErrorMessage(payload?.error),
          tone: "error",
        });
        return;
      }

      setValues(payload.settings);
      setSavedConsentDisclosure(payload.settings.consentDisclosure);
      setEmailRevision((revision) => revision + 1);
      setFeedback({
        message: "Configurações da organização salvas.",
        tone: "success",
      });
      // The header and the accent color come from the layout around this
      // page, which only looks them up again when asked to.
      router.refresh();
    } catch {
      setFeedback({ message: GENERIC_ERROR_MESSAGE, tone: "error" });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section
      className="panel scroll-mt-6 p-6 sm:p-8"
      data-animate="enter"
      data-animate-delay="2"
      id="organization"
    >
      <div className="space-y-8">
        <div className="space-y-2">
          <p className="section-eyebrow">Administrador</p>
          <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-(--fg)">
            Organização
          </h2>
          <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
            Estas configurações valem para todas as pessoas que utilizam o site.
            Somente administradores podem visualizá-las e alterá-las.
          </p>
        </div>

        {feedback ? (
          <p
            className={`notice ${
              feedback.tone === "success" ? "notice-success" : "notice-danger"
            }`}
            role={feedback.tone === "error" ? "alert" : "status"}
          >
            {feedback.message}
          </p>
        ) : null}

        <form className="space-y-8" noValidate onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldShell
              disabled={isSaving}
              error={errors.organizationName}
              helper="Exibido no cabeçalho e em todos os e-mails enviados pelo site."
              label="Nome da organização"
              name="organization-name"
              onChange={handleChange("organizationName")}
              readOnly={false}
              value={values.organizationName}
            />
          </div>

          {/* The hosted service runs under its own name, mark and color. */}
          {!values.hosted ? (
            <BrandingPanel
              brandColor={values.brandColor}
              brandColorError={errors.brandColor}
              disabled={isSaving}
              logoUrl={values.logoUrl}
              onBrandColorChange={handleBrandColorChange}
              onLogoChange={(logoUrl) =>
                setValues((currentValues) => ({ ...currentValues, logoUrl }))
              }
            />
          ) : null}

          <fieldset className="space-y-4 border-t border-(--border) pt-8">
            <legend className="float-left mb-4 w-full text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
              Quem pode criar uma conta
            </legend>
            <p className="clear-both max-w-2xl text-sm leading-6 text-(--secondary)">
              {values.part11Mode
                ? "O modo Part 11 está ativo, portanto esta regra também vale para signatários. Envelopes Part 11 são enviados apenas a contas com identidade confirmada por administrador em Pessoas. Escolha uma regra que permita aos destinatários criar uma conta."
                : "Esta regra se aplica a quem envia documentos. Quem recebe um documento para assinar não precisa de conta."}
            </p>
            <div className="space-y-3">
              {signupModeOptions.map((option) => (
                <label
                  className="flex cursor-pointer items-start gap-3 rounded-2xl bg-(--surface) px-4 py-3.5 ring-2 ring-transparent transition has-[:checked]:bg-(--accent-softer) has-[:checked]:ring-(--accent)"
                  key={option.value}
                >
                  <input
                    checked={values.signupMode === option.value}
                    className="mt-1 size-4 accent-(--accent)"
                    disabled={isSaving}
                    name="signup-mode"
                    onChange={() => handleSignupModeChange(option.value)}
                    type="radio"
                    value={option.value}
                  />
                  <span className="space-y-1">
                    <span className="block text-sm font-bold text-(--fg)">
                      {option.label}
                    </span>
                    <span className="block text-sm leading-6 text-(--secondary)">
                      {option.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            {values.signupMode === "domains" || errors.allowedEmailDomains ? (
              <div className="max-w-xl">
                <FieldShell
                  disabled={isSaving}
                  error={errors.allowedEmailDomains}
                  helper="Separe os domínios por vírgulas."
                  label="Domínios de e-mail"
                  name="allowed-email-domains"
                  onChange={handleChange("allowedEmailDomains")}
                  placeholder="yourcompany.com"
                  readOnly={false}
                  value={values.allowedEmailDomains}
                />
              </div>
            ) : null}
          </fieldset>

          <div className="space-y-5 border-t border-(--border) pt-8">
            <h3 className="text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
              Endereços de e-mail
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldShell
                disabled={isSaving || values.senderAddressFromEnv}
                error={errors.senderAddress}
                helper={
                  values.senderAddressFromEnv
                    ? "Definido pela variável de ambiente RESEND_FROM_EMAIL."
                    : "Endereço de envio em um domínio próprio. Um subdomínio, como notifications@sign.suaempresa.com.br, separa os e-mails do site dos e-mails cotidianos."
                }
                label="E-mail do remetente"
                name="sender-address"
                onChange={handleChange("senderAddress")}
                placeholder="sign@yourcompany.com"
                readOnly={values.senderAddressFromEnv}
                type="email"
                value={values.senderAddress}
              />
              <FieldShell
                disabled={isSaving || values.supportAddressFromEnv}
                error={errors.supportAddress}
                helper={
                  values.supportAddressFromEnv
                    ? "Definido pela variável de ambiente SUPPORT_EMAIL."
                    : "Endereço para respostas e dúvidas dos signatários."
                }
                label="E-mail de suporte"
                name="support-address"
                onChange={handleChange("supportAddress")}
                placeholder="help@yourcompany.com"
                readOnly={values.supportAddressFromEnv}
                type="email"
                value={values.supportAddress}
              />
            </div>
          </div>

          {!values.hosted ? (
            <div className="space-y-5 border-t border-(--border) pt-8">
              <div className="space-y-2">
                <h3 className="text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
                  Termos e política de privacidade
                </h3>
                <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
                  Opcional. Links para páginas do seu site, exibidos no rodapé
                  desta instalação e nos e-mails.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FieldShell
                  disabled={isSaving}
                  error={errors.termsUrl}
                  label="Link dos termos"
                  name="terms-url"
                  onChange={handleChange("termsUrl")}
                  placeholder="https://yourcompany.com/terms"
                  readOnly={false}
                  value={values.termsUrl}
                />
                <FieldShell
                  disabled={isSaving}
                  error={errors.privacyUrl}
                  label="Link da política de privacidade"
                  name="privacy-url"
                  onChange={handleChange("privacyUrl")}
                  placeholder="https://yourcompany.com/privacy"
                  readOnly={false}
                  value={values.privacyUrl}
                />
              </div>
              <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
                Sem link para a política de privacidade, os signatários veem{" "}
                <a
                  className="font-semibold text-(--accent-ink) underline decoration-[rgb(var(--accent-rgb)/0.35)] underline-offset-4"
                  href="/signer-privacy"
                  target="_blank"
                >
                  um aviso gerado a partir destas configurações
                </a>
                . Confira se está adequado à sua organização.
              </p>
            </div>
          ) : null}

          {!values.hosted ? (
            <div className="space-y-5 border-t border-(--border) pt-8">
              <div className="space-y-2">
                <h3 className="text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
                  Consentimento antes da assinatura
                </h3>
                <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
                  Opcional. Os signatários leem e confirmam o uso de registros e
                  assinaturas eletrônicas antes de assinar. Deixe em branco para
                  usar o texto padrão ou escolha editá-lo a partir do padrão. O
                  texto apresentado a cada signatário é preservado no registro.
                </p>
              </div>
              <Field className="gap-2 text-sm">
                <FieldLabel
                  className="text-[0.8125rem] font-semibold text-(--secondary)"
                  htmlFor="consent-disclosure"
                >
                  Texto de consentimento
                </FieldLabel>
                <Textarea
                  aria-describedby="consent-disclosure-description"
                  aria-invalid={errors.consentDisclosure ? true : undefined}
                  className={
                    errors.consentDisclosure
                      ? "min-h-48 border-(--danger)"
                      : "min-h-48"
                  }
                  disabled={isSaving}
                  id="consent-disclosure"
                  maxLength={6000}
                  name="consent-disclosure"
                  onChange={(event) => setConsentDisclosure(event.target.value)}
                  placeholder="Texto padrão"
                  value={values.consentDisclosure}
                />
                {errors.consentDisclosure ? (
                  <FieldError
                    className="text-xs font-semibold text-(--danger)"
                    id="consent-disclosure-description"
                  >
                    {errors.consentDisclosure}
                  </FieldError>
                ) : (
                  <FieldDescription
                    className="text-xs leading-5 text-(--tertiary)"
                    id="consent-disclosure-description"
                  >
                    Separe parágrafos com uma linha em branco. Use ## e um
                    espaço para criar um título. Use {"{sender}"} no lugar do
                    nome do remetente e {"{contact}"} no lugar do endereço de
                    contato.
                  </FieldDescription>
                )}
                <p className="text-xs leading-5 text-(--secondary)">
                  {CUSTOM_DISCLOSURE_LEGAL_NOTE}
                </p>
              </Field>
              <div className="flex flex-wrap gap-3">
                <ShellButton
                  disabled={isSaving}
                  onClick={() =>
                    setConsentDisclosure(values.defaultConsentDisclosure)
                  }
                  variant="secondary"
                >
                  Editar a partir do texto padrão
                </ShellButton>
                {values.consentDisclosure.length > 0 ? (
                  <ShellButton
                    disabled={isSaving}
                    onClick={() => setConsentDisclosure("")}
                    variant="ghost"
                  >
                    Usar texto padrão
                  </ShellButton>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="space-y-5 border-t border-(--border) pt-8">
            <div className="space-y-2">
              <h3 className="text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
                Retenção de documentos concluídos
              </h3>
              <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
                Opcional. Após esse prazo, envelopes concluídos, recusados ou
                cancelados são excluídos com suas trilhas de auditoria. O
                remetente recebe um e-mail 30 dias antes. Deixe em branco para
                manter até exclusão manual. Muitos registros exigem guarda por
                anos; confira as obrigações aplicáveis antes de definir o prazo.
              </p>
            </div>
            <div className="max-w-xs">
              <FieldShell
                disabled={isSaving || values.part11Mode}
                error={errors.retentionDays}
                helper={
                  values.part11Mode
                    ? "Desativada no modo Part 11: esses registros só podem ser excluídos manualmente."
                    : undefined
                }
                label="Dias de retenção"
                name="retention-days"
                onChange={handleChange("retentionDays")}
                placeholder="Manter até exclusão"
                readOnly={false}
                value={values.retentionDays}
              />
            </div>
          </div>

          <ShellButton className="w-fit" loading={isSaving} type="submit">
            {isSaving ? "Salvando..." : "Salvar configurações da organização"}
          </ShellButton>
        </form>

        {isDisclosureNoticeOpen ? (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) {
                setIsDisclosureNoticeOpen(false);
              }
            }}
          >
            <DialogContent
              className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto sm:p-8"
              showCloseButton={false}
            >
              <DialogHeader className="space-y-3">
                <DialogTitle>{CUSTOM_DISCLOSURE_NOTICE.title}</DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-3 text-sm leading-6 text-(--secondary)">
                    {CUSTOM_DISCLOSURE_NOTICE.paragraphs.map((paragraph) => (
                      <p key={paragraph.text}>
                        {paragraph.lead ? (
                          <strong className="font-bold text-(--fg)">
                            {paragraph.lead}{" "}
                          </strong>
                        ) : null}
                        {paragraph.text}
                      </p>
                    ))}
                  </div>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-3 sm:justify-end">
                <ShellButton
                  onClick={() => setIsDisclosureNoticeOpen(false)}
                  variant="secondary"
                >
                  Cancelar
                </ShellButton>
                <ShellButton onClick={() => void saveSettings(true)}>
                  {CUSTOM_DISCLOSURE_NOTICE.agree}
                </ShellButton>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        ) : null}

        <EmailSetupPanel key={emailRevision} />

        {/* The hosted service's accounts are strangers to each other, not
            one organization, so it has no list of them here. */}
        {!values.hosted ? (
          <div id="settings-people" className="scroll-mt-28">
            <div className="space-y-4">
              <PeoplePanel part11Mode={values.part11Mode} />
              <RegistrationInvitationsPanel />
            </div>
          </div>
        ) : null}

        {!values.hosted ? (
          <div id="settings-teams" className="scroll-mt-28">
            <TeamsPanel />
          </div>
        ) : null}

        {!values.hosted ? (
          <div id="settings-security" className="scroll-mt-28">
            <SecurityPanel
              initialRequireTwoFactor={values.requireTwoFactor}
              initialSessionIdleMinutes={values.sessionIdleMinutes}
              initialSessionMaxHours={values.sessionMaxHours}
            />
          </div>
        ) : null}

        {!values.hosted ? (
          <div id="settings-part11" className="scroll-mt-28">
            <Part11Panel initialEnabled={values.part11Mode} />
          </div>
        ) : null}

        {!values.hosted ? (
          <div id="settings-api-keys" className="scroll-mt-28">
            <ApiKeysPanel />
          </div>
        ) : null}

        {!values.hosted ? (
          <div id="settings-webhooks" className="scroll-mt-28">
            <WebhooksPanel />
          </div>
        ) : null}

        {!values.hosted ? (
          <div id="settings-embedding" className="scroll-mt-28">
            <EmbeddingPanel />
          </div>
        ) : null}

        <div id="br-legal" className="scroll-mt-28">
          <BrLegalPanel />
        </div>
        <div id="signer-data" className="scroll-mt-28">
          <SignerDataPanel />
        </div>
      </div>
    </section>
  );
}

async function fetchEmailStatus(
  signal: AbortSignal,
): Promise<{ error: string; status: null } | { status: EmailStatus }> {
  const response = await fetch("/api/admin/email", { signal });
  const payload = (await response.json().catch(() => null)) as EmailResponse;

  if (!response.ok || !payload?.status) {
    return { error: settingsErrorMessage(payload?.error), status: null };
  }

  return { status: payload.status };
}

function EmailSetupPanel() {
  const [status, setStatus] = useState<EmailStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<EmailAction | null>(null);
  const [testResult, setTestResult] = useState<Feedback>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetchEmailStatus(controller.signal)
      .then((result) => {
        if (result.status) {
          setLoadError(null);
          setStatus(result.status);
        } else {
          setLoadError(result.error);
        }
      })
      .catch((error: unknown) => {
        // Leaving the page cancels the request; that is not a failure.
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setLoadError(GENERIC_ERROR_MESSAGE);
        }
      });

    return () => controller.abort();
  }, []);

  async function runAction(action: EmailAction) {
    if (pendingAction) {
      return;
    }

    setPendingAction(action);
    setTestResult(null);

    try {
      const response = await fetch("/api/admin/email", {
        body: JSON.stringify({ action }),
        headers: { "content-type": "application/json" },
        method: "POST",
      });
      const payload = (await response
        .json()
        .catch(() => null)) as EmailResponse;

      if (payload?.status) {
        setLoadError(null);
        setStatus(payload.status);
      }

      if (payload?.test) {
        setTestResult(
          payload.test.sent
            ? {
                message: `E-mail de teste enviado para ${payload.test.to}. Confira a caixa de entrada.`,
                tone: "success",
              }
            : {
                message: settingsErrorMessage(payload.test.message),
                tone: "error",
              },
        );
      } else if (!response.ok) {
        setLoadError(settingsErrorMessage(payload?.error));
      }
    } catch {
      setLoadError(GENERIC_ERROR_MESSAGE);
    } finally {
      setPendingAction(null);
    }
  }

  const summary = status ? describeEmailStatus(status) : null;
  const canSendTest =
    status !== null &&
    status.state !== "missing_key" &&
    status.state !== "capture" &&
    status.state !== "capture_refused";

  return (
    <div className="space-y-5 border-t border-(--border) pt-8" id="email-setup">
      <h3 className="text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
        Configuração de e-mail
      </h3>

      {loadError ? (
        <p className="notice notice-danger" role="alert">
          {loadError}
        </p>
      ) : null}

      {!summary ? (
        loadError ? null : (
          <p className="text-sm text-(--secondary)">Conferindo e-mail…</p>
        )
      ) : (
        <div
          className={`space-y-2 rounded-2xl px-5 py-4 ${
            summary.ready ? "bg-(--success-soft)" : "bg-(--surface)"
          }`}
          data-email-state={status?.state}
        >
          <p className="text-sm font-bold text-(--fg)">{summary.title}</p>
          {summary.lines.map((line) => (
            <p className="text-sm leading-6 text-(--secondary)" key={line}>
              {line}
            </p>
          ))}
          {summary.steps ? (
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-(--secondary) marker:font-semibold marker:text-(--fg)">
              {summary.steps.map((step) => (
                <li key={step.text}>
                  {step.text}
                  {step.link ? (
                    <>
                      {" "}
                      <a
                        className="font-semibold text-(--accent-ink) underline underline-offset-4"
                        href={step.link.href}
                        rel="noreferrer"
                        target="_blank"
                      >
                        {step.link.label}
                      </a>
                    </>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      )}

      {status?.state === "domain_pending" ? (
        <DnsRecordsTable domain={status.domain} records={status.records} />
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {status?.state === "domain_missing" ? (
          <ShellButton
            disabled={pendingAction !== null}
            loading={pendingAction === "add_domain"}
            onClick={() => void runAction("add_domain")}
          >
            {pendingAction === "add_domain"
              ? "Adicionando..."
              : `Configurar ${status.domain}`}
          </ShellButton>
        ) : null}
        {status?.state === "domain_pending" ? (
          <ShellButton
            disabled={pendingAction !== null}
            loading={pendingAction === "recheck"}
            onClick={() => void runAction("recheck")}
          >
            {pendingAction === "recheck"
              ? "Conferindo..."
              : "Conferir registros DNS"}
          </ShellButton>
        ) : null}
        {canSendTest ? (
          <ShellButton
            disabled={pendingAction !== null}
            loading={pendingAction === "send_test"}
            onClick={() => void runAction("send_test")}
            variant="secondary"
          >
            {pendingAction === "send_test"
              ? "Enviando..."
              : "Enviar e-mail de teste"}
          </ShellButton>
        ) : null}
        {status?.state === "restricted_key" ||
        status?.state === "error" ||
        status?.state === "test_sender" ? (
          <ShellButton href={RESEND_DOMAINS_URL} variant="ghost">
            Abrir Resend
          </ShellButton>
        ) : null}
      </div>

      {testResult ? (
        <p
          className={`notice ${
            testResult.tone === "success" ? "notice-success" : "notice-danger"
          }`}
          role={testResult.tone === "error" ? "alert" : "status"}
        >
          {testResult.message}
        </p>
      ) : null}
    </div>
  );
}

type EmailStep = {
  link?: { href: string; label: string };
  text: string;
};

function describeEmailStatus(status: EmailStatus): {
  lines: string[];
  ready: boolean;
  steps?: EmailStep[];
  title: string;
} {
  switch (status.state) {
    case "capture":
      return {
        lines: [
          "Ambiente de desenvolvimento. Os e-mails são gravados em uma pasta desta máquina em vez de serem enviados.",
        ],
        ready: true,
        title: "E-mails capturados, não enviados",
      };
    case "capture_refused":
      return status.onVercel
        ? {
            lines: [
              "EMAIL_DRIVER=capture descarta os envios e não pode ser usado em produção. O site recusa os envios, inclusive confirmações de cadastro e convites de assinatura.",
            ],
            ready: false,
            steps: [
              {
                text: "No projeto Vercel, abra Settings e Environment Variables. Remova EMAIL_DRIVER ou defina seu valor como resend.",
              },
              {
                link: {
                  href: RESEND_MARKETPLACE_URL,
                  label: "Resend no Vercel Marketplace",
                },
                text: "Conecte o Resend e confira se RESEND_API_KEY está definida para Production.",
              },
              {
                text: "Abra Deployments, o menu ••• da última implantação de produção e escolha Redeploy. Depois, recarregue esta página.",
              },
            ],
            title: "Não é possível enviar e-mails com EMAIL_DRIVER=capture",
          }
        : {
            lines: [
              "EMAIL_DRIVER=capture descarta os envios e não pode ser usado em produção. O site recusa os envios, inclusive confirmações de cadastro e convites de assinatura.",
            ],
            ready: false,
            steps: [
              {
                text: "Remova EMAIL_DRIVER=capture das variáveis de ambiente da instalação ou defina EMAIL_DRIVER=resend.",
              },
              {
                link: {
                  href: "https://resend.com/api-keys",
                  label: "Chaves de API do Resend",
                },
                text: "Configure o provedor de entrega definindo RESEND_API_KEY, caso ainda não esteja definida.",
              },
              { text: "Reinicie o aplicativo e recarregue esta página." },
            ],
            title: "Não é possível enviar e-mails com EMAIL_DRIVER=capture",
          };
    case "missing_key":
      return status.onVercel
        ? {
            lines: [
              "Esta instalação não possui chave de API do Resend e não consegue enviar confirmações de cadastro nem convites de assinatura.",
            ],
            ready: false,
            steps: [
              {
                link: {
                  href: RESEND_MARKETPLACE_URL,
                  label: "Resend no Vercel Marketplace",
                },
                text: "Abra o Resend no Vercel Marketplace. Selecione Install (ou Connect Project, se sua equipe já usa o Resend) e conecte-o a este projeto.",
              },
              {
                text: "No projeto Vercel, abra Settings e Environment Variables e confira se RESEND_API_KEY está definida para Production.",
              },
              {
                text: "Em Deployments, abra o menu ••• da última implantação de produção e escolha Redeploy. Variáveis de ambiente só chegam às implantações realizadas após sua definição; é preciso reimplantar o site.",
              },
              {
                text: "Quando a nova implantação estiver pronta, recarregue esta página.",
              },
            ],
            title: "E-mail não conectado",
          }
        : {
            lines: [
              "Esta instalação não possui chave de API do Resend e não consegue enviar confirmações de cadastro nem convites de assinatura.",
            ],
            ready: false,
            steps: [
              {
                link: {
                  href: "https://resend.com/api-keys",
                  label: "Chaves de API do Resend",
                },
                text: "Crie uma chave de API do Resend com acesso completo para que esta página possa adicionar seu domínio e conferir os registros DNS.",
              },
              {
                text: "Defina a chave na variável de ambiente RESEND_API_KEY da instalação.",
              },
              { text: "Reinicie o aplicativo e recarregue esta página." },
            ],
            title: "E-mail não conectado",
          };
    case "test_sender":
      return {
        lines: [
          `O envio usa o endereço compartilhado de teste do Resend (${status.senderAddress}). O Resend entrega apenas ao titular da conta; signatários e novos usuários ainda não receberão mensagens.`,
          'Informe um endereço de domínio próprio em "E-mail do remetente" e salve. Os registros DNS aparecerão aqui.',
        ],
        ready: false,
        title: "E-mails entregues apenas a você",
      };
    case "domain_missing":
      return {
        lines: [
          `${status.domain} ainda não foi adicionado à sua conta Resend. Configure-o aqui para obter os registros DNS de comprovação de domínio.`,
        ],
        ready: false,
        title: `É necessário configurar ${status.domain}`,
      };
    case "domain_pending":
      return {
        lines: [
          `Adicione estes registros no gerenciador DNS de ${status.domain} e confira-os. A propagação pode demorar alguns minutos ou mais.`,
          ...(status.mayAlreadySend
            ? [
                "O Resend verificou parte do domínio. O envio pode já funcionar; envie um e-mail de teste para conferir.",
              ]
            : []),
        ],
        ready: false,
        title: `Aguardando registros DNS de ${status.domain}`,
      };
    case "restricted_key":
      return {
        lines: [
          `A chave do Resend permite apenas envio de e-mails e não pode conferir ${status.domain} aqui. Abra o Resend para adicionar o domínio e consultar os registros DNS.`,
          "Depois, envie um e-mail de teste. O recebimento confirma o funcionamento do envio.",
        ],
        ready: false,
        title: "Concluir configuração do domínio no Resend",
      };
    case "ready":
      return {
        lines: [
          `Os e-mails são enviados por ${status.senderAddress} e o domínio ${status.domain} está verificado.`,
        ],
        ready: true,
        title: "Envio de e-mail funcionando",
      };
    case "error":
      return {
        lines: [
          `Não foi possível consultar o Resend sobre o envio desta instalação: ${status.message}`,
        ],
        ready: false,
        title: "Não foi possível conferir o e-mail",
      };
  }
}

function DnsRecordsTable({
  domain,
  records,
}: {
  domain: string;
  records: readonly EmailDnsRecord[];
}) {
  if (records.length === 0) {
    return (
      <p className="text-sm leading-6 text-(--secondary)">
        O Resend não retornou registros de {domain}. Abra o Resend para
        consultá-los.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-(--border)">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <caption className="sr-only">
          Registros DNS para adicionar a {domain}
        </caption>
        <thead>
          <tr className="border-b border-(--border) bg-(--surface) text-xs text-(--tertiary)">
            <th className="px-4 py-3 font-semibold" scope="col">
              Tipo
            </th>
            <th className="px-4 py-3 font-semibold" scope="col">
              Nome
            </th>
            <th className="px-4 py-3 font-semibold" scope="col">
              Valor
            </th>
            <th className="px-4 py-3 font-semibold" scope="col">
              Situação
            </th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr
              className="border-b border-(--border) align-top last:border-b-0"
              key={`${record.type}-${record.name}-${record.value}`}
            >
              <td className="px-4 py-3 font-semibold text-(--fg)">
                {record.type}
                {record.priority !== null ? (
                  <span className="block text-xs font-normal text-(--tertiary)">
                    Prioridade {record.priority}
                  </span>
                ) : null}
              </td>
              <td className="px-4 py-3 font-mono text-[0.8rem] break-all text-(--fg)">
                {record.name}
              </td>
              <td className="px-4 py-3 font-mono text-[0.8rem] break-all text-(--fg)">
                {record.value}
              </td>
              <td className="px-4 py-3 text-(--secondary)">
                {record.status === "verified"
                  ? "Encontrado"
                  : "Ainda não encontrado"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
