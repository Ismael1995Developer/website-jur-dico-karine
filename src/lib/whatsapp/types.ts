export type WhatsAppConnectionStatus =
  | "disconnected"
  | "connecting"
  | "qr_ready"
  | "connected"
  | "error"
  | "resetting";

export interface WhatsAppStatus {
  status: WhatsAppConnectionStatus;
  phone?: string;
  /** PNG em data URL. A string bruta do QR não sai do servidor. */
  qrDataUrl?: string;
  error?: { code?: string; message: string; retryable?: boolean };
}

export interface WhatsAppChat {
  id: string;
  name: string;
  unread: number;
  /** Epoch em segundos. */
  timestamp: number;
  lastText: string;
  lastFromMe: boolean;
  isGroup: boolean;
}

export interface WhatsAppMessage {
  id: string;
  chatId: string;
  fromMe: boolean;
  timestamp: number;
  text: string;
  type: string;
  senderName?: string;
  /** 2 enviada, 3 entregue, 4+ visto. */
  ackStatus?: number;
  viewOnce?: boolean;
  mimetype?: string;
  fileName?: string;
}

export interface WhatsAppQuickReply {
  id: number;
  title: string;
  text: string;
}
