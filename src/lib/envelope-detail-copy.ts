import type { EnvelopeStatus } from "./types/domain.ts";
export function describeCopyRecipientDelivery(status: EnvelopeStatus): string {
  switch (status) {
    case "completed":
      return "Cópia do documento final e certificado disponibilizada; a entrega por e-mail não é confirmada aqui.";
    case "voided":
      return "Nenhuma cópia foi enviada porque o envelope foi cancelado.";
    case "declined":
      return "Nenhuma cópia foi enviada porque o documento foi recusado.";
    case "draft":
    case "sent":
      return "Receberá o documento final após a conclusão das assinaturas.";
  }
}
export function describeDeadlineDialogNote({
  delivery,
  expired,
}: {
  delivery?: "email" | "embedded";
  expired: boolean;
}): string {
  if (delivery === "embedded")
    return expired
      ? "O novo prazo é contado a partir de agora. Os links incorporados expirados permanecem inválidos; o aplicativo integrador deve solicitar um novo link."
      : "O novo prazo é contado a partir de agora. Os links incorporados mantêm sua validade própria; o aplicativo integrador pode solicitar um novo link até o prazo.";
  return expired
    ? "O novo prazo é contado a partir de agora. O link de assinatura já enviado voltará a funcionar."
    : "O novo prazo é contado a partir de agora. O link de assinatura já enviado continuará funcionando até essa data.";
}
