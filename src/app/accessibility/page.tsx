import type { Metadata } from "next";
import { PublicDocumentShell } from "@/components/layout/public-document-shell";

export const metadata: Metadata = {
  title: "Acessibilidade | BRSignuDoc",
  description: "Informações de acessibilidade e como solicitar assistência.",
};

export default function AccessibilityPage() {
  return (
    <PublicDocumentShell
      title="Acessibilidade"
      description="Informações sobre a experiência de revisão e assinatura de documentos."
    >
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">Recursos e limitações</h2>
        <p>
          O aplicativo utiliza campos e controles HTML. A prévia do PDF é
          renderizada em canvas e pode não fornecer a estrutura semântica do
          documento a leitores de tela. O posicionamento de campos pode exigir
          interação visual.
        </p>
        <p>
          Não declaramos conformidade com um padrão de acessibilidade sem uma
          avaliação específica.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">Assistência</h2>
        <p>
          Se encontrar uma barreira, consulte a{" "}
          <a className="underline" href="/contact">
            página de contato
          </a>{" "}
          ou solicite ao remetente uma forma alternativa de revisão ou
          assinatura. Informe a dificuldade e, se possível, o navegador e a
          tecnologia assistiva utilizados, sem enviar conteúdo confidencial
          desnecessário.
        </p>
      </section>
    </PublicDocumentShell>
  );
}
