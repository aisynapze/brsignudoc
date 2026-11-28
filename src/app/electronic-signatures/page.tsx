import type { Metadata } from "next";
import { connection } from "next/server";

import { PublicDocumentShell } from "@/components/layout/public-document-shell";
import { buildBranding } from "@/lib/branding";
import {
  PT_BR_EU_LIMITS,
  BR_DRAFT_PERMITTED_USE,
  PT_BR_PERMITTED_USE_VERSION,
  PT_BR_US_EXCLUDED_DOCUMENTS,
  PT_BR_WHAT_IT_IS,
  PT_BR_WHAT_IT_IS_NOT,
} from "@/lib/permitted-uses";
import { getBranding, resolveSettings } from "@/lib/settings";
import { readActiveBrLegalPolicy } from "@/lib/br-legal-profile";

export const metadata: Metadata = {
  description:
    "Quais documentos podem ser assinados e quais modalidades de assinatura estão disponíveis.",
  title: "Assinaturas eletrônicas: usos permitidos",
};

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-2 pl-6">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

async function loadProductName(): Promise<string> {
  try {
    return (await getBranding()).productName;
  } catch {
    return buildBranding(resolveSettings(null)).productName;
  }
}

// On every install, hosted or not: senders confirm this list before each
// send, and signers can read it.
export default async function ElectronicSignaturesPage() {
  await connection();

  const productName = await loadProductName();
  const active = await readActiveBrLegalPolicy();
  if (active)
    return (
      <PublicDocumentShell
        title="Usos permitidos"
        description="Política da instalação aprovada para esta versão."
        lastUpdated={active.permittedUseVersion}
      >
        <div className="whitespace-pre-wrap">{active.profile.permittedUse}</div>
      </PublicDocumentShell>
    );

  return (
    <PublicDocumentShell
      description={`${productName} utiliza a plataforma para coletar assinaturas eletrônicas. Consulte os usos e limites desta modalidade.`}
      lastUpdated={PT_BR_PERMITTED_USE_VERSION}
      title="Finalidade das assinaturas eletrônicas"
    >
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">
          {BR_DRAFT_PERMITTED_USE.heading}
        </h2>
        <p>
          Esta proposta não altera os usos atualmente permitidos nem ativa uma
          nova política de assinatura.
        </p>
        <List items={BR_DRAFT_PERMITTED_USE.items} />
      </section>
      <p className="notice">
        Os limites legados abaixo continuam aplicáveis até a revisão jurídica da
        política brasileira.
      </p>
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          {PT_BR_WHAT_IT_IS.heading}
        </h2>
        <List items={PT_BR_WHAT_IT_IS.items} />
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          {PT_BR_WHAT_IT_IS_NOT.heading}
        </h2>
        <List items={PT_BR_WHAT_IT_IS_NOT.items} />
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          Não envie estes documentos (Estados Unidos)
        </h2>
        <p>
          A política legada descreve exclusões da lei federal ESIGN (15 U.S.C.
          7003) e da Uniform Electronic Transactions Act adotada pelos estados.
          Uma assinatura eletrônica pode não atender aos requisitos desses atos:
        </p>
        <List items={PT_BR_US_EXCLUDED_DOCUMENTS} />
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          Atenção a estes documentos (União Europeia)
        </h2>
        <p>
          A política legada eIDAS permite que os Estados-membros determinem os
          atos que exigem formalidades adicionais. Entre os exemplos estão:
        </p>
        <List items={PT_BR_EU_LIMITS} />
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          Quem decide
        </h2>
        <p>
          {productName} administra esta instalação e determina os usos
          adequados. Antes de cada envio, o remetente confirma que o documento
          não pertence às categorias excluídas. Estas informações são gerais e
          não substituem orientação jurídica.
        </p>
      </section>
    </PublicDocumentShell>
  );
}
