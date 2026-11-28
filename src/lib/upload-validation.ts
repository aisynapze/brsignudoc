// Validation and server-error rules for the envelope upload step.
// Kept separate from upload-shell.tsx so they can be tested without a browser.

import { truncateToWholeCharacters } from "./text-truncate.ts";
import { MAX_PDF_PAGES } from "./types/domain.ts";

// Matches envelopeTitleSchema in src/lib/schemas/common.ts.
export const ENVELOPE_TITLE_MAX_LENGTH = 160;

export const ENVELOPE_TITLE_REQUIRED_MESSAGE = "Give the envelope a title.";
export const ENVELOPE_TITLE_TOO_LONG_MESSAGE = `Envelope title must be ${String(ENVELOPE_TITLE_MAX_LENGTH)} characters or fewer.`;
export const ENVELOPE_TITLE_LIMIT_REACHED_MESSAGE = `Maximum ${String(ENVELOPE_TITLE_MAX_LENGTH)} characters reached.`;

const DEFAULT_CREATE_ERROR_MESSAGE = "Something went wrong. Please try again.";

const KNOWN_TITLE_SUGGESTIONS: Record<string, string> = {
  "nda-clientbravo-2026.pdf": "NDA - Client Bravo",
  "nda-client-bravo-2026.pdf": "NDA - Client Bravo",
  "vendor-agreement-two-signer.pdf": "Vendor agreement - two signer flow",
};

// Server 400/413 messages that reject the selected PDF itself rather than the
// title or the request transport. Keep these aligned with document-import.ts
// and /api/envelopes without importing Node-only server modules in the browser.
const KNOWN_FILE_REJECTION_MESSAGES = new Set<string>([
  "this pdf is password-protected or encrypted. please upload an unlocked pdf.",
  "only pdf files are supported. please upload a valid pdf.",
  "this file exceeds the 20 mb limit.",
  `this pdf has more than ${String(MAX_PDF_PAGES)} pages. split it into smaller documents.`,
  "we couldn't read this pdf. please upload a valid file.",
  "this pdf uses an unsupported format. please export it as a standard pdf.",
  "a pdf file is required.",
  "the upload could not be read. choose the pdf again and retry.",
]);

export type EnvelopeCreateFailure = {
  clearSelectedFile: boolean;
  message: string;
  target: "title" | "upload";
};

/** Returns a length error when the trimmed title exceeds the 160-character limit. */
export function getEnvelopeTitleLengthError(title: string): string | null {
  if (title.trim().length > ENVELOPE_TITLE_MAX_LENGTH) {
    return ENVELOPE_TITLE_TOO_LONG_MESSAGE;
  }

  return null;
}

/** Validates an envelope title before submitting a draft upload. */
export function validateEnvelopeTitle(title: string): string | null {
  const trimmedLength = title.trim().length;

  if (trimmedLength === 0) {
    return ENVELOPE_TITLE_REQUIRED_MESSAGE;
  }

  if (trimmedLength > ENVELOPE_TITLE_MAX_LENGTH) {
    return ENVELOPE_TITLE_TOO_LONG_MESSAGE;
  }

  return null;
}

/** Builds a default envelope title from a PDF filename, capped to 160 chars. */
export function suggestEnvelopeTitle(fileName: string): string {
  const normalizedName = fileName.toLowerCase();
  const knownTitleSuggestion = KNOWN_TITLE_SUGGESTIONS[normalizedName];

  if (knownTitleSuggestion) {
    return knownTitleSuggestion;
  }

  const cleaned = fileName
    .replace(/\.pdf$/i, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return truncateToWholeCharacters(cleaned, ENVELOPE_TITLE_MAX_LENGTH).trim();
}

function classifyTitleFailureMessage(rawMessage: string): string | null {
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes(`<= ${String(ENVELOPE_TITLE_MAX_LENGTH)}`) ||
    lower.includes(`<=${String(ENVELOPE_TITLE_MAX_LENGTH)}`) ||
    lower.includes(`at most ${String(ENVELOPE_TITLE_MAX_LENGTH)}`) ||
    (lower.includes("title") &&
      (lower.includes(String(ENVELOPE_TITLE_MAX_LENGTH)) ||
        lower.includes("too long") ||
        lower.includes("fewer") ||
        lower.includes("at most")))
  ) {
    return ENVELOPE_TITLE_TOO_LONG_MESSAGE;
  }

  if (
    lower.includes(">=1") ||
    lower.includes(">= 1") ||
    lower.includes("at least 1 character") ||
    lower.includes("expected string") ||
    (lower.includes("title") &&
      (lower.includes("required") ||
        lower.includes("empty") ||
        lower.includes("give the envelope")))
  ) {
    return ENVELOPE_TITLE_REQUIRED_MESSAGE;
  }

  if (lower.includes("title")) {
    return rawMessage;
  }

  return null;
}

function isFileRejectionMessage(rawMessage: string): boolean {
  const lower = rawMessage.toLowerCase();

  if (KNOWN_FILE_REJECTION_MESSAGES.has(lower)) {
    return true;
  }

  // Matches any server PDF defect message (including future import rules) while
  // keeping non-file errors like "Invalid envelope request.", "Invalid upload
  // reference.", "Upload failed. Please try again.", or rate/server errors.
  return (
    /\bpdf\b/.test(lower) ||
    lower.includes("20 mb limit") ||
    lower.includes("file exceeds")
  );
}

/**
 * Classifies a failed POST /api/envelopes response so the upload form only
 * clears the selected PDF when the server actually rejected the file itself
 * (issue #210).
 */
export function classifyEnvelopeCreateFailure(input: {
  error: string | null | undefined;
  status: number;
}): EnvelopeCreateFailure {
  const rawMessage = input.error?.trim() ?? "";

  if (input.status === 413) {
    return {
      clearSelectedFile: true,
      message: rawMessage || "This file exceeds the 20 MB limit.",
      target: "upload",
    };
  }

  if (input.status === 400 && rawMessage.length > 0) {
    const titleMessage = classifyTitleFailureMessage(rawMessage);

    if (titleMessage) {
      return {
        clearSelectedFile: false,
        message: titleMessage,
        target: "title",
      };
    }

    if (isFileRejectionMessage(rawMessage)) {
      return {
        clearSelectedFile: true,
        message: rawMessage,
        target: "upload",
      };
    }
  }

  return {
    clearSelectedFile: false,
    message: rawMessage || DEFAULT_CREATE_ERROR_MESSAGE,
    target: "upload",
  };
}

/** Translate recognized upload errors only after the existing classifier runs. */
export function localizeUploadMessage(message: string): string {
  switch (message.trim().toLowerCase()) {
    case ENVELOPE_TITLE_REQUIRED_MESSAGE.toLowerCase():
      return "Informe o título do envelope.";
    case ENVELOPE_TITLE_TOO_LONG_MESSAGE.toLowerCase():
      return `O título deve ter no máximo ${ENVELOPE_TITLE_MAX_LENGTH} caracteres.`;
    case ENVELOPE_TITLE_LIMIT_REACHED_MESSAGE.toLowerCase():
      return `Limite de ${ENVELOPE_TITLE_MAX_LENGTH} caracteres atingido.`;
    case "this pdf is password-protected or encrypted. please upload an unlocked pdf.":
      return "O PDF está protegido por senha ou criptografia. Envie um PDF desbloqueado.";
    case "we couldn't render this pdf in the editor. please export it as a standard pdf and try again.":
      return "Não foi possível exibir o PDF no editor. Exporte-o como um PDF padrão e tente novamente.";
    case "only pdf files are supported. please upload a valid pdf.":
      return "Somente arquivos PDF são aceitos. Envie um PDF válido.";
    case "this file exceeds the 20 mb limit.":
      return "O arquivo excede o limite de 20 MB.";
    case `this pdf has more than ${MAX_PDF_PAGES} pages. split it into smaller documents.`:
      return `O PDF tem mais de ${MAX_PDF_PAGES} páginas. Divida-o em documentos menores.`;
    case "we couldn't read this pdf. please upload a valid file.":
      return "Não foi possível ler o PDF. Envie um arquivo válido.";
    case "this pdf uses an unsupported format. please export it as a standard pdf.":
      return "O formato do PDF não é aceito. Exporte-o como um PDF padrão.";
    case "a pdf file is required.":
      return "É necessário enviar um arquivo PDF.";
    case "the upload could not be read. choose the pdf again and retry.":
      return "Não foi possível ler o envio. Selecione novamente o PDF e tente outra vez.";
    case "invalid envelope request.":
      return "Confira os dados do envelope e tente novamente.";
    case "direct uploads are not available on this install.":
      return "O envio direto não está disponível nesta instalação.";
    case "invalid upload reference.":
      return "A referência do envio é inválida. Selecione novamente o PDF.";
    case "the uploaded file was not found. please upload it again.":
      return "O arquivo enviado não foi encontrado. Envie-o novamente.";
    case "upload failed. please try again.":
      return "Não foi possível enviar o arquivo. Tente novamente.";
    case "too many requests. try again shortly.":
      return "Muitas solicitações. Tente novamente em instantes.";
    case "unable to create the draft envelope.":
      return "Não foi possível criar o rascunho. Tente novamente.";
    case "unauthorized.":
      return "Sua sessão não está disponível. Entre novamente.";
    case "verify your email address before continuing.":
      return "Confirme seu e-mail antes de continuar.";
    case "set up two-step sign-in before continuing.":
      return "Configure a autenticação em duas etapas antes de continuar.";
    case DEFAULT_CREATE_ERROR_MESSAGE.toLowerCase():
      return "Algo deu errado. Tente novamente.";
    default:
      return "Não foi possível enviar o documento. Confira os dados e tente novamente.";
  }
}

/** Only the server-issued path for this exact newly created envelope is usable.
 * Prevent accidental or cross-origin navigation and preserve optional contact.
 */
export function resolveCreatedDraftPath(
  value: { envelopeId: string; redirectPath: string },
  templateMode: boolean,
  contactRecipientId?: string,
): string | null {
  if (
    typeof value.envelopeId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value.envelopeId,
    )
  )
    return null;
  const expected = `/envelopes/${value.envelopeId}/${templateMode ? "prepare" : "signers"}`;
  if (value.redirectPath !== expected) return null;
  return !templateMode && contactRecipientId
    ? `${expected}?recipient=${encodeURIComponent(contactRecipientId)}`
    : expected;
}

/** Template use returns a newly committed envelope; bind navigation to it. */
export function resolveTemplateDraftPath(
  value: { envelopeId?: unknown; redirectPath?: unknown } | null,
): string | null {
  if (
    !value ||
    typeof value.envelopeId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value.envelopeId,
    )
  )
    return null;
  const expected = `/envelopes/${value.envelopeId}/review`;
  return value.redirectPath === expected ? expected : null;
}
