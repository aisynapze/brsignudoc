// Contacts in words, for the address book and the signers step. No
// database here, so the browser can use it too (see contacts.ts).

export type ContactStatusMix = {
  completed: number;
  declined: number;
  draft: number;
  /** Voided, or past its deadline before everyone signed. */
  ended: number;
  waiting: number;
};

const DAY = 24 * 60 * 60;

/** "hoje", "ontem", "3 dias atrás", "2 weeks ago", "5 months ago". */
export function describeAgo(timestamp: number, now: number): string {
  const days = Math.floor(Math.max(0, now - timestamp) / DAY);

  if (days === 0) {
    return "hoje";
  }

  if (days === 1) {
    return "ontem";
  }

  if (days < 14) {
    return `${String(days)} dias atrás`;
  }

  if (days < 60) {
    return `há ${String(Math.floor(days / 7))} semanas`;
  }

  if (days < 365 * 2) {
    return `há ${String(Math.floor(days / 30))} ${Math.floor(days / 30) === 1 ? "mês" : "meses"}`;
  }

  return `há ${String(Math.floor(days / 365))} anos`;
}

/** "3 documents · last sent 2 dias atrás", or "1 document · not sent yet". */
export function describeContactActivity(
  contact: { documentCount: number; lastSentAt: number | null },
  now: number,
): string {
  const documents = `${String(contact.documentCount)} ${contact.documentCount === 1 ? "documento" : "documentos"}`;
  const sent =
    contact.lastSentAt === null
      ? "ainda não enviado"
      : `último envio: ${describeAgo(contact.lastSentAt, now)}`;

  return `${documents} · ${sent}`;
}

/** "2 completed, 1 waiting": the mix in words, busiest first; empty for none. */
export function describeStatusMix(mix: ContactStatusMix): string {
  const parts: [number, string][] = [
    [mix.completed, mix.completed === 1 ? "concluído" : "concluídos"],
    [mix.waiting, "em andamento"],
    [mix.declined, mix.declined === 1 ? "recusado" : "recusados"],
    [mix.ended, mix.ended === 1 ? "encerrado" : "encerrados"],
    [mix.draft, mix.draft === 1 ? "rascunho" : "rascunhos"],
  ];

  return parts
    .filter(([count]) => count > 0)
    .map(([count, word]) => `${String(count)} ${word}`)
    .join(", ");
}
