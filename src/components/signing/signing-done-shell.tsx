import { Check, Clock, FileCheck, Mail, CircleAlert } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { PublicLegalFooter } from "@/components/layout/public-legal-links";
import type { SigningReceipt } from "@/lib/signing-receipt";

export function SigningDoneShell({
  receipt,
  embedded = false,
}: {
  receipt: SigningReceipt | null;
  embedded?: boolean;
}) {
  const complete = receipt?.state === "completed";
  const stopped = receipt?.state === "declined" || receipt?.state === "voided";
  const action = receipt?.approved ? "aprovação" : "assinatura";

  return (
    <div className="flex min-h-screen flex-col">
      <header>
        <div className="page-width flex items-center py-4">
          <Brand href="/" />
        </div>
      </header>
      <main className="page-width flex flex-1 items-center justify-center py-8 sm:py-12">
        <section
          aria-labelledby="signing-done-title"
          className="w-full max-w-md space-y-6 text-center"
        >
          <span
            aria-hidden="true"
            className={`mx-auto flex size-20 items-center justify-center rounded-full ${receipt ? "bg-(--success-soft) text-(--success)" : "bg-(--surface) text-(--secondary)"}`}
          >
            {receipt ? (
              <Check className="size-10" strokeWidth={2.5} />
            ) : (
              <CircleAlert className="size-9" />
            )}
          </span>
          <div className="space-y-2">
            <h1
              id="signing-done-title"
              className="text-3xl font-semibold tracking-tight text-(--fg)"
            >
              {receipt
                ? "Etapa concluída."
                : "Não foi possível confirmar esta etapa."}
            </h1>
            <p className="text-base leading-7 text-(--secondary)">
              {receipt
                ? `Sua ${action} foi registrada.`
                : "Confira o link original ou entre em contato com o remetente. Esta página não confirma uma assinatura sem consultar o registro."}
            </p>
          </div>
          {receipt ? (
            <section
              aria-labelledby="receipt-next"
              className="panel space-y-4 rounded-3xl p-5 text-left sm:p-6"
            >
              <h2
                id="receipt-next"
                className="text-sm font-semibold text-(--secondary)"
              >
                O que acontece agora
              </h2>
              <ol className="space-y-4">
                <li className="flex gap-3">
                  <Check
                    aria-hidden="true"
                    className="mt-0.5 size-5 shrink-0 text-(--success)"
                  />
                  <div>
                    <p className="font-medium">Sua etapa foi registrada</p>
                    <p className="text-sm text-(--secondary)">
                      O link de assinatura não pode ser usado novamente.
                    </p>
                  </div>
                </li>
                <li className="flex gap-3">
                  {complete ? (
                    <FileCheck
                      aria-hidden="true"
                      className="mt-0.5 size-5 shrink-0 text-(--success)"
                    />
                  ) : stopped ? (
                    <CircleAlert
                      aria-hidden="true"
                      className="mt-0.5 size-5 shrink-0 text-(--secondary)"
                    />
                  ) : (
                    <Clock
                      aria-hidden="true"
                      className="mt-0.5 size-5 shrink-0 text-(--secondary)"
                    />
                  )}
                  <div>
                    <p className="font-medium">
                      {complete
                        ? "Documento concluído"
                        : stopped
                          ? receipt.state === "voided"
                            ? "Envelope cancelado"
                            : "Envelope recusado"
                          : "Aguardando as demais etapas"}
                    </p>
                    <p className="text-sm text-(--secondary)">
                      {complete
                        ? "Todas as etapas necessárias foram concluídas."
                        : stopped
                          ? "Entre em contato com o remetente para saber mais."
                          : "O documento ainda não está concluído."}
                    </p>
                  </div>
                </li>
                {!stopped ? (
                  <li className="flex gap-3">
                    <Mail
                      aria-hidden="true"
                      className="mt-0.5 size-5 shrink-0 text-(--secondary)"
                    />
                    <div>
                      <p className="font-medium">Cópia final</p>
                      <p className="text-sm text-(--secondary)">
                        {embedded
                          ? "Consulte o aplicativo que solicitou esta etapa para acompanhar o documento."
                          : complete
                            ? "Confira seu e-mail para obter a cópia final. A entrega não é confirmada nesta página."
                            : "Você receberá a cópia por e-mail quando o documento for concluído."}
                      </p>
                    </div>
                  </li>
                ) : null}
              </ol>
            </section>
          ) : null}
          {!embedded ? (
            <p className="text-sm text-(--secondary)">
              Você pode fechar esta aba.
            </p>
          ) : null}
        </section>
      </main>
      <PublicLegalFooter />
    </div>
  );
}
