// Shared exact wire-body limit; API and browser use the same byte ceiling.
export const MAX_BULK_SEND_BODY_BYTES=1024*1024;
export function bulkBodyFits(body:unknown):boolean {
  return new TextEncoder().encode(JSON.stringify(body)).byteLength<=MAX_BULK_SEND_BODY_BYTES;
}

/** UI-only mapping; leave API and result CSV contracts unchanged. */
const labels:Readonly<Record<string,string>>={
  "Name is required.":"Informe o nome.",
  "Email is required.":"Informe o e-mail.",
  "Enter a valid email address.":"Informe um e-mail válido.",
  "This address is already a signer or a copy recipient.":"Este endereço já pertence a um signatário ou destinatário de cópia.",
  "Add at least one person.":"Adicione pelo menos um participante.",
  "This CSV is too large to send in one batch.":"O CSV é grande demais para um único lote.",
  "This batch key was used with a different list.":"Este lote está vinculado a outra lista.",
  "This batch is still sending. Wait a moment, then confirm again to see its results.":"O lote ainda está em processamento. Consulte novamente o mesmo lote.",
  "This envelope was marked sent but the invitation was not recorded. Check your documents before sending this row again.":"O envelope foi marcado como enviado, mas o convite não foi registrado. Confira seus documentos antes de repetir.",
  "This row was skipped when this batch was first confirmed. Preview the list again and send it as a new batch to include it.":"Esta linha foi ignorada na confirmação original. Confira o resultado antes de preparar outro lote.",
  "Unable to send this envelope.":"Não foi possível enviar este envelope.",
  "Unable to send this template to many people.":"Não foi possível enviar este modelo em lote.",
  "Invalid bulk send request.":"Confira os dados do lote.",
  "A batch can send at most 200 envelopes.":"Um lote pode enviar até 200 envelopes.",
  "This CSV needs a name and email column for each signer. For one signer, use name,email. For more than one, name the columns after each role, such as Tenant name,Tenant email.":"Inclua as colunas de nome e e-mail de cada função. Use o cabeçalho do exemplo.",
  "Two signers in this template have names that only differ in spacing, so their columns read the same. Write each signer's columns with the role name exactly as the template spells it, as in the example CSV.":"Use os nomes exatos das funções nas colunas, como no exemplo.",
};
export function bulkMessage(value:unknown):string{
  if(typeof value==="string"){
    if(Object.hasOwn(labels,value))return labels[value]!;
    const duplicate=/^This row is the same as row ([1-9][0-9]{0,8})\.$/.exec(value);
    if(duplicate)return "Esta linha é igual à linha "+duplicate[1]+".";
    if(value==="Confirme a versão atual dos usos permitidos.")return value;
  }
  return "Não foi possível concluir esta operação. Confira os dados e o resultado.";
}
