import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { PublicDocumentShell } from "@/components/layout/public-document-shell";
import { ServiceConfigurationError } from "@/lib/services/service-config";
import {
  getSettings,
  resolveSettings,
  type ResolvedSettings,
} from "@/lib/settings";
import { STALE_DRAFT_RETENTION_DAYS } from "@/lib/retention";
import { describeSignerPrivacyDeployment } from "@/lib/signer-privacy-deployment";
import { buildPublicSupportLink } from "@/lib/legal";
import { readActiveBrLegalPolicy } from "@/lib/br-legal-profile";
import { isHostedMode } from "@/lib/utils/env";

export const metadata: Metadata = {
  description: "Informações sobre dados usados no fluxo de assinatura.",
  title: "Privacidade dos signatários",
};

async function loadSignerPrivacySettings(): Promise<ResolvedSettings> {
  try {
    return await getSettings();
  } catch (error) {
    if (error instanceof ServiceConfigurationError) {
      return resolveSettings(null);
    }

    throw error;
  }
}

// A factual fallback, not an approved Brazilian privacy policy. Preserve
// the installation's configured policy and hosted-mode routing.
export default async function SignerPrivacyPage() {
  await connection();

  if (isHostedMode()) redirect("/privacy");
  const settings = await loadSignerPrivacySettings();
  if (settings.hosted) redirect("/privacy");
  const active = await readActiveBrLegalPolicy();
  if (active) redirect("/privacy");
  if (settings.privacyUrl) redirect(settings.privacyUrl);

  const organization =
    settings.organizationName?.trim() ||
    "A organização responsável pela instalação";
  const contact = buildPublicSupportLink(settings.supportAddress);

  return (
    <PublicDocumentShell
      title="Privacidade dos signatários"
      description="Informações técnicas sobre o fluxo de assinatura. Esta página não substitui a política de privacidade da organização responsável."
    >
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold text-(--fg)">
          Contato e política aplicável
        </h2>
        <p>
          {organization} administra esta instalação. Solicite a identificação do
          controlador, a política aplicável, as finalidades e bases legais ao
          responsável pelo tratamento.
        </p>
        <p>
          {contact ? (
            <>
              Contato de suporte:{" "}
              <a className="underline" href={contact.href}>
                {contact.address}
              </a>
              .
            </>
          ) : (
            "Se não houver contato de suporte configurado, procure o remetente do documento."
          )}
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold text-(--fg)">
          Dados usados no fluxo
        </h2>
        <ul className="list-disc space-y-2 pl-6">
          <li>Nome, e-mail e dados fornecidos pelo remetente.</li>
          <li>
            Campos preenchidos, assinatura ou iniciais e eventual motivo de
            recusa.
          </li>
          <li>
            Eventos de assinatura, horários, IP, informações do navegador e
            verificações realizadas.
          </li>
          <li>Registros das comunicações sobre o documento.</li>
        </ul>
        <p>
          Esses dados permitem apresentar o documento, executar o fluxo de
          assinatura, disponibilizar cópias e registrar evidências. Concordar
          com registros eletrônicos não significa autorizar todo tratamento de
          dados nem comunicações por WhatsApp.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold text-(--fg)">
          Serviços e armazenamento
        </h2>
        <p>{describeSignerPrivacyDeployment()}</p>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold text-(--fg)">Retenção</h2>
        <p>
          {settings.retentionDays
            ? `A configuração de retenção de envelopes finalizados é de ${settings.retentionDays} dias. Há registros e exceções sujeitos a regras próprias.`
            : "Não há prazo automático de retenção de envelopes finalizados configurado."}{" "}
          Rascunhos inativos estão sujeitos à rotina de limpeza após{" "}
          {STALE_DRAFT_RETENTION_DAYS} dias. A configuração técnica não
          determina, por si só, a obrigação legal de guarda.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold text-(--fg)">
          Solicitações sobre seus dados
        </h2>
        <p>
          Entre em contato com a organização para solicitar acesso, correção,
          informações sobre o tratamento ou exclusão, conforme a legislação
          aplicável. A eliminação depende da análise de obrigações de guarda,
          direitos de terceiros e integridade dos documentos assinados. Não
          envie senhas ou chaves privadas.
        </p>
      </section>
    </PublicDocumentShell>
  );
}
