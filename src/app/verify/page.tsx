import type { Metadata } from "next";

import { PublicDocumentShell } from "@/components/layout/public-document-shell";
import { VerifyForm } from "@/components/verify/verify-form";

export const metadata: Metadata = {
  description:
    "Confira se o SHA-256 do PDF ou certificado de auditoria corresponde a um arquivo emitido por este site.",
  title: "Conferir documento",
};

export default function VerifyPage() {
  return (
    <PublicDocumentShell
      description="Confira se o SHA-256 do arquivo corresponde ao PDF ou certificado de auditoria emitido por este site. Alterações no arquivo mudam seu resumo criptográfico. Esta consulta não é uma validação de assinatura digital."
      title="Conferir documento"
    >
      <div className="mx-auto w-full max-w-[52rem] space-y-8">
        <VerifyForm />
        <section className="space-y-3">
          <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
            Como conferir o selo em um leitor de PDF
          </h2>
          <p>
            Os documentos finalizados e certificados de auditoria também
            podem conter um selo digital. Abra o arquivo em um leitor de PDF,
            como Adobe Acrobat Reader, e consulte o painel de assinaturas para
            conferir alterações posteriores ao selo. A indicação de confiança
            do certificado depende da cadeia de certificação. O selo da
            plataforma não comprova, por si só, a identidade de cada signatário
            nem uma assinatura qualificada ICP-Brasil.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
            Validação independente de assinaturas eletrônicas
          </h2>
          <p>
            Para documentos assinados com certificado ICP-Brasil ou outra
            infraestrutura reconhecida pelo ITI, consulte o serviço oficial
            de validação. Uma correspondência de SHA-256 neste site não
            indica aprovação pelo ITI. O certificado de auditoria não é o
            certificado digital do signatário.
          </p>
          <p>
            Nenhum arquivo é enviado automaticamente ao ITI. Antes de enviar
            um documento a outro serviço, confira se você tem autorização.
          </p>
          <a
            className="underline underline-offset-4"
            href="https://validar.iti.gov.br/"
            rel="noopener noreferrer"
            target="_blank"
          >
            Acessar VALIDAR (ITI)
          </a>
        </section>
      </div>
    </PublicDocumentShell>
  );
}
