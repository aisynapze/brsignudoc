import type { Metadata } from "next";

import { ContactForm } from "@/components/contact/contact-form";
import { PublicDocumentShell } from "@/components/layout/public-document-shell";
import { requireHostedMode } from "@/lib/hosted-pages";

export const metadata: Metadata = {
  description:
    "Entre em contato para suporte, dúvidas de privacidade, solicitações de acessibilidade ou assuntos jurídicos.",
  title: "Contato | BRSignuDoc",
};

export default async function ContactPage() {
  await requireHostedMode();

  return (
    <PublicDocumentShell
      description="Use o formulário abaixo para suporte, solicitações de privacidade e acessibilidade, comunicações jurídicas ou dúvidas sobre documentos enviados pela plataforma."
      lastUpdated="March 23, 2026"
      title="Contato"
    >
      <div className="mx-auto w-full max-w-[52rem]">
        <ContactForm />
      </div>
    </PublicDocumentShell>
  );
}
