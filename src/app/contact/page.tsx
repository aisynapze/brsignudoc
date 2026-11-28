import type { Metadata } from "next";

import { ContactForm } from "@/components/contact/contact-form";
import { PublicDocumentShell } from "@/components/layout/public-document-shell";
import { connection } from "next/server";
import { isHostedMode } from "@/lib/utils/env";
import { readActiveBrLegalPolicy } from "@/lib/br-legal-profile";
import { buildPublicSupportLink } from "@/lib/legal";
import { findPublicSupportAddress } from "@/lib/public-contact";

export const metadata: Metadata = {
  description:
    "Entre em contato para suporte, dúvidas de privacidade, solicitações de acessibilidade ou assuntos jurídicos.",
  title: "Contato | BRSignuDoc",
};

export default async function ContactPage() {
  await connection();
  const active = await readActiveBrLegalPolicy();
  const support = buildPublicSupportLink(await findPublicSupportAddress());
  const privacy = buildPublicSupportLink(active?.profile.privacyEmail);
  const incident = buildPublicSupportLink(active?.profile.incidentContact);

  if (!isHostedMode()) {
    return (
      <PublicDocumentShell
        title="Contato"
        description="Canais de atendimento desta instalação."
      >
        {support ? (
          <p>
            Suporte:{" "}
            <a className="underline" href={support.href}>
              {support.address}
            </a>
            .
          </p>
        ) : (
          <p>Procure o remetente para obter o canal de suporte.</p>
        )}
        {privacy ? (
          <p>
            Solicitações de privacidade:{" "}
            <a className="underline" href={privacy.href}>
              {privacy.address}
            </a>
            .
          </p>
        ) : (
          <p>
            Para exercer direitos relacionados aos seus dados, solicite o canal
            apropriado ao responsável pelo tratamento.
          </p>
        )}
        {incident ? (
          <p>
            Incidentes de segurança:{" "}
            <a className="underline" href={incident.href}>
              {incident.address}
            </a>
            .
          </p>
        ) : null}
        <p>Não envie senhas, chaves privadas ou documentos desnecessários.</p>
      </PublicDocumentShell>
    );
  }

  return (
    <PublicDocumentShell
      description="Use o formulário abaixo para suporte, solicitações de privacidade e acessibilidade, comunicações jurídicas ou dúvidas sobre documentos enviados pela plataforma."
      lastUpdated="March 23, 2026"
      title="Contato"
    >
      <div className="mx-auto w-full max-w-[52rem]">
        {privacy ? (
          <p className="mb-4">
            Solicitações de privacidade:{" "}
            <a className="underline" href={privacy.href}>
              {privacy.address}
            </a>
            .
          </p>
        ) : null}
        {incident ? (
          <p className="mb-4">
            Incidentes de segurança:{" "}
            <a className="underline" href={incident.href}>
              {incident.address}
            </a>
            .
          </p>
        ) : null}
        <ContactForm />
      </div>
    </PublicDocumentShell>
  );
}
