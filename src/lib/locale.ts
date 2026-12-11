// The default for human-facing application content; never an API identifier.
export const DEFAULT_LOCALE = "pt-BR";

export const BR_ENVELOPE_STATUS_LABELS = {
  completed: "Concluído",
  declined: "Recusado",
  draft: "Rascunho",
  sent: "Enviado",
  voided: "Cancelado",
} as const;

const utcDate = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
  dateStyle: "short",
  timeZone: "UTC",
});
const utcTimestamp = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "UTC",
});
const numberFormatter = new Intl.NumberFormat(DEFAULT_LOCALE);

// These are display-only helpers. Preserve UTC and stored Unix seconds.
export function formatBrUtcDate(timestamp: number): string {
  return utcDate.format(new Date(timestamp * 1000));
}

export function formatBrUtcTimestamp(timestamp: number): string {
  return `${utcTimestamp.format(new Date(timestamp * 1000))} UTC`;
}

export function formatBrCount(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${numberFormatter.format(count)} ${count === 1 ? singular : plural}`;
}

// Display labels for the existing four-step sender workflow.
export const BR_ENVELOPE_STEPS = [
  "Enviar",
  "Signatários",
  "Inserir campos",
  "Revisar",
];

/** Display-only reminder label; API intervals remain numeric or null. */
export function formatBrReminderInterval(days: number | null): string {
  if (days === null) return "Desativados";
  if (days === 1) return "Todos os dias";
  if (days === 7) return "Toda semana";
  return `A cada ${days} dias`;
}

const signingDateFormatter = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
  year: "numeric",
});

/** Signing dates follow the signer's calendar day at the submitted offset. */
export function formatSigningDate(
  timestamp: number,
  timezoneOffsetMinutes: number,
): string {
  return signingDateFormatter.format(
    new Date(timestamp * 1000 - timezoneOffsetMinutes * 60_000),
  );
}
