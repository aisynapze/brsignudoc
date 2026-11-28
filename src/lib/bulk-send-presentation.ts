import type { BulkSendResult, BulkSendRowStatus } from "./bulk-send-csv.ts";

// Shared exact wire-body limit; API and browser use the same byte ceiling.
export const MAX_BULK_SEND_BODY_BYTES = 1024 * 1024;
export function bulkBodyFits(body: unknown): boolean {
  return (
    new TextEncoder().encode(JSON.stringify(body)).byteLength <=
    MAX_BULK_SEND_BODY_BYTES
  );
}

/** UI-only mapping; leave API and result CSV contracts unchanged. */
const labels: Readonly<Record<string, string>> = {
  "Add at least one signer before saving this as a template.":
    "Adicione pelo menos um signatário antes de salvar como modelo.",
  "The signers of this envelope have changed. Reload the page and try again.":
    "Os signatários foram alterados. Recarregue a página antes de tentar novamente.",
  "This envelope\u0027s document is no longer available, so it cannot be saved as a template.":
    "O documento não está mais disponível e não pode ser salvo como modelo.",
  "Invalid template request.": "Confira o nome e as funções do modelo.",
  "Unable to save this as a template.": "Não foi possível salvar como modelo.",
  "This template can no longer be used. Delete it, then save the document as a template again.":
    "Este modelo não pode mais ser utilizado. Exclua-o e salve novamente o documento como modelo.",
  "Add signers and place fields before sending this envelope.":
    "Adicione signatários e insira campos antes de enviar o envelope.",
  "Add at least one signer. Approvers approve or reject, so someone else has to sign.":
    "Adicione pelo menos um signatário. Aprovadores aprovam ou recusam; outra pessoa precisa assinar.",
  "Name one person for each signer in this template.":
    "Informe uma pessoa para cada função de assinatura do modelo.",
  "Template not found.": "Modelo não encontrado.",
  "Modelo não encontrado.": "Modelo não encontrado.",
  "Documento do modelo não encontrado.": "Documento do modelo não encontrado.",
  "Não foi possível carregar o documento do modelo.":
    "Não foi possível carregar o documento do modelo.",
  "The template's document could not be deleted, so the template was kept. Try again in a moment.":
    "Não foi possível excluir o documento do modelo. O modelo foi mantido.",
  "Name is required.": "Informe o nome.",
  "Email is required.": "Informe o e-mail.",
  "Enter a valid email address.": "Informe um e-mail válido.",
  "This address is already a signer or a copy recipient.":
    "Este endereço já pertence a um signatário ou destinatário de cópia.",
  "Add at least one person.": "Adicione pelo menos um participante.",
  "This CSV is too large to send in one batch.":
    "O CSV é grande demais para um único lote.",
  "This batch key was used with a different list.":
    "Este lote está vinculado a outra lista.",
  "This batch is still sending. Wait a moment, then confirm again to see its results.":
    "O lote ainda está em processamento. Consulte novamente o mesmo lote.",
  "This envelope was marked sent but the invitation was not recorded. Check your documents before sending this row again.":
    "O envelope foi marcado como enviado, mas o convite não foi registrado. Confira seus documentos antes de repetir.",
  "This row was skipped when this batch was first confirmed. Preview the list again and send it as a new batch to include it.":
    "Esta linha foi ignorada na confirmação original. Confira o resultado antes de preparar outro lote.",
  "Unable to send this envelope.": "Não foi possível enviar este envelope.",
  "Unable to send this template to many people.":
    "Não foi possível enviar este modelo em lote.",
  "Invalid bulk send request.": "Confira os dados do lote.",
  "A batch can send at most 200 envelopes.":
    "Um lote pode enviar até 200 envelopes.",
  "This CSV needs a name and email column for each signer. For one signer, use name,email. For more than one, name the columns after each role, such as Tenant name,Tenant email.":
    "Inclua as colunas de nome e e-mail de cada função. Use o cabeçalho do exemplo.",
  "Two signers in this template have names that only differ in spacing, so their columns read the same. Write each signer's columns with the role name exactly as the template spells it, as in the example CSV.":
    "Use os nomes exatos das funções nas colunas, como no exemplo.",
};
export function bulkMessage(value: unknown): string {
  if (typeof value === "string") {
    if (Object.hasOwn(labels, value)) return labels[value]!;
    const cap =
      /^You have ([1-9][0-9]{0,3}) templates, which is the most an account can keep\. Delete one to save another\.$/.exec(
        value,
      );
    if (cap)
      return `Sua conta atingiu o limite de ${cap[1]} modelos. Exclua um antes de salvar outro.`;
    if (
      /^A dropdown for .+ needs at least two choices\. Select it and add them\.$/.test(
        value,
      )
    )
      return "Uma lista precisa de pelo menos duas opções. Revise os campos do modelo.";
    if (
      /^A radio button for .+ is on its own\. Add another button to its group, or remove it\.$/.test(
        value,
      )
    )
      return "Uma opção está sozinha no grupo. Revise os campos do modelo.";
    const duplicate = /^This row is the same as row ([1-9][0-9]{0,8})\.$/.exec(
      value,
    );
    if (duplicate) return "Esta linha é igual à linha " + duplicate[1] + ".";
    if (
      /^Every signer must have at least one Signature field before sending\. .+ is missing one\.$/.test(
        value,
      )
    )
      return "Cada signatário precisa de pelo menos um campo de assinatura. Revise os campos do modelo.";
    if (
      /^.+ is an approver, and approvers have no fields\. Remove their fields, or make them a signer\.$/.test(
        value,
      )
    )
      return "Aprovadores não preenchem campos. Remova esses campos ou altere a função para signatário.";
    if (value === "Confirme a versão atual dos usos permitidos.") return value;
  }
  return "Não foi possível concluir esta operação. Confira os dados e o resultado.";
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
const statuses = ["ok", "sent", "failed", "skipped"] as const;

/** A success HTTP code alone cannot release an idempotency key. Require a
 * complete internally consistent result for the exact template and rows. */
export function readBulkSendResult(
  value: unknown,
  templateId: string,
  confirmed: boolean,
  expectedRows?: readonly number[],
): BulkSendResult | null {
  const result = record(value);
  if (
    !result ||
    result.templateId !== templateId ||
    typeof result.templateName !== "string" ||
    result.error !== null ||
    !Array.isArray(result.rows) ||
    !Number.isInteger(result.maxRows) ||
    (result.maxRows as number) < 1 ||
    (result.maxRows as number) > 200 ||
    result.rows.length > (result.maxRows as number)
  )
    return null;
  const summary = record(result.summary);
  if (!summary) return null;
  const counts: Record<BulkSendRowStatus, number> = {
    ok: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
  };
  const rowNumbers = new Set<number>();
  for (const value of result.rows) {
    const row = record(value);
    if (
      !row ||
      typeof row.rowNumber !== "number" ||
      !Number.isInteger(row.rowNumber) ||
      row.rowNumber < 1 ||
      rowNumbers.has(row.rowNumber) ||
      typeof row.title !== "string" ||
      (row.reason !== null && typeof row.reason !== "string") ||
      !Array.isArray(row.signers) ||
      !statuses.includes(row.status as BulkSendRowStatus)
    )
      return null;
    const status = row.status as BulkSendRowStatus;
    if (confirmed ? status === "ok" : status === "sent" || status === "failed")
      return null;
    if (row.envelopeId === null) {
      if (row.envelopePath !== null || status === "sent") return null;
    } else if (
      typeof row.envelopeId !== "string" ||
      !/^[a-zA-Z0-9_-]+$/.test(row.envelopeId) ||
      row.envelopePath !== `/envelopes/${row.envelopeId}` ||
      !confirmed ||
      (status !== "sent" && status !== "failed")
    )
      return null;
    for (const entry of row.signers) {
      const signer = record(entry);
      if (
        !signer ||
        typeof signer.email !== "string" ||
        typeof signer.name !== "string" ||
        typeof signer.roleName !== "string"
      )
        return null;
    }
    rowNumbers.add(row.rowNumber);
    counts[status]++;
  }
  if (statuses.some((status) => summary[status] !== counts[status]))
    return null;
  if (
    expectedRows &&
    (expectedRows.length !== rowNumbers.size ||
      expectedRows.some((row) => !rowNumbers.has(row)))
  )
    return null;
  return result as unknown as BulkSendResult;
}
