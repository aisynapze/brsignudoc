"use client";

import {
  useState,
  useRef,
  useEffect,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";

import { Brand } from "@/components/layout/brand";
import { PublicLegalFooter } from "@/components/layout/public-legal-links";
import { FieldShell, ShellButton } from "@/components/shared/form-shell";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { cn } from "@/lib/cn";
import {
  buildSenderAddress,
  DEFAULT_SENDER_LOCAL_PART,
  DEFAULT_SENDING_SUBDOMAIN,
  joinSendingDomain,
  normalizeSubdomain,
  readResendEmailDomain,
  suggestSendingRootDomain,
  type SenderAddressParts,
} from "@/lib/sending-domain";
import type { SetupFieldName, SetupView } from "@/lib/setup";
import { emailSchema, nameSchema } from "@/lib/schemas/common";
import {
  setupErrorStep,
  setupSteps,
  setupSuccessPath,
  setupRecoveryKind,
  type SetupStep,
} from "@/lib/setup-wizard";
import { useHydrated } from "@/lib/use-hydrated";
import { getEmailDomain, suggestSignupPolicy } from "@/lib/signup-policy";

export type SetupShellView =
  | Exclude<SetupView, { view: "complete" }>
  | { view: "complete" }
  | { view: "no_database" };

type SetupShellProps = {
  hosted: boolean;
  onVercel: boolean;
  /**
   * A support address setup does not ask for, because SUPPORT_EMAIL sets it
   * or one is saved already. Its domain helps guess the sending domain.
   */
  knownSupportAddress: string | null;
  /** RESEND_EMAIL_DOMAIN, set by the Resend integration on Vercel. */
  resendDomain: string | null;
  /** The host this site answers on, used to guess the sending domain. */
  siteHost: string | null;
  view: SetupShellView;
};

type SetupValues = Record<SetupFieldName, string>;
type SetupErrors = Partial<Record<SetupFieldName, string>>;

type SetupResponse = {
  error?: string;
  fieldErrors?: SetupErrors;
  redirectTo?: string;
} | null;

const GENERIC_ERROR_MESSAGE =
  "Não foi possível concluir a configuração. Tente novamente.";

const setupMessages: Readonly<Record<string, string>> = {
  "Enter a valid email address": "Informe um e-mail válido",
  "Enter your full name": "Informe seu nome completo",
  "Enter the name of your organization": "Informe o nome da organização",
  "Password must be at least 15 characters":
    "A senha deve ter pelo menos 15 caracteres",
  "Password must be at most 128 characters":
    "A senha deve ter no máximo 128 caracteres",
  "Enter a valid email address, or leave this empty":
    "Informe um e-mail válido ou deixe em branco",
  "Enter the setup token": "Informe o token de configuração",
  "Enter an email address people can write to for help":
    "Informe um e-mail de suporte",
  "This is not the setup token for this site":
    "Este não é o token de configuração desta instalação",
  "The setup token is not correct.": "O token de configuração está incorreto.",
  "Check the highlighted fields.": "Confira os campos destacados.",
  "This site already has accounts. Set the SETUP_TOKEN environment variable and redeploy to choose its administrator.":
    "Esta instalação já possui contas. Defina SETUP_TOKEN e reimplante para escolher o administrador.",
  "Setup is already running. Try again in a moment.":
    "A configuração já está em andamento. Tente novamente em instantes.",
  "This site has already been set up.": "Esta instalação já foi configurada.",
  "The database is not ready yet. Deploy again so the tables can be created.":
    "O banco de dados ainda não está pronto. Reimplante para criar as tabelas.",
  "The administrator account was not created.":
    "A conta administradora não foi criada.",
  "Sign in with the account that should become the administrator, then open this page again.":
    "Entre com a conta que deverá administrar a instalação e reabra esta página.",
  "Verify your email address before becoming the administrator.":
    "Confirme seu e-mail antes de se tornar administrador.",
  "Your account was not found.": "Sua conta não foi encontrada.",
  "Enter a domain, such as acmecorp.com":
    "Informe um domínio, como empresa.com.br",
  "Use letters, numbers and hyphens, such as sign":
    "Use letras, números e hífens, como sign",
  "Use letters, numbers, dots and hyphens, such as notifications":
    "Use letras, números, pontos e hífens, como notifications",
};

function describeSetupError(message: string): string {
  const domain =
    /^Mail cannot be sent from (.+)\. Use a domain your organization owns\.$/.exec(
      message,
    );
  if (domain) {
    return `Não é possível enviar e-mails de ${domain[1]}. Use um domínio da organização.`;
  }
  return Object.hasOwn(setupMessages, message)
    ? setupMessages[message]!
    : message;
}

const emptyValues: SetupValues = {
  email: "",
  fullName: "",
  organizationName: "",
  password: "",
  senderAddress: "",
  setupToken: "",
  supportAddress: "",
};

export function SetupShell({
  hosted,
  knownSupportAddress,
  onVercel,
  resendDomain,
  siteHost,
  view,
}: SetupShellProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <header>
        <div className="page-width flex items-center justify-between gap-4 py-4">
          <Brand href="/setup" />
          <span className="pill pill-accent">Configuração inicial</span>
        </div>
      </header>

      <main className="page-width flex flex-1 items-start justify-center py-8 sm:py-14">
        <div className="flex w-full justify-center" data-animate="enter">
          <section className="panel w-full max-w-[560px] p-5 sm:p-10">
            <SetupContent
              hosted={hosted}
              knownSupportAddress={knownSupportAddress}
              onVercel={onVercel}
              resendDomain={resendDomain}
              siteHost={siteHost}
              view={view}
            />
          </section>
        </div>
      </main>

      <PublicLegalFooter />
    </div>
  );
}

function SetupContent({
  hosted,
  knownSupportAddress,
  onVercel,
  resendDomain,
  siteHost,
  view,
}: SetupShellProps) {
  if (view.view === "no_database") {
    return (
      <SetupNotice title="Conectar banco de dados">
        <p>
          Esta instalação ainda não possui banco de dados para armazenar contas
          ou documentos.
        </p>
        {onVercel ? (
          <p>
            Na Vercel, abra a aba Storage do projeto, adicione um banco Neon
            Postgres e conecte-o ao projeto. Reimplante e recarregue a página.
          </p>
        ) : (
          <p>
            Defina DATABASE_URL para um banco Postgres, execute
            <code>npm run db:migrate</code>, reinicie o aplicativo e recarregue
            esta página.
          </p>
        )}
      </SetupNotice>
    );
  }

  if (view.view === "unmigrated") {
    return (
      <SetupNotice title="O banco de dados não está pronto">
        <p>
          O banco está conectado, mas suas tabelas ainda não foram criadas ou
          pertencem a uma versão anterior.
        </p>
        {onVercel ? (
          <p>
            Reimplante o projeto. As tabelas são criadas durante a implantação
            de produção. Depois, recarregue a página.
          </p>
        ) : (
          <p>
            Execute <code>npm run db:migrate</code>, reinicie o aplicativo e
            recarregue a página.
          </p>
        )}
      </SetupNotice>
    );
  }

  if (view.view === "claim") {
    if (!view.tokenConfigured) {
      return (
        <SetupNotice title="Escolher administrador">
          <p>
            Esta instalação já possui contas, mas não tem administrador. Defina
            um segredo próprio em SETUP_TOKEN, reimplante e volte a esta página.
          </p>
          <p>
            O token garante que apenas quem controla a implantação possa
            tornar-se administrador.
          </p>
        </SetupNotice>
      );
    }

    if (!view.signedInEmail) {
      return (
        <SetupNotice title="Escolher administrador">
          <p>
            Esta instalação já possui contas, mas não tem administrador. Entre
            com a conta que deverá administrar a instalação e reabra esta
            página.
          </p>
          <ShellButton className="w-full" href="/login" variant="primary">
            Ir para a página de entrada
          </ShellButton>
        </SetupNotice>
      );
    }
  }

  if (view.view === "complete") {
    return null;
  }

  return (
    <SetupForm
      hosted={hosted}
      knownSupportAddress={knownSupportAddress}
      resendDomain={resendDomain}
      siteHost={siteHost}
      view={view}
    />
  );
}

function SetupNotice({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h1 className="text-[clamp(1.875rem,4.5vw,2.375rem)] font-extrabold leading-[1.08] tracking-[-0.035em] text-(--fg)">
          {title}
        </h1>
      </div>
      <div className="space-y-4 text-sm leading-6 text-muted-foreground [&_code]:rounded-md [&_code]:bg-(--surface) [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.8125rem] [&_code]:text-(--fg)">
        {children}
      </div>
    </div>
  );
}

function describeSignupStart(email: string, hosted: boolean): string | null {
  if (hosted) {
    return null;
  }

  if (!getEmailDomain(email)) {
    return null;
  }

  const policy = suggestSignupPolicy(email);

  if (policy.signupMode === "domains") {
    return `Outras pessoas com endereço @${policy.allowedEmailDomains[0]} poderão criar contas. Altere essa regra em Configurações.`;
  }

  return "Inicialmente, apenas você terá uma conta. Autorize outras pessoas em Configurações.";
}

type SenderErrors = Partial<Record<keyof SenderAddressParts, string>>;

function SetupForm({
  hosted,
  knownSupportAddress,
  resendDomain,
  siteHost,
  view,
}: {
  hosted: boolean;
  knownSupportAddress: string | null;
  resendDomain: string | null;
  siteHost: string | null;
  view: Extract<SetupShellView, { view: "claim" | "create" }>;
}) {
  const hydrated = useHydrated();
  const submitLock = useRef(false);
  const switchLock = useRef(false);
  const [recovery, setRecovery] = useState(false);
  const [values, setValues] = useState<SetupValues>(emptyValues);
  // The domain the Resend integration set up comes first. Without one,
  // until the administrator types a domain of their own, it follows what
  // setup can tell from the site's address and the emails typed above.
  const [integrationSender] = useState(() =>
    readResendEmailDomain(resendDomain),
  );
  const [sender, setSender] = useState<SenderAddressParts>(
    () =>
      integrationSender ?? {
        localPart: DEFAULT_SENDER_LOCAL_PART,
        rootDomain: "",
        subdomain: DEFAULT_SENDING_SUBDOMAIN,
      },
  );
  const [rootDomainEdited, setRootDomainEdited] = useState(
    integrationSender !== null,
  );
  const [senderErrors, setSenderErrors] = useState<SenderErrors>({});
  const [errors, setErrors] = useState<SetupErrors>({});
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);
  const isCreate = view.view === "create";
  const steps = setupSteps(isCreate);
  const [step, setStep] = useState<SetupStep>("organization");
  const stepIndex = steps.indexOf(step);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current !== step) {
      stepHeadingRef.current?.focus();
      previousStep.current = step;
    }
  }, [step]);
  const requiresToken = isCreate ? view.requiresToken : true;
  const asksForSender = isCreate && !view.senderAddressFromEnv;
  const asksForSupport = view.asksForSupportAddress;
  const suggestedRootDomain = asksForSender
    ? suggestSendingRootDomain({
        emails: [values.email, values.supportAddress, knownSupportAddress],
        siteHost,
      })
    : null;
  const senderParts: SenderAddressParts = {
    ...sender,
    rootDomain: rootDomainEdited
      ? sender.rootDomain
      : (suggestedRootDomain ?? ""),
  };

  function handleSenderChange(field: keyof SenderAddressParts) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const nextValue = event.target.value;

      if (field === "rootDomain") {
        setRootDomainEdited(true);
      }

      setSender((current) => ({ ...current, [field]: nextValue }));
      setSenderErrors((current) => ({ ...current, [field]: undefined }));
      setErrors((current) => ({ ...current, senderAddress: undefined }));
      setBannerMessage(null);
    };
  }

  async function handleSwitchAccount() {
    if (!hydrated || switchLock.current || submitLock.current || recovery) {
      return;
    }

    switchLock.current = true;
    setIsSwitchingAccount(true);

    // The login page sends anyone who is signed in on to the dashboard, so
    // the current session has to end before it will show its form.
    const result = await authClient.signOut().catch(() => null);
    if (!result || result.error) {
      setBannerMessage("Não foi possível encerrar a sessão. Tente novamente.");
      switchLock.current = false;
      setIsSwitchingAccount(false);
      return;
    }
    window.location.assign("/login");
  }

  function handleChange(field: SetupFieldName) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const nextValue = event.target.value;

      setValues((currentValues) => ({ ...currentValues, [field]: nextValue }));
      setErrors((currentErrors) => ({ ...currentErrors, [field]: undefined }));
      setBannerMessage(null);
    };
  }

  function validateCurrentStep(): SetupErrors {
    const next: SetupErrors = {};
    if (step === "organization") {
      if (!nameSchema.safeParse(values.organizationName).success)
        next.organizationName =
          "Informe o nome da organização (até 120 caracteres).";
      if (
        asksForSupport &&
        !emailSchema.safeParse(values.supportAddress).success
      )
        next.supportAddress = "Informe um e-mail de suporte";
    }
    if (step === "account" && isCreate) {
      if (!nameSchema.safeParse(values.fullName).success)
        next.fullName = "Informe seu nome completo";
      if (!emailSchema.safeParse(values.email).success)
        next.email = "Informe um e-mail válido";
      if (values.password.length < 15)
        next.password = "A senha deve ter pelo menos 15 caracteres";
      else if (values.password.length > 128)
        next.password = "A senha deve ter no máximo 128 caracteres";
    }
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!hydrated || submitLock.current || switchLock.current || recovery)
      return;

    setBannerMessage(null);
    const validation = validateCurrentStep();
    if (Object.keys(validation).length) {
      setErrors(validation);
      setBannerMessage("Confira os campos destacados.");
      return;
    }
    if (stepIndex < steps.length - 1) {
      setErrors({});
      setStep(steps[stepIndex + 1]!);
      return;
    }
    setErrors({});
    setSenderErrors({});

    const builtSender = asksForSender
      ? buildSenderAddress(senderParts)
      : { address: null, error: null };

    if (builtSender.error) {
      setSenderErrors({
        [builtSender.error.field]: describeSetupError(
          builtSender.error.message,
        ),
      });
      setBannerMessage("Confira o endereço de envio de e-mails.");
      return;
    }

    if (requiresToken && !values.setupToken.trim()) {
      setErrors({ setupToken: "Informe o token de configuração." });
      setBannerMessage("Confira os campos destacados.");
      return;
    }
    submitLock.current = true;
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/setup", {
        body: JSON.stringify({
          organizationName: values.organizationName,
          setupToken: requiresToken ? values.setupToken : undefined,
          supportAddress: asksForSupport ? values.supportAddress : undefined,
          ...(isCreate
            ? {
                email: values.email,
                fullName: values.fullName,
                password: values.password,
                senderAddress: builtSender.address ?? undefined,
              }
            : {}),
        }),
        headers: { "content-type": "application/json" },
        method: "POST",
      });
      const payload = (await response
        .json()
        .catch(() => null)) as SetupResponse;

      const outcome = setupRecoveryKind(response.status, payload);
      if (outcome === "reconcile") {
        setValues((current) => ({ ...current, password: "", setupToken: "" }));
        setRecovery(true);
        setBannerMessage(
          "Não foi possível confirmar a configuração. Verifique o estado da instalação antes de repetir.",
        );
        setIsSubmitting(false);
        return;
      }
      if (outcome === "retryable") {
        const fieldErrors = Object.fromEntries(
          Object.entries(payload?.fieldErrors ?? {}).map(([field, message]) => [
            field,
            typeof message === "string" ? describeSetupError(message) : message,
          ]),
        );
        setErrors(fieldErrors);
        const errorStep = setupErrorStep(steps, fieldErrors);
        if (errorStep) setStep(errorStep);
        setBannerMessage(
          describeSetupError(payload?.error ?? GENERIC_ERROR_MESSAGE),
        );
        submitLock.current = false;
        setIsSubmitting(false);
        return;
      }

      // A full page load, so the app starts again with the new session and
      // the organization's name.
      setValues((current) => ({ ...current, password: "", setupToken: "" }));
      window.location.assign(setupSuccessPath(payload)!);
    } catch {
      setValues((current) => ({ ...current, password: "", setupToken: "" }));
      setRecovery(true);
      setBannerMessage(
        "Conexão interrompida. Verifique o estado da instalação antes de repetir.",
      );
      setIsSubmitting(false);
    }
  }

  const signupStart = isCreate
    ? describeSignupStart(values.email, hosted)
    : null;

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <h1 className="text-[clamp(1.875rem,4.5vw,2.375rem)] font-extrabold leading-[1.08] tracking-[-0.035em] text-(--fg)">
          {isCreate ? "Configurar instalação" : "Escolher administrador"}
        </h1>
        <p className="pt-1 text-sm leading-6 text-muted-foreground">
          {isCreate
            ? "Você é a primeira pessoa nesta instalação. A conta criada será a administradora e poderá alterar estas configurações e definir quem pode se cadastrar."
            : `Você entrou como ${view.signedInEmail ?? ""}. Esta conta será administradora e definirá quem pode se cadastrar e como os e-mails serão enviados.`}
        </p>
      </div>

      {bannerMessage ? (
        <p className="notice notice-danger" role="alert">
          {bannerMessage}
        </p>
      ) : null}

      <ol
        aria-label="Etapas da configuração"
        className="flex gap-2 text-xs font-medium"
      >
        {steps.map((item, index) => (
          <li
            key={item}
            aria-current={item === step ? "step" : undefined}
            className={`min-w-0 flex-1 space-y-2 ${index <= stepIndex ? "text-(--fg)" : "text-(--secondary)"}`}
          >
            <div
              aria-hidden="true"
              className={`h-1.5 rounded-full ${index <= stepIndex ? "bg-(--accent)" : "bg-(--surface)"}`}
            />
            <span>
              {index + 1}.{" "}
              {item === "organization"
                ? "Organização"
                : item === "account"
                  ? "Conta"
                  : "Conclusão"}
            </span>
          </li>
        ))}
      </ol>
      {recovery ? (
        <div className="notice notice-warning space-y-3">
          <p>
            Por segurança, os dados confidenciais foram limpos. Reabra a
            configuração para verificar se ela foi concluída.
          </p>
          <ShellButton href="/setup" variant="secondary">
            Verificar instalação
          </ShellButton>
          <ShellButton href="/login" variant="secondary">
            Ir para entrar
          </ShellButton>
        </div>
      ) : null}
      <form className="space-y-5" noValidate onSubmit={handleSubmit}>
        <h2
          ref={stepHeadingRef}
          tabIndex={-1}
          className="text-lg font-semibold text-(--fg) outline-none"
        >
          {step === "organization"
            ? "Sua organização"
            : step === "account"
              ? "Conta administradora"
              : "Revisar e concluir"}
        </h2>
        <div hidden={step !== "organization"} className="space-y-5">
          <FieldShell
            autoComplete="organization"
            disabled={
              !hydrated || isSubmitting || isSwitchingAccount || recovery
            }
            error={errors.organizationName}
            helper="Exibido no cabeçalho e em todos os e-mails enviados."
            label="Nome da organização"
            name="setup-organization-name"
            onChange={handleChange("organizationName")}
            placeholder="Empresa Exemplo"
            readOnly={false}
            value={values.organizationName}
          />

          {asksForSupport ? (
            <FieldShell
              autoComplete="off"
              disabled={
                !hydrated || isSubmitting || isSwitchingAccount || recovery
              }
              error={errors.supportAddress}
              helper="Endereço para dúvidas de signatários e usuários e respostas aos e-mails enviados. Pode ser alterado em Configurações."
              ignorePasswordManagers
              label="E-mail de suporte"
              name="setup-support-address"
              onChange={handleChange("supportAddress")}
              placeholder="help@acmecorp.com"
              readOnly={false}
              type="email"
              value={values.supportAddress}
            />
          ) : null}
        </div>
        {isCreate ? (
          <div hidden={step !== "account"} className="space-y-5">
            <FieldShell
              autoComplete="name"
              disabled={
                !hydrated || isSubmitting || isSwitchingAccount || recovery
              }
              error={errors.fullName}
              label="Seu nome"
              name="setup-full-name"
              onChange={handleChange("fullName")}
              placeholder="Jane Smith"
              readOnly={false}
              value={values.fullName}
            />
            <FieldShell
              // "username" tells password managers this is the login the
              // new password belongs to, so they save the two together.
              autoComplete="username"
              disabled={
                !hydrated || isSubmitting || isSwitchingAccount || recovery
              }
              error={errors.email}
              helper={signupStart ?? undefined}
              label="Seu e-mail"
              name="setup-email"
              onChange={handleChange("email")}
              placeholder="jane@acmecorp.com"
              readOnly={false}
              type="email"
              value={values.email}
            />
            <FieldShell
              autoComplete="new-password"
              disabled={
                !hydrated || isSubmitting || isSwitchingAccount || recovery
              }
              error={errors.password}
              helper="De 15 a 128 caracteres. Use um gerenciador de senhas para criar uma."
              label="Senha"
              // No maxLength: the browser would cut a longer password short
              // without a word, and the account would get a password other
              // than the one typed. Setup refuses one over 128 instead.
              minLength={15}
              revealPassword
              name="setup-password"
              passwordRules="minlength: 20; maxlength: 64; required: lower; required: upper; required: digit; allowed: [-_.!@#$%^&*];"
              onChange={handleChange("password")}
              placeholder="Informe uma senha"
              readOnly={false}
              type="password"
              value={values.password}
            />
          </div>
        ) : null}
        <div hidden={step !== "delivery"} className="space-y-5">
          <div className="rounded-2xl bg-(--surface) p-4 text-sm text-(--secondary) space-y-2">
            <p className="font-semibold text-(--fg)">Resumo da configuração</p>
            <p className="break-words">
              Organização: {values.organizationName}
            </p>
            {isCreate ? (
              <p className="break-words">Administrador: {values.email}</p>
            ) : null}
            <p className="break-words">
              Suporte:{" "}
              {asksForSupport
                ? values.supportAddress
                : (knownSupportAddress ?? "Configurado pela instalação")}
            </p>
            <p>
              As regras de cadastro serão definidas conforme a política
              existente. Você poderá ajustar as opções em Configurações.
            </p>
          </div>
          {asksForSender ? (
            <SenderFields
              disabled={
                !hydrated || isSubmitting || isSwitchingAccount || recovery
              }
              errors={senderErrors}
              onChange={handleSenderChange}
              parts={senderParts}
              serverError={errors.senderAddress}
              source={
                integrationSender &&
                sender.rootDomain === integrationSender.rootDomain
                  ? "integration"
                  : !rootDomainEdited && suggestedRootDomain !== null
                    ? "guess"
                    : null
              }
            />
          ) : null}

          {requiresToken ? (
            <FieldShell
              autoComplete="off"
              disabled={
                !hydrated || isSubmitting || isSwitchingAccount || recovery
              }
              error={errors.setupToken}
              helper="Valor da variável de ambiente SETUP_TOKEN desta implantação."
              // Not a password of the account being made, so a password
              // manager should neither fill nor save it.
              ignorePasswordManagers
              label="Token de configuração"
              name="setup-token"
              onChange={handleChange("setupToken")}
              readOnly={false}
              type="password"
              value={values.setupToken}
            />
          ) : null}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          {stepIndex > 0 ? (
            <ShellButton
              disabled={
                !hydrated || isSubmitting || isSwitchingAccount || recovery
              }
              type="button"
              variant="secondary"
              onClick={() => {
                setBannerMessage(null);
                setStep(steps[stepIndex - 1]!);
              }}
            >
              Voltar
            </ShellButton>
          ) : null}
          <ShellButton
            className="w-full"
            disabled={
              !hydrated || isSubmitting || isSwitchingAccount || recovery
            }
            loading={isSubmitting}
            type="submit"
            variant="primary"
          >
            {isSubmitting
              ? "Configurando..."
              : stepIndex < steps.length - 1
                ? "Continuar"
                : isCreate
                  ? "Concluir configuração"
                  : "Tornar-se administrador"}
          </ShellButton>
        </div>
      </form>

      {!isCreate ? (
        <p className="border-t border-(--border) pt-5 text-sm text-(--secondary)">
          Não é a conta correta?{" "}
          <button
            className="cursor-pointer font-bold text-(--accent-ink) underline-offset-4 hover:underline disabled:cursor-default disabled:opacity-60"
            disabled={
              !hydrated || isSwitchingAccount || isSubmitting || recovery
            }
            onClick={handleSwitchAccount}
            type="button"
          >
            Entrar com outra conta
          </button>
        </p>
      ) : null}
    </div>
  );
}

const senderLabelClass = "text-[0.8125rem] font-semibold text-(--secondary)";
const senderHelperClass = "text-xs leading-5 text-(--tertiary)";
const senderErrorClass = "text-xs font-semibold text-(--danger)";

// The address this site sends from, asked for as its parts: the
// organization's domain (filled in when setup can tell it), a subdomain in
// front of it ("sign" unless changed) and the name before the @. Together
// they read as notifications@sign.acmecorp.com.
function SenderFields({
  disabled,
  errors,
  onChange,
  parts,
  serverError,
  source,
}: {
  disabled: boolean;
  errors: SenderErrors;
  onChange: (
    field: keyof SenderAddressParts,
  ) => (event: ChangeEvent<HTMLInputElement>) => void;
  parts: SenderAddressParts;
  serverError?: string;
  /** Where the domain shown came from, if setup filled it in. */
  source: "guess" | "integration" | null;
}) {
  const built = buildSenderAddress(parts);
  const rootDomain = parts.rootDomain.trim().toLowerCase();
  // The same tidying the saved address gets, so the preview matches it.
  const subdomain = normalizeSubdomain(parts.subdomain) ?? "";
  const sendingDomain = rootDomain
    ? joinSendingDomain(rootDomain, subdomain)
    : null;
  const rootError = errors.rootDomain ?? serverError;
  const passwordManagerIgnore = {
    "data-1p-ignore": "true",
    "data-lpignore": "true",
  };

  return (
    <fieldset className="space-y-4 rounded-2xl border border-(--border) p-4 sm:p-5">
      <legend className="px-1 text-sm font-bold text-(--fg)">
        Remetente dos e-mails
      </legend>
      <p className={senderHelperClass}>
        Opcional. O envio usa Resend e um domínio da sua organização. Deixe o
        domínio vazio para configurá-lo depois.
      </p>

      <div className="space-y-2 text-sm">
        <label className={senderLabelClass} htmlFor="setup-sender-domain">
          Seu domínio
        </label>
        <Input
          aria-describedby="setup-sender-domain-description"
          aria-invalid={rootError ? true : undefined}
          autoComplete="off"
          className={rootError ? "border-(--danger)" : undefined}
          disabled={disabled}
          id="setup-sender-domain"
          inputMode="url"
          name="setup-sender-domain"
          onChange={onChange("rootDomain")}
          placeholder="acmecorp.com"
          spellCheck={false}
          value={parts.rootDomain}
          {...passwordManagerIgnore}
        />
        <p
          className={rootError ? senderErrorClass : senderHelperClass}
          id="setup-sender-domain-description"
        >
          {rootError ??
            (source === "integration"
              ? "Domínio configurado na integração Resend da Vercel."
              : source === "guess"
                ? "Preenchido a partir do endereço da instalação e dos e-mails acima. Altere se sua organização usar outro domínio."
                : "Domínio de e-mail da organização, como empresa.com.br.")}
        </p>
      </div>

      <div className="space-y-2 text-sm">
        <label className={senderLabelClass} htmlFor="setup-sender-subdomain">
          Subdomínio
        </label>
        <div className="flex items-center gap-2">
          <Input
            aria-describedby="setup-sender-subdomain-description"
            aria-invalid={errors.subdomain ? true : undefined}
            autoComplete="off"
            className={cn(
              "w-40 flex-none",
              errors.subdomain ? "border-(--danger)" : "",
            )}
            disabled={disabled}
            id="setup-sender-subdomain"
            name="setup-sender-subdomain"
            onChange={onChange("subdomain")}
            placeholder="nenhum"
            spellCheck={false}
            value={parts.subdomain}
            {...passwordManagerIgnore}
          />
          <span className="min-w-0 truncate text-sm text-(--secondary)">
            .{rootDomain || "acmecorp.com"}
          </span>
        </div>
        <p
          className={errors.subdomain ? senderErrorClass : senderHelperClass}
          id="setup-sender-subdomain-description"
        >
          {errors.subdomain ??
            (subdomain
              ? `Recomendado. O envio usa ${sendingDomain ?? `${subdomain}.acmecorp.com`}, separando registros DNS e reputação do e-mail cotidiano. Apague para usar ${rootDomain || "o domínio"}.`
              : `O envio usa ${rootDomain || "o domínio"}. Um subdomínio como ${DEFAULT_SENDING_SUBDOMAIN} separa os e-mails dos envios cotidianos.`)}
        </p>
      </div>

      <div className="space-y-2 text-sm">
        <label className={senderLabelClass} htmlFor="setup-sender-local-part">
          Endereço
        </label>
        <div className="flex items-center gap-2">
          <Input
            aria-describedby="setup-sender-local-part-description"
            aria-invalid={errors.localPart ? true : undefined}
            autoComplete="off"
            className={cn(
              "w-40 flex-none",
              errors.localPart ? "border-(--danger)" : "",
            )}
            disabled={disabled}
            id="setup-sender-local-part"
            name="setup-sender-local-part"
            onChange={onChange("localPart")}
            spellCheck={false}
            value={parts.localPart}
            {...passwordManagerIgnore}
          />
          <span className="min-w-0 truncate text-sm text-(--secondary)">
            @{sendingDomain ?? "acmecorp.com"}
          </span>
        </div>
        <p
          className={errors.localPart ? senderErrorClass : senderHelperClass}
          id="setup-sender-local-part-description"
        >
          {errors.localPart ??
            "Não é preciso monitorar esta caixa: as respostas vão para o e-mail de suporte."}
        </p>
      </div>

      {built.address ? (
        <p className="rounded-xl bg-(--surface) px-4 py-3 text-xs leading-5 text-(--secondary)">
          Os e-mails serão enviados por{" "}
          <strong className="font-semibold text-(--fg)">{built.address}</strong>
          . Se o Resend estiver conectado, a configuração adicionará{" "}
          {built.sendingDomain}. A próxima tela listará os registros DNS que
          devem ser adicionados.
        </p>
      ) : null}
    </fieldset>
  );
}
