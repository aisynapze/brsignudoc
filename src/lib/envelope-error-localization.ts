/** Translate the UI without changing legacy API error bodies. */
const messages: Record<string, string> = {
  "A new link was sent recently. Check your email.":
    "Um novo link foi enviado recentemente. Confira seu e-mail.",
  "This download link is invalid or has expired.":
    "Este link de download é inválido ou expirou.",
  "New links could not be sent right now.":
    "Não foi possível enviar novos links agora.",
  "This file is no longer available.": "Este arquivo não está mais disponível.",
  "This envelope is signed in another app, which says who signs. Void it and send a new one to change a signer.":
    "Este envelope é assinado em outro aplicativo. Cancele e envie um novo envelope para alterar um signatário.",
  "This envelope was sent in Part 11 mode. The signer\u0027s identity is bound to their account and cannot be corrected.":
    "Este envelope foi enviado no modo Part 11. A identidade está vinculada à conta e não pode ser corrigida.",
  "The source document for this envelope could not be found.":
    "Não foi possível localizar o documento original do envelope.",
  "This document has no thumbnail yet.":
    "A miniatura deste documento ainda não está disponível.",
  "Envelopes incorporados não enviam lembretes automáticos.":
    "Envelopes incorporados não enviam lembretes automáticos.",
  "Envelopes incorporados não enviam lembretes automáticos. Omita reminderIntervalDays ou use null.":
    "Envelopes incorporados não enviam lembretes automáticos.",
  "Envelope not found.": "Envelope não encontrado.",
  "Only draft envelopes can be updated.":
    "Somente rascunhos podem ser alterados.",
  "Only draft envelopes can be sent.": "Somente rascunhos podem ser enviados.",
  "Only draft envelopes can be deleted.":
    "Somente rascunhos podem ser excluídos.",
  "This draft envelope can no longer be deleted.":
    "Este rascunho não pode mais ser excluído.",
  "This envelope has already been sent.": "Este envelope já foi enviado.",
  "Add signers and place fields before sending this envelope.":
    "Adicione signatários e insira campos antes de enviar o envelope.",
  "Add signers before sending this envelope.":
    "Adicione signatários antes de enviar o envelope.",
  "Each field must be assigned to an existing signer on this envelope.":
    "Atribua cada campo a um signatário deste envelope.",
  "Only sent envelopes can receive reminders.":
    "Somente envelopes enviados podem receber lembretes.",
  "This envelope is no longer waiting on a signer.":
    "Este envelope não está mais aguardando um signatário.",
  "This envelope is unavailable.": "Este envelope está indisponível.",
  "This envelope's deadline just changed. Try again.":
    "O prazo do envelope foi alterado. Tente novamente.",
  "Only an envelope that is out for signature has a deadline to change.":
    "Somente envelopes aguardando assinatura podem ter o prazo alterado.",
  "This person has already signed and cannot be corrected.":
    "Esta pessoa já assinou e não pode ser corrigida.",
  "This person has already declined and cannot be corrected.":
    "Esta pessoa já recusou e não pode ser corrigida.",
  "This person has already signed or declined and cannot be corrected.":
    "Esta pessoa já assinou ou recusou e não pode ser corrigida.",
  "Only sent envelopes can be voided.":
    "Somente envelopes enviados podem ser cancelados.",
  "This envelope can no longer be voided.":
    "Este envelope não pode mais ser cancelado.",
  "Draft envelopes cannot be copied.": "Rascunhos não podem ser copiados.",
  "This envelope cannot be copied.": "Este envelope não pode ser copiado.",
  "This envelope's document is no longer available, so it cannot be copied.":
    "O documento deste envelope não está mais disponível e não pode ser copiado.",
  "These signers were changed somewhere else, so this change was not saved. Reload the page to see the latest signers.":
    "Os signatários foram alterados em outro local. Recarregue a página para ver os dados atuais.",
  "Each signer must be unique.": "Cada signatário deve ser único.",
  "Each copy recipient must be unique.":
    "Cada destinatário de cópia deve ser único.",
  "This envelope was changed while it was being sent. Check it and send it again.":
    "O envelope foi alterado durante o envio. Confira os dados antes de enviar novamente.",
  "Advanced and qualified signatures are added one after another. Give each signer their own step, or send with simple signatures.":
    "Assinaturas avançadas e qualificadas são adicionadas em sequência. Atribua uma etapa a cada signatário ou utilize assinaturas simples.",
  "This install has no signing provider for advanced or qualified signatures.":
    "Esta instalação não possui provedor para assinaturas avançadas ou qualificadas.",
  "Part 11 mode signs one signer after another. Give each signer their own step in the signing order.":
    "No modo Part 11, os signatários assinam em sequência. Atribua uma etapa a cada signatário.",
  "Part 11 mode signs with the signers' accounts. Send with simple signatures.":
    "No modo Part 11, a assinatura é feita com a conta de cada signatário. Utilize assinaturas simples.",
  "Approvers work with SignuDoc signatures only. Send with simple signatures, or make the approvers signers.":
    "Aprovadores só podem usar assinaturas simples da plataforma. Utilize assinaturas simples ou transforme os aprovadores em signatários.",
  "Give a reason for voiding. Part 11 records keep it in the audit trail.":
    "Informe o motivo do cancelamento. O modo Part 11 o mantém na trilha de auditoria.",
  "Confira o celular e a permissão de WhatsApp. O envio deve estar habilitado para este destinatário.":
    "Confira o celular e a permissão de WhatsApp. O envio deve estar habilitado para este destinatário.",
  "Os usos permitidos mudaram. Confirme a política atual antes de enviar.":
    "Os usos permitidos mudaram. Confirme a política atual antes de enviar.",
  "A política brasileira aprovada exige assinatura simples e o texto de aceite aprovado.":
    "A política brasileira aprovada exige assinatura simples e o texto de aceite aprovado.",
  "Selecione a modalidade qualificada e um método ICP-Brasil.":
    "Selecione a modalidade qualificada e um método ICP-Brasil.",
};
export function localizeEnvelopeError(
  value: unknown,
  fallback: string,
): string {
  if (typeof value !== "string") return fallback;
  return Object.hasOwn(messages, value) ? messages[value]! : fallback;
}
