import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import {
  CheckIcon,
  ClipboardCheck,
  Globe,
  Link2,
  ShieldCheck,
  XIcon,
} from "lucide-react";

import { Brand, BrandMark } from "@/components/layout/brand";
import { PublicSessionMenu } from "@/components/layout/public-session-menu";
import { PublicLegalFooter } from "@/components/layout/public-legal-links";
import { LandingDashboardPreview } from "@/components/landing/dashboard-preview";
import {
  LandingSessionLoginAction,
  LandingSessionPrimaryAction,
} from "@/components/landing/landing-session-actions";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type WorkflowStep = {
  body: string;
  title: string;
};

type FaqItem = {
  answer: string;
  question: string;
};

const workflowSteps: readonly WorkflowStep[] = [
  {
    title: "Enviar PDF",
    body: "Use o contrato que você já preparou, sem recriar modelos.",
  },
  {
    title: "Adicionar signatários",
    body: "Defina a ordem de assinatura. Cada etapa recebe o convite após a conclusão da anterior.",
  },
  {
    title: "Inserir campos",
    body: "Insira campos de assinatura, rubrica, data, texto e caixa de seleção.",
  },
  {
    title: "Enviar e acompanhar",
    body: "Envie o link, lembre os participantes e baixe o PDF final.",
  },
] as const;

type ComparisonRow = {
  feature: string;
  signudoc: string | boolean;
  perSeat: string | boolean;
};

const comparisonRows: readonly ComparisonRow[] = [
  {
    feature: "Preço",
    signudoc: "Software gratuito",
    perSeat: "Por usuário, por mês",
  },
  {
    feature: "Envelopes por mês",
    signudoc: "Sem limite de plano",
    perSeat: "Limitado pelo plano",
  },
  {
    feature: "Signatários por documento",
    signudoc: "Até 25",
    perSeat: "Depende do plano",
  },
  { feature: "Lembretes", signudoc: true, perSeat: "Apenas planos superiores" },
] as const;

const faqItems: readonly FaqItem[] = [
  {
    question: "Signatários precisam de conta?",
    answer:
      "Para enviar documentos, entre na sua conta. Na modalidade padrão, signatários podem assinar pelo link sem criar uma conta. O modo Part 11 exige conta verificada.",
  },
  {
    question: "Quais campos posso inserir?",
    answer:
      "Assinatura, rubrica, data, texto e caixa de seleção, entre outros tipos.",
  },
  {
    question: "Posso lembrar um signatário?",
    answer: "Sim. Envie um lembrete sem precisar reenviar todo o documento.",
  },
  {
    question: "O que recebo ao final das assinaturas?",
    answer:
      "Você recebe o PDF assinado e um certificado de auditoria com evidências para conferência de integridade.",
  },
] as const;

type SecurityPillar = {
  body: string;
  icon: LucideIcon;
  title: string;
};

const securityPillars: readonly SecurityPillar[] = [
  {
    title: "Proteção de dados",
    body: "Os documentos usam armazenamento privado. Configure criptografia no armazenamento e HTTPS na implantação.",
    icon: ShieldCheck,
  },
  {
    title: "Trilha de auditoria",
    body: "Visualizações, assinaturas e recusas são registradas com horários e dados de auditoria disponíveis. Baixe o certificado em PDF.",
    icon: ClipboardCheck,
  },
  {
    title: "Links de assinatura protegidos",
    body: "Cada signatário recebe um token criptográfico exclusivo, com validade limitada.",
    icon: Link2,
  },
  {
    title: "Código aberto",
    body: "Consulte o código, examine o modelo de segurança ou instale o software em sua própria infraestrutura.",
    icon: Globe,
  },
];

const sectionHeadingClassName =
  "text-[clamp(1.875rem,4vw,2.75rem)] font-extrabold leading-[1.08] tracking-[-0.035em] text-(--fg)";
const sectionLeadClassName =
  "mx-auto mt-4 max-w-xl text-[1.0625rem] leading-relaxed text-(--secondary)";

export function LandingShell() {
  return (
    <div className="flex min-h-screen flex-col text-(--fg)">
      <header className="sticky top-0 z-30 bg-[rgba(243,244,248,0.86)] backdrop-blur-md">
        <div className="page-width flex items-center justify-between gap-3 py-3 sm:py-4">
          <Brand href="/" />

          <PublicSessionMenu>
            <nav
              aria-label="Navegação pública"
              className="flex items-center gap-1 sm:gap-2"
            >
              <Link
                className={cn(
                  buttonVariants({ size: "sm", variant: "ghost" }),
                  "px-3 sm:px-4",
                )}
                href="/login"
                prefetch
              >
                Entrar
              </Link>
              <Link
                className={buttonVariants({ size: "sm" })}
                href="/signup"
                prefetch
              >
                Começar
              </Link>
            </nav>
          </PublicSessionMenu>
        </div>
      </header>

      <main className="flex-1">
        <section className="page-width pb-14 pt-12 sm:pt-16 lg:pb-20 lg:pt-20">
          <div
            className="mx-auto max-w-[52rem] text-center"
            data-animate="enter"
          >
            <SectionMarker>Software de assinatura eletrônica</SectionMarker>

            <h1 className="mx-auto max-w-[18ch] text-[clamp(2.375rem,6vw,4.25rem)] font-extrabold leading-[1.04] tracking-[-0.045em] text-(--fg)">
              Assine PDFs online.{" "}
              <span className="text-(--accent)">Com praticidade.</span>
            </h1>

            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-(--secondary) sm:text-[1.1875rem]">
              Envie um PDF, insira os campos de assinatura e compartilhe o
              documento.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <LandingSessionPrimaryAction />
              <Link
                className={buttonVariants({ size: "lg", variant: "outline" })}
                href="#workflow"
              >
                Como funciona
              </Link>
            </div>
          </div>

          <div
            className="mt-12 sm:mt-16"
            data-animate="enter"
            data-animate-delay="1"
          >
            <LandingDashboardPreview />
          </div>
        </section>

        <section className="scroll-mt-20 py-14 lg:py-20" id="workflow">
          <div className="page-width">
            <div className="mx-auto max-w-[40rem] text-center">
              <SectionMarker>Como funciona</SectionMarker>
              <h2 className={sectionHeadingClassName}>
                Quatro etapas. Um documento assinado.
              </h2>
              <p className={sectionLeadClassName}>
                Envie um PDF, defina a ordem de assinatura, insira campos e
                envie. Na modalidade padrão, signatários não precisam de conta.
              </p>
            </div>

            <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {workflowSteps.map((step, index) => (
                <li className="panel p-6" key={step.title}>
                  <span
                    aria-hidden="true"
                    className="inline-flex size-10 items-center justify-center rounded-xl bg-(--accent-soft) text-[0.9375rem] font-extrabold text-(--accent-ink)"
                  >
                    {index + 1}
                  </span>
                  <h3 className="mt-4 text-lg font-extrabold leading-tight tracking-[-0.02em] text-(--fg)">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-[0.9375rem] leading-relaxed text-(--secondary)">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="py-14 lg:py-20">
          <div className="page-width">
            <div className="mx-auto max-w-[40rem] text-center">
              <SectionMarker>Segurança</SectionMarker>
              <h2 className={sectionHeadingClassName}>
                Proteção dos seus documentos.
              </h2>
              <p className={sectionLeadClassName}>
                Acompanhe registros de auditoria e utilize links protegidos por
                tokens. O código aberto permite examinar os controles da
                plataforma.
              </p>
            </div>

            <div className="mx-auto mt-10 grid max-w-[60rem] gap-4 sm:grid-cols-2">
              {securityPillars.map((pillar) => (
                <SecurityPillarCard
                  body={pillar.body}
                  icon={pillar.icon}
                  key={pillar.title}
                  title={pillar.title}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="py-14 lg:py-20">
          <div className="page-width">
            <div className="mx-auto max-w-[40rem] text-center">
              <SectionMarker>Recursos</SectionMarker>
              <h2 className={sectionHeadingClassName}>
                Software de código aberto.
              </h2>
              <p className={sectionLeadClassName}>
                Confira os recursos do software e compare com planos por
                usuário. Custos de hospedagem e serviços externos podem se
                aplicar.
              </p>
            </div>

            <div className="mx-auto mt-10 max-w-[60rem]">
              <ComparisonTable />
            </div>

            <div className="mt-8 flex flex-col items-center gap-3 text-center">
              <LandingSessionPrimaryAction />
              <p className="text-sm text-(--tertiary)">
                Na modalidade padrão, signatários não precisam criar conta.
              </p>
            </div>
          </div>
        </section>

        <section className="py-14 lg:py-20">
          <div className="page-width">
            <div className="mx-auto max-w-[48rem]">
              <div className="text-center">
                <SectionMarker>Perguntas frequentes</SectionMarker>
                <h2 className={sectionHeadingClassName}>Respostas rápidas.</h2>
              </div>
              <div className="mt-8 space-y-3">
                {faqItems.map((item) => (
                  <article
                    className="panel px-6 py-5 sm:px-7"
                    key={item.question}
                  >
                    <h3 className="text-lg font-extrabold leading-snug tracking-[-0.02em] text-(--fg)">
                      {item.question}
                    </h3>
                    <p className="mt-2 text-[0.9375rem] leading-relaxed text-(--secondary)">
                      {item.answer}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="page-width pb-10 pt-6 lg:pb-14">
          <div className="rounded-[2rem] bg-(--accent) px-6 py-14 text-center sm:px-10 lg:py-20">
            <div className="mx-auto max-w-[44rem]">
              <p className="text-sm font-semibold text-white/80">Começar</p>
              <h2 className="mt-3 text-[clamp(2rem,4.5vw,3.25rem)] font-extrabold leading-[1.06] tracking-[-0.04em] text-white">
                Envie seu próximo documento.
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-[1.0625rem] leading-relaxed text-white/85">
                Envie, acompanhe e consulte os documentos em um só lugar.
              </p>

              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <LandingSessionPrimaryAction tone="inverse" />
                <LandingSessionLoginAction tone="inverse" />
              </div>

              <p className="mt-7 text-sm text-white/75">
                Código aberto • até 25 signatários por documento
              </p>
            </div>
          </div>
        </section>
      </main>

      <PublicLegalFooter />
    </div>
  );
}

function SectionMarker({ children }: { children: string }) {
  return (
    <p className="mb-5 flex justify-center">
      <span className="pill pill-accent px-3.5 py-1 text-[0.8125rem]">
        {children}
      </span>
    </p>
  );
}

function SecurityPillarCard({ body, icon: Icon, title }: SecurityPillar) {
  return (
    <div className="panel flex gap-4 p-6">
      <span
        aria-hidden="true"
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-(--accent-soft) text-(--accent)"
      >
        <Icon className="size-5" strokeWidth={2} />
      </span>
      <div>
        <h3 className="text-[1.0625rem] font-extrabold leading-tight tracking-[-0.02em] text-(--fg)">
          {title}
        </h3>
        <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-(--secondary)">
          {body}
        </p>
      </div>
    </div>
  );
}

function ComparisonTable() {
  return (
    <div className="panel overflow-hidden">
      {/* Desktop table */}
      <div className="hidden p-3 sm:block">
        <table className="w-full border-separate border-spacing-0 text-left">
          <thead>
            <tr>
              <th className="w-[36%] px-5 py-4 text-[0.8125rem] font-semibold text-(--tertiary)">
                Recurso
              </th>
              <th className="w-[32%] rounded-t-2xl bg-(--accent-softer) px-5 py-4 text-center">
                <span className="inline-flex items-center gap-2 text-[1.0625rem] font-extrabold tracking-[-0.02em] text-(--fg)">
                  <BrandMark className="size-6 rounded-[0.5rem]" />
                  BRSignuDoc
                </span>
              </th>
              <th className="w-[32%] px-5 py-4 text-center">
                <span className="text-[1.0625rem] font-bold tracking-[-0.02em] text-(--tertiary)">
                  Planos por usuário
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {comparisonRows.map((row, index) => (
              <tr key={row.feature}>
                <td className="border-t border-(--border) px-5 py-4 text-[0.9375rem] font-semibold text-(--fg)">
                  {row.feature}
                </td>
                <td
                  className={cn(
                    "border-t border-[rgb(var(--accent-rgb)/0.12)] bg-(--accent-softer) px-5 py-4 text-center",
                    index === comparisonRows.length - 1 && "rounded-b-2xl",
                  )}
                >
                  <ComparisonValue advantage value={row.signudoc} />
                </td>
                <td className="border-t border-(--border) px-5 py-4 text-center text-(--secondary)">
                  <ComparisonValue value={row.perSeat} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked layout */}
      <div className="space-y-3 p-4 sm:hidden">
        {comparisonRows.map((row) => (
          <div className="well overflow-hidden" key={row.feature}>
            <p className="px-4 pb-2 pt-3.5 text-[0.8125rem] font-semibold text-(--tertiary)">
              {row.feature}
            </p>
            <ComparisonMobileRow
              advantage
              label="BRSignuDoc"
              value={row.signudoc}
            />
            <ComparisonMobileRow
              label="Planos por usuário"
              value={row.perSeat}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function ComparisonMobileRow({
  advantage = false,
  label,
  value,
}: {
  advantage?: boolean;
  label: string;
  value: string | boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 px-4 py-3",
        advantage ? "bg-(--accent-softer)" : "text-(--secondary)",
      )}
    >
      <span
        className={cn(
          "text-sm",
          advantage ? "font-extrabold text-(--fg)" : "font-semibold",
        )}
      >
        {label}
      </span>
      <span className="max-w-[58%] text-right">
        <ComparisonValue advantage={advantage} value={value} />
      </span>
    </div>
  );
}

function ComparisonValue({
  advantage = false,
  value,
}: {
  advantage?: boolean;
  value: string | boolean;
}) {
  if (typeof value === "boolean") {
    return value ? (
      <span className="inline-flex size-7 items-center justify-center rounded-full bg-(--success-soft) text-(--success)">
        <CheckIcon aria-hidden="true" className="size-4" strokeWidth={3} />
        <span className="sr-only">Incluído</span>
      </span>
    ) : (
      <span className="inline-flex size-7 items-center justify-center rounded-full bg-(--danger-soft) text-(--danger)">
        <XIcon aria-hidden="true" className="size-4" strokeWidth={3} />
        <span className="sr-only">Não incluído</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "text-[0.9375rem] leading-relaxed",
        advantage && "font-extrabold text-(--accent-ink)",
      )}
    >
      {value}
    </span>
  );
}
