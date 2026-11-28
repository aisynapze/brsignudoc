import { PublicDocumentShell } from "@/components/layout/public-document-shell";
import { buildPublicSupportLink } from "@/lib/legal";
import { readActiveBrLegalPolicy } from "@/lib/br-legal-profile";
import { getSettings } from "@/lib/settings";
import { providerCategoryLabels } from "@/lib/br-legal-profile-contract";

/** Approved text is rendered literally; draft fields are never exposed. */
export async function BrLegalPublic({ kind }: { kind: "terms" | "privacy" }) {
  const settings = await getSettings();
  const active = await readActiveBrLegalPolicy();
  const approved = active?.profile ?? null;
  const title = kind === "terms" ? "Termos de uso" : "Política de privacidade";
  const external = kind === "terms" ? settings.termsUrl : settings.privacyUrl;
  const contact = buildPublicSupportLink(
    approved?.privacyEmail ?? settings.supportAddress,
  );
  return (
    <PublicDocumentShell
      title={title}
      description={
        approved
          ? "Informações da organização responsável por esta instalação."
          : "Informações sobre a instalação. A política jurídica brasileira ainda não foi publicada."
      }
    >
      {approved ? (
        <>
          <p>
            Operador: {approved.operatorName}. Controlador:{" "}
            {approved.controllerName}.
          </p>
          <div className="whitespace-pre-wrap break-words">
            {approved[kind]}
          </div>
          {kind === "privacy" ? (
            <section className="space-y-3">
              <h2 className="text-xl font-extrabold">
                Fornecedores e transferências
              </h2>
              {(approved.providers ?? []).map((row, index) => (
                <div className="well space-y-1 p-3" key={index}>
                  <h3 className="font-semibold">
                    {providerCategoryLabels[row.category]} — {row.provider}
                  </h3>
                  <p>Finalidade: {row.purpose}</p>
                  <p>Dados: {row.dataCategories}</p>
                  <p>Localização: {row.location}</p>
                  <p>
                    Transferência internacional:{" "}
                    {row.transfer === "international"
                      ? row.mechanism
                      : "Não identificada na revisão"}
                  </p>
                </div>
              ))}
              <p>Canal de incidentes: {approved.incidentContact}</p>
            </section>
          ) : null}
        </>
      ) : (
        <section className="space-y-3">
          <h2 className="text-xl font-extrabold">Política aplicável</h2>
          <p>
            A organização{" "}
            {settings.organizationName ?? "responsável pela instalação"} deve
            informar a política aplicável antes do uso. Esta página não
            constitui aprovação jurídica nem substitui a política da
            organização.
          </p>
          {external ? (
            <a className="underline" href={external} rel="noreferrer">
              Consultar política configurada pela organização
            </a>
          ) : null}
          {kind === "terms" ? (
            <p>
              Confira os requisitos de forma, a autorização dos participantes e
              a modalidade de assinatura antes de enviar um documento. Consulte{" "}
              <a className="underline" href="/electronic-signatures">
                os usos e limites do serviço
              </a>
              .
            </p>
          ) : (
            <p>
              Consulte o{" "}
              <a className="underline" href="/signer-privacy">
                aviso técnico aos signatários
              </a>{" "}
              e solicite à organização as informações sobre tratamento,
              direitos, fornecedores e retenção.
            </p>
          )}
        </section>
      )}
      {contact ? (
        <p>
          Contato:{" "}
          <a className="underline" href={contact.href}>
            {contact.address}
          </a>
          .
        </p>
      ) : (
        <p>Solicite o contato ao remetente.</p>
      )}
    </PublicDocumentShell>
  );
}
