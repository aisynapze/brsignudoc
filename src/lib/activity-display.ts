import type { ActivityItem, ActivityKind } from "./activity.ts";

export const activityLabels: Record<ActivityKind | "all", string> = {
  all: "Todas",
  sent: "Envios",
  viewed: "Visualizações",
  signed: "Assinaturas",
  approved: "Aprovações",
  rejected: "Rejeições",
  completed: "Conclusões",
  declined: "Recusas",
  reminded: "Lembretes",
  voided: "Cancelamentos",
  expired: "Expirações",
};

export function activitySentence(item: ActivityItem): string {
  const person = item.actorName ?? item.actorEmail ?? "Um participante";
  const title = item.envelopeTitle;
  switch (item.kind) {
    case "sent":
      return item.actorName || item.actorEmail
        ? `Envio de ${title} para ${person}`
        : `${title} foi enviado`;
    case "viewed":
      return `${person} abriu ${title}`;
    case "signed":
      return `${person} assinou ${title}`;
    case "approved":
      return `${person} aprovou ${title}`;
    case "rejected":
      return `${person} rejeitou ${title}`;
    case "declined":
      return `${person} recusou ${title}`;
    case "completed":
      return `${title} foi concluído`;
    case "voided":
      return `${title} foi cancelado`;
    case "expired":
      return `${title} atingiu o prazo de assinatura`;
    case "reminded":
      return `${item.automatic ? "Lembrete automático" : "Lembrete manual"} para ${person} sobre ${title}`;
  }
}

export function activityDay(timestamp: number, zone: string): string {
  return new Intl.DateTimeFormat("sv-SE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: zone,
  }).format(new Date(timestamp * 1000));
}

export function activityDayLabel(timestamp: number, zone: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: zone,
  }).format(new Date(timestamp * 1000));
}
