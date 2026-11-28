export type WhatsAppStatus =
  "accepted" | "sent" | "delivered" | "read" | "failed" | "unknown";
export type WhatsAppStatusView = {
  signerId: string;
  status: WhatsAppStatus;
  attemptedAt: number;
  sentAt: number | null;
  deliveredAt: number | null;
  readAt: number | null;
  failedAt: number | null;
};
export const WHATSAPP_STATUS_LABELS: Record<WhatsAppStatus, string> = {
  accepted: "Aceito pelo WhatsApp",
  sent: "Enviado",
  delivered: "Entregue",
  read: "Lido",
  failed: "Falha no envio",
  unknown: "Status desconhecido",
};

export type WhatsAppInvitationPurpose =
  "initial" | "next_step" | "correction" | "manual_reminder";
export const WHATSAPP_PURPOSE_LABELS: Record<
  WhatsAppInvitationPurpose,
  string
> = {
  initial: "Convite inicial",
  next_step: "Convite da próxima etapa",
  correction: "Convite após correção",
  manual_reminder: "Lembrete manual",
};
export type WhatsAppHistoryAttempt = WhatsAppStatusView & {
  purpose: WhatsAppInvitationPurpose;
  finalized: boolean;
};
export type WhatsAppRecipientHistory = {
  signerId: string;
  attempts: WhatsAppHistoryAttempt[];
  hasMore: boolean;
};
export const WHATSAPP_HISTORY_LIMIT = 10;
