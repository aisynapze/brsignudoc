/** Presentation-only mappings for existing public signing API errors.
 * API identifiers, status codes and historical evidence are unchanged. */
const messages:Record<string,string>={
  "Invalid request.":"Solicitação inválida. Confira os dados.",
  "Your agreement could not be saved right now.":"Não foi possível registrar seu aceite agora.",
  "The disclosure has changed. Reload the page to read the current one.":"O texto de aceite foi alterado. Recarregue a página para ler a versão atual.",
  "This signing link is no longer active.":"Este link de assinatura não está mais ativo.",
  "Complete all required fields before finishing.":"Preencha todos os campos obrigatórios antes de finalizar.",
  "Drawn signatures must be submitted as PNG images.":"A assinatura desenhada deve ser uma imagem PNG.",
  "Drawn signature image data is too large.":"A imagem da assinatura desenhada é muito grande.",
  "Drawn signature image data is empty.":"A imagem da assinatura desenhada está vazia.",
  "Choose only one option in each group of radio buttons.":"Selecione apenas uma opção em cada grupo.",
  "No code is needed for this link.":"Este link não exige código.",
  "The code could not be sent right now. Try again.":"Não foi possível enviar o código agora. Tente novamente.",
  "This check is not needed.":"Esta verificação não é necessária.",
  "Too many wrong access codes. Ask the sender for the code, or for a new one.":"Muitas tentativas com código incorreto. Solicite o código ou um novo código ao remetente.",
  "That code has expired. Send a new one.":"O código expirou. Solicite um novo.",
  "That code is not right.":"O código está incorreto.",
  "That field is not yours to fill in.":"Este campo não está atribuído a você.",
  "Envelope not found.":"Envelope não encontrado.",
  "Enter your email address and password to sign.":"Informe seu e-mail e senha para assinar.",
  "The document changed while you were signing. Open your signing link again.":"O documento foi alterado durante a assinatura. Abra seu link novamente.",
  "This signing session has ended.":"Esta sessão de assinatura foi encerrada.",
  "No signable fields are assigned to this signer.":"Não há campos de assinatura atribuídos a este signatário.",
  "Each field can only be submitted once.":"Cada campo pode ser enviado apenas uma vez.",
  "Other signers were signing at the same moment. Try again.":"Outros signatários estavam assinando ao mesmo tempo. Tente novamente.",
  "This link is for signing, not approving.":"Este link é para assinatura, não para aprovação.",
  "This link is for approving. Approve or reject the document from the page.":"Este link é para aprovação. Aprove ou rejeite o documento na página.",
  "Agree to use electronic records and signatures before signing.":"Concorde com o uso de documentos e assinaturas eletrônicas antes de assinar.",
  "A assinatura A1 ainda não está disponível.":"A assinatura A1 ainda não está disponível.",
  "A modalidade ICP-Brasil ainda não está disponível.":"A modalidade ICP-Brasil ainda não está disponível.",
};
export function localizeSigningError(value:unknown,fallback:string):string{
  if(typeof value!=="string")return fallback;
  if(Object.hasOwn(messages,value))return messages[value]!;
  const length=/^An answer on page (\d+) is too long to fit in its box on the document\. Shorten it to (\d+) characters or fewer, or ask the sender for a bigger box\.$/.exec(value);
  if(length)return `Uma resposta na página ${length[1]} é longa demais para o campo. Reduza para até ${length[2]} caracteres ou solicite ao remetente um campo maior.`;
  // Unknown provider/internal text is not passed through to the public page.
  return fallback;
}
