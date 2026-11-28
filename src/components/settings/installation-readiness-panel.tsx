"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  InstallationReadiness,
  ReadinessCheck,
  ReadinessStatus,
} from "@/lib/installation-readiness";

const labels: Record<ReadinessStatus, string> = {
  configured: "Configurado",
  review: "Revisar",
  blocked: "Bloqueado",
  unverified: "Não verificado",
};
const descriptions: Record<
  ReadinessCheck["id"],
  { title: string; detail: string; href?: string }
> = {
  database: {
    title: "Banco de dados",
    detail: "Conexão e configuração do PostgreSQL.",
  },
  migrations: {
    title: "Migrações",
    detail: "Versões esperadas para esta instalação, sem executar alterações.",
  },
  setup: {
    title: "Configuração inicial",
    detail: "Conta administradora e instalação inicializadas.",
  },
  https: {
    title: "HTTPS e origem de autenticação",
    detail:
      "APP_URL e BETTER_AUTH_URL devem identificar a mesma origem pública HTTPS.",
  },
  "auth-secret": {
    title: "Segredo de autenticação",
    detail:
      "Configure BETTER_AUTH_SECRET explícito e estável (mínimo de 32 caracteres).",
  },
  "setup-token": {
    title: "Proteção de configuração",
    detail: "Configure SETUP_TOKEN forte; não compartilhe o valor.",
  },
  storage: {
    title: "Armazenamento",
    detail:
      "Confirme volume persistente ou configuração do armazenamento de objetos.",
  },
  email: {
    title: "E-mail principal",
    detail:
      "Configuração de envio real, não captura local. Teste a entrega separadamente.",
    href: "#email-setup",
  },
  support: {
    title: "Contato de suporte",
    detail: "Endereço para solicitações de titulares e usuários.",
    href: "#organization",
  },
  retention: {
    title: "Retenção",
    detail:
      "Defina ou documente a política aprovada; um prazo configurado não prova conformidade.",
    href: "#signer-data",
  },
  backup: {
    title: "Backup",
    detail:
      "Destino separado para Blob. Para armazenamento local, documente e teste o backup externo.",
  },
  scheduler: {
    title: "Proteção de tarefas agendadas",
    detail:
      "Configure CRON_SECRET ou RETENTION_JOB_SECRET forte, sem expor o valor.",
  },
  legal: {
    title: "Política legal brasileira",
    detail: "Texto, finalidade e revisão jurídica aprovados para a versão.",
    href: "#br-legal",
  },
  psc: {
    title: "ICP-Brasil — PSC remoto",
    detail:
      "Aguardando contrato, política de confiança, identidade e validação real.",
  },
  a1: {
    title: "ICP-Brasil — certificado A1 local",
    detail:
      "Aguardando política, certificado autorizado e validação independente.",
  },
  whatsapp: {
    title: "WhatsApp — entrega e leitura",
    detail: "Aguardando aprovação de privacidade, modelos e callbacks reais.",
  },
};

export function InstallationReadinessPanel({
  report,
}: {
  report: InstallationReadiness;
}) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const migration = report.migrationCounts;
  return (
    <section
      id="installation-readiness"
      className="panel scroll-mt-28 space-y-5 p-5 sm:p-8"
      aria-labelledby="installation-readiness-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="section-eyebrow">Administrador</p>
          <h2
            id="installation-readiness-title"
            className="text-xl font-extrabold tracking-tight text-(--fg)"
          >
            Prontidão da instalação
          </h2>
          <p className="max-w-xl text-sm leading-6 text-(--secondary)">
            Diagnóstico de configuração, somente leitura. Nenhum segredo é
            exibido e nenhum serviço externo é chamado pelo diagnóstico.
          </p>
        </div>
        <Button
          variant="outline"
          type="button"
          disabled={refreshing}
          onClick={() => startTransition(() => router.refresh())}
        >
          <RefreshCw
            aria-hidden="true"
            className={
              refreshing ? "size-4 motion-safe:animate-spin" : "size-4"
            }
          />
          Atualizar diagnóstico
        </Button>
      </div>
      <p className="text-sm font-medium" role="status">
        {report.configurationReadiness === "configured"
          ? "Configuração técnica básica preenchida. Testes de implantação e aprovações ainda são necessários."
          : "Configuração técnica básica requer revisão."}
      </p>
      <div
        className="notice notice-warning flex items-start gap-2"
        role="status"
      >
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <div>
          <p className="font-semibold">
            Lançamento brasileiro completo bloqueado
          </p>
          <p className="text-sm">
            Configuração não equivale a certificação. Os métodos ICP-Brasil e a
            entrega WhatsApp ainda não estão habilitados para produção.
          </p>
        </div>
      </div>
      <div className="divide-y divide-(--border) rounded-xl border border-(--border)">
        {report.checks.map((check) => {
          const item = descriptions[check.id],
            Icon =
              check.status === "configured"
                ? CheckCircle2
                : check.status === "blocked"
                  ? AlertCircle
                  : Clock;
          return (
            <div
              key={check.id}
              className="flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium text-(--fg)">
                  {item.href ? (
                    <a
                      className="underline underline-offset-4"
                      href={item.href}
                    >
                      {item.title}
                    </a>
                  ) : (
                    item.title
                  )}
                </p>
                <p className="text-xs leading-5 text-(--secondary)">
                  {item.detail}
                </p>
                {check.id === "migrations" && migration ? (
                  <p className="text-xs tabular-nums text-(--secondary)">
                    {migration.applied}/{migration.expected} aplicadas ·{" "}
                    {migration.missing} pendentes · {migration.unexpected}{" "}
                    inesperadas
                  </p>
                ) : null}
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-(--border) px-2.5 py-1 text-xs font-medium text-(--fg)">
                <Icon className="size-4" aria-hidden="true" />
                {labels[check.status]}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
