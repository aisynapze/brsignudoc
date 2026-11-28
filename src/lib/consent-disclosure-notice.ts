// The notice an administrator agrees to before their own words replace the
// standard disclosure signers read. Kept apart from
// electronic-records-disclosure.ts, which runs only on the server, so the
// Organization form can show the same words.

/**
 * The notice an administrator must agree to before saving their own words
 * in place of the standard disclosure. The Organization form shows these
 * words, and the site audit trail keeps the version with each agreement, so
 * change the version whenever the words change.
 */
export const CUSTOM_DISCLOSURE_NOTICE_VERSION = "2026-11-28-pt-BR";

export const CUSTOM_DISCLOSURE_NOTICE = {
  title: "Antes de alterar o texto de aceite dos signatários",
  paragraphs: [
    {
      lead: null,
      text: "O texto padrão legado, apresentado em português para novos envios, trata de requisitos da lei norte-americana E-SIGN: alternativa em papel, cópias, retirada do aceite e requisitos de equipamento. Alterar essas informações pode comprometer a adequação do processo às normas aplicáveis. O texto legado não é uma política brasileira aprovada.",
    },
    {
      lead: "Atenção:",
      text: "O software não oferece aconselhamento jurídico nem garante a validade de qualquer texto. Antes de utilizá-lo, solicite revisão jurídica considerando a organização, os documentos e os signatários.",
    },
  ],
  agree: "Concordo",
} as const;

/** Shown under the disclosure box in Settings, before anything is saved. */
export const CUSTOM_DISCLOSURE_LEGAL_NOTE =
  "O texto padrão e as minutas não substituem orientação jurídica. Solicite revisão antes de utilizá-los.";

/**
 * A disclosure tidied the way it is stored: the same line endings and the
 * ends trimmed. Empty means there is none.
 */
export function tidyDisclosureText(text: string | null | undefined): string {
  return (text ?? "").replace(/\r\n?/g, "\n").trim();
}
