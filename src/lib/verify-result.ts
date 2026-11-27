// Shared public result types and verdict formatting for /verify. Kept free of
// database imports so the Verify form can format verdicts directly on the
// client while unit tests cover the exact wording in Node.

import { formatBrCount, formatBrUtcTimestamp } from "./locale.ts";

export type VerifyFileKind = "signed-document" | "certificate";

export type VerifyEnvelopeStatus = "completed" | "declined" | "voided";

export type VerifyResult =
  | { match: false }
  | {
      /** People who approved or rejected instead of signing. */
      approverCount: number;
      envelopeDeleted: false;
      envelopeId: string;
      fileKind: VerifyFileKind;
      finishedAt: number | null;
      match: true;
      signerCount: number;
      status: VerifyEnvelopeStatus;
      title: string;
    }
  | {
      deletedAt: number | null;
      envelopeDeleted: true;
      envelopeId: string | null;
      fileKind: VerifyFileKind;
      finishedAt: number | null;
      match: true;
      status: VerifyEnvelopeStatus | null;
      title: string | null;
    };

export type VerifyVerdict = {
  detail: string;
  heading: string;
  tone: "danger" | "success";
};

const STATUS_WORDS: Record<VerifyEnvelopeStatus, string> = {
  completed: "concluído",
  declined: "recusado",
  voided: "cancelado",
};

const MATCH_LIMIT =
  "Esta conferência de SHA-256 não valida assinaturas digitais, certificados ICP-Brasil ou a identidade de signatários.";

export function formatVerifyVerdict(result: VerifyResult): VerifyVerdict {
  if (!result.match) {
    return {
      detail:
        "Este site não possui registro deste arquivo exato. Pode ser uma cópia não assinada, alterada ou salva novamente por outro programa, proveniente de outro serviço ou vinculada a um registro removido. Confira o selo digital em um leitor de PDF ou solicite uma cópia ao remetente.",
      heading: "Nenhuma correspondência.",
      tone: "danger",
    };
  }

  const fileLabel =
    result.fileKind === "signed-document"
      ? "documento assinado"
      : "certificado de auditoria";
  const heading = result.title
    ? `O SHA-256 corresponde ao ${fileLabel} emitido por este site para “${result.title}”.`
    : `O SHA-256 corresponde ao ${fileLabel} emitido por este site.`;
  const details: string[] = [];

  if (result.status) {
    details.push(
      `O envelope foi ${STATUS_WORDS[result.status]}${
        result.finishedAt !== null
          ? ` em ${formatBrUtcTimestamp(result.finishedAt)}`
          : ""
      }.`,
    );
  }

  if (result.envelopeDeleted) {
    details.push(
      result.deletedAt !== null
        ? `O registro do envelope foi excluído deste site em ${formatBrUtcTimestamp(result.deletedAt)}.`
        : "O registro do envelope foi excluído deste site.",
    );
  } else {
    details.push(
      `Participantes: ${formatBrCount(result.signerCount, "signatário", "signatários")}${
        result.approverCount
          ? ` e ${formatBrCount(result.approverCount, "aprovador", "aprovadores")}`
          : ""
      }.`,
    );
  }

  if (result.envelopeId) {
    details.push(`ID do envelope: ${result.envelopeId}.`);
  }
  details.push(MATCH_LIMIT);

  return { detail: details.join(" "), heading, tone: "success" };
}
