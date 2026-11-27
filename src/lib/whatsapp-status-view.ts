export type WhatsAppStatus = "accepted" | "sent" | "delivered" | "read" | "failed" | "unknown";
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
