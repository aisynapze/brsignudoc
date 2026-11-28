import assert from "node:assert/strict";
import test from "node:test";

import { envelopeTitleSchema } from "./schemas/common.ts";
import {
  getPdfImportErrorMessage,
  type PdfImportFailureCode,
} from "./services/document-import.ts";
import {
  classifyEnvelopeCreateFailure,
  resolveCreatedDraftPath,
  resolveTemplateDraftPath,
  ENVELOPE_TITLE_MAX_LENGTH,
  ENVELOPE_TITLE_REQUIRED_MESSAGE,
  ENVELOPE_TITLE_TOO_LONG_MESSAGE,
  getEnvelopeTitleLengthError,
  localizeUploadMessage,
  suggestEnvelopeTitle,
  validateEnvelopeTitle,
} from "./upload-validation.ts";

test("envelope title validation enforces the 160-character trimmed limit (issue #210)", () => {
  const exactLimitTitle = "A".repeat(ENVELOPE_TITLE_MAX_LENGTH);
  const overLimitTitle = "A".repeat(ENVELOPE_TITLE_MAX_LENGTH + 1);

  assert.equal(getEnvelopeTitleLengthError(""), null);
  assert.equal(getEnvelopeTitleLengthError(exactLimitTitle), null);
  assert.equal(getEnvelopeTitleLengthError(`  ${exactLimitTitle}  `), null);
  assert.equal(
    getEnvelopeTitleLengthError(overLimitTitle),
    ENVELOPE_TITLE_TOO_LONG_MESSAGE,
  );
  assert.equal(
    getEnvelopeTitleLengthError(`  ${overLimitTitle}  `),
    ENVELOPE_TITLE_TOO_LONG_MESSAGE,
  );

  assert.equal(validateEnvelopeTitle(""), ENVELOPE_TITLE_REQUIRED_MESSAGE);
  assert.equal(validateEnvelopeTitle("   "), ENVELOPE_TITLE_REQUIRED_MESSAGE);
  assert.equal(validateEnvelopeTitle("NDA"), null);
  assert.equal(validateEnvelopeTitle(exactLimitTitle), null);
  assert.equal(validateEnvelopeTitle(` ${exactLimitTitle} `), null);
  assert.equal(
    validateEnvelopeTitle(overLimitTitle),
    ENVELOPE_TITLE_TOO_LONG_MESSAGE,
  );
});

test("suggested titles from long PDF filenames stay within 160 well-formed characters", () => {
  assert.equal(
    suggestEnvelopeTitle("nda-client-bravo-2026.pdf"),
    "NDA - Client Bravo",
  );
  assert.equal(
    suggestEnvelopeTitle("master_service-agreement2026.pdf"),
    "master service agreement2026",
  );

  const longSuggestion = suggestEnvelopeTitle(`${"a".repeat(185)}.pdf`);

  assert.equal(longSuggestion.length, ENVELOPE_TITLE_MAX_LENGTH);
  assert.equal(envelopeTitleSchema.safeParse(longSuggestion).success, true);

  // An emoji sitting across the 160-code-unit boundary is dropped whole rather
  // than split into a lone surrogate.
  const emojiBoundary = suggestEnvelopeTitle(`${"a".repeat(159)}📄rest.pdf`);

  assert.equal(emojiBoundary, "a".repeat(159));
  assert.equal(emojiBoundary.isWellFormed(), true);
  assert.equal(envelopeTitleSchema.safeParse(emojiBoundary).success, true);
});

test("HTTP 400 title validation errors keep the selected PDF and normalize Zod text", () => {
  const tooLongParse = envelopeTitleSchema.safeParse(
    "A".repeat(ENVELOPE_TITLE_MAX_LENGTH + 1),
  );

  assert.equal(tooLongParse.success, false);
  assert.deepEqual(
    classifyEnvelopeCreateFailure({
      error: tooLongParse.error.issues[0]?.message,
      status: 400,
    }),
    {
      clearSelectedFile: false,
      message: ENVELOPE_TITLE_TOO_LONG_MESSAGE,
      target: "title",
    },
  );

  const emptyParse = envelopeTitleSchema.safeParse("   ");

  assert.equal(emptyParse.success, false);
  assert.deepEqual(
    classifyEnvelopeCreateFailure({
      error: emptyParse.error.issues[0]?.message,
      status: 400,
    }),
    {
      clearSelectedFile: false,
      message: ENVELOPE_TITLE_REQUIRED_MESSAGE,
      target: "title",
    },
  );

  const missingParse = envelopeTitleSchema.safeParse(null);

  assert.equal(missingParse.success, false);
  assert.deepEqual(
    classifyEnvelopeCreateFailure({
      error: missingParse.error.issues[0]?.message,
      status: 400,
    }),
    {
      clearSelectedFile: false,
      message: ENVELOPE_TITLE_REQUIRED_MESSAGE,
      target: "title",
    },
  );
});

test("HTTP 400/413 PDF defects still clear the invalid selected PDF", () => {
  const fileDefectCodes: readonly PdfImportFailureCode[] = [
    "encrypted_pdf",
    "invalid_type",
    "too_large",
    "too_many_pages",
    "unreadable_pdf",
    "unsupported_variant",
  ];

  for (const code of fileDefectCodes) {
    const message = getPdfImportErrorMessage(code);

    assert.deepEqual(
      classifyEnvelopeCreateFailure({ error: message, status: 400 }),
      {
        clearSelectedFile: true,
        message,
        target: "upload",
      },
      `expected ${code} to clear the selected file`,
    );
  }

  for (const message of [
    "A PDF file is required.",
    "The upload could not be read. Choose the PDF again and retry.",
    "This PDF has no pages. Please upload a valid PDF.",
  ]) {
    assert.deepEqual(
      classifyEnvelopeCreateFailure({ error: message, status: 400 }),
      {
        clearSelectedFile: true,
        message,
        target: "upload",
      },
    );
  }

  assert.deepEqual(
    classifyEnvelopeCreateFailure({
      error: "This file exceeds the 20 MB limit.",
      status: 413,
    }),
    {
      clearSelectedFile: true,
      message: "This file exceeds the 20 MB limit.",
      target: "upload",
    },
  );
});

test("non-file upload, direct-upload, rate-limit, and server errors keep the selected PDF", () => {
  const nonFileFailures = [
    { error: getPdfImportErrorMessage("upload_failed"), status: 400 },
    { error: "Invalid envelope request.", status: 400 },
    { error: "Direct uploads are not available on this install.", status: 400 },
    { error: "Invalid upload reference.", status: 400 },
    {
      error: "The uploaded file was not found. Please upload it again.",
      status: 400,
    },
    { error: "Too many requests. Try again shortly.", status: 429 },
    { error: "Unable to create the draft envelope.", status: 500 },
  ];

  for (const failure of nonFileFailures) {
    assert.deepEqual(classifyEnvelopeCreateFailure(failure), {
      clearSelectedFile: false,
      message: failure.error,
      target: "upload",
    });
  }

  assert.deepEqual(
    classifyEnvelopeCreateFailure({ error: null, status: 400 }),
    {
      clearSelectedFile: false,
      message: "Something went wrong. Please try again.",
      target: "upload",
    },
  );
});

test("Portuguese upload errors preserve classification and selected-file behavior", () => {
  const title = classifyEnvelopeCreateFailure({
    error: "Envelope title must be 160 characters or fewer.",
    status: 400,
  });
  assert.equal(title.target, "title");
  assert.equal(title.clearSelectedFile, false);
  assert.equal(
    localizeUploadMessage(title.message),
    "O título deve ter no máximo 160 caracteres.",
  );
  const locked = classifyEnvelopeCreateFailure({
    error:
      "This PDF is password-protected or encrypted. Please upload an unlocked PDF.",
    status: 400,
  });
  assert.equal(locked.target, "upload");
  assert.equal(locked.clearSelectedFile, true);
  assert.match(localizeUploadMessage(locked.message), /PDF desbloqueado/);
});

test("Portuguese draft transport and authorization errors preserve retryable files", () => {
  for (const [error, status, expected] of [
    [
      "Unable to create the draft envelope.",
      500,
      "Não foi possível criar o rascunho. Tente novamente.",
    ],
    [
      "Too many requests. Try again shortly.",
      429,
      "Muitas solicitações. Tente novamente em instantes.",
    ],
    ["Unauthorized.", 401, "Sua sessão não está disponível. Entre novamente."],
    [
      "Verify your email address before continuing.",
      403,
      "Confirme seu e-mail antes de continuar.",
    ],
  ] as const) {
    const result = classifyEnvelopeCreateFailure({ error, status });
    assert.equal(result.clearSelectedFile, false);
    assert.equal(localizeUploadMessage(result.message), expected);
  }
});

test("draft navigation is bound to the committed envelope and mode", () => {
  const id = "e36df94f-6fe8-41ea-9924-96b0cd1a365a";
  const prepare = `/envelopes/${id}/prepare`;
  const signers = `/envelopes/${id}/signers`;
  assert.equal(
    resolveCreatedDraftPath({ envelopeId: id, redirectPath: prepare }, true),
    prepare,
  );
  assert.equal(
    resolveCreatedDraftPath(
      { envelopeId: id, redirectPath: signers },
      false,
      "a/b",
    ),
    signers + "?recipient=a%2Fb",
  );
  for (const path of [
    "https://example.test",
    "//example.test",
    signers,
    prepare + "?x=1",
    "/envelopes/other/prepare",
  ]) {
    assert.equal(
      resolveCreatedDraftPath({ envelopeId: id, redirectPath: path }, true),
      null,
    );
  }
});

test("template use accepts only its exact committed review path", () => {
  const id = "e36df94f-6fe8-41ea-9924-96b0cd1a365a";
  const path = `/envelopes/${id}/review`;
  assert.equal(
    resolveTemplateDraftPath({ envelopeId: id, redirectPath: path }),
    path,
  );
  assert.equal(
    resolveTemplateDraftPath({
      envelopeId: id,
      redirectPath: "/envelopes/other/review",
    }),
    null,
  );
  assert.equal(resolveTemplateDraftPath({ redirectPath: path }), null);
  assert.equal(resolveTemplateDraftPath(null), null);
});

test("unknown upload errors do not leak raw upstream English", () => {
  assert.equal(
    localizeUploadMessage("Unknown upstream transport detail"),
    "Não foi possível enviar o documento. Confira os dados e tente novamente.",
  );
});
