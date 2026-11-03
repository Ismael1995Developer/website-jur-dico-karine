import QRCode from "qrcode";
import type {
  WhatsAppChat,
  WhatsAppConnectionStatus,
  WhatsAppMessage,
  WhatsAppStatus,
} from "./types";

const TENANT_SESSION_ID = /^c[a-z0-9]{20,32}$/;
const CHAT_JID = /^[0-9]+@(s\.whatsapp\.net|g\.us|lid)$/;

export class GatewayError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "GatewayError";
    this.status = status;
    this.code = code;
  }
}

/** Mensagem que pode ir ao navegador. Nunca devolve o token do gateway. */
export function publicGatewayMessage(
  status: number,
  message: string,
  token: string,
): string {
  if (status === 401 || status === 503 || !message) {
    return "WhatsApp indisponível no momento.";
  }
  if (token && message.includes(token)) {
    return "Falha ao falar com o WhatsApp.";
  }
  return message;
}

export function assertTenantSession(tenantId: string): string {
  if (!TENANT_SESSION_ID.test(tenantId)) {
    throw new GatewayError(400, "Escritório sem sessão de WhatsApp.");
  }
  return tenantId;
}

export function assertChatJid(jid: string): string {
  if (!CHAT_JID.test(jid)) {
    throw new GatewayError(400, "Conversa inválida.");
  }
  return jid;
}

interface RawState {
  status: WhatsAppConnectionStatus;
  phone?: string;
  qr?: string;
  error?: { code?: string; message: string; retryable?: boolean };
}

interface RawChat {
  id: string;
  name?: string;
  unread?: number;
  timestamp?: number;
  lastText?: string;
  lastFromMe?: boolean;
  isGroup?: boolean;
  archived?: boolean;
}

interface RawMessage {
  id: string;
  chatId: string;
  fromMe?: boolean;
  timestamp?: number;
  text?: string;
  type?: string;
  senderName?: string;
}

function gatewayConfig(): { base: string; token: string } {
  const token = process.env.WPP_GATEWAY_TOKEN ?? "";
  const base = (process.env.WPP_GATEWAY_URL ?? "http://127.0.0.1:8080").replace(
    /\/$/,
    "",
  );
  if (!token) {
    throw new GatewayError(503, "WhatsApp indisponível no momento.");
  }
  return { base, token };
}

async function gwJson<T>(path: string, init?: RequestInit): Promise<T> {
  const { base, token } = gatewayConfig();
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        "x-gateway-token": token,
        ...(init?.body ? { "content-type": "application/json" } : {}),
        ...init?.headers,
      },
      cache: "no-store",
    });
  } catch {
    throw new GatewayError(503, "WhatsApp indisponível no momento.");
  }
  if (!response.ok) {
    let body: { error?: string; errorCode?: string } = {};
    try {
      body = (await response.json()) as { error?: string; errorCode?: string };
    } catch {
      /* corpo não-JSON */
    }
    throw new GatewayError(
      response.status,
      publicGatewayMessage(response.status, body.error ?? "", token),
      body.errorCode,
    );
  }
  return (await response.json()) as T;
}

async function present(state: RawState): Promise<WhatsAppStatus> {
  const status: WhatsAppStatus = {
    status: state.status,
    ...(state.phone ? { phone: state.phone } : {}),
    ...(state.error?.message
      ? {
          error: {
            code: state.error.code,
            message: state.error.message,
            retryable: state.error.retryable,
          },
        }
      : {}),
  };
  if (state.qr) {
    status.qrDataUrl = await QRCode.toDataURL(state.qr, {
      margin: 1,
      width: 280,
      errorCorrectionLevel: "M",
    });
  }
  return status;
}

export async function getStatus(tenantId: string): Promise<WhatsAppStatus> {
  const id = assertTenantSession(tenantId);
  const body = await gwJson<{ state: RawState }>(`/sessions/${id}/status`);
  return present(body.state);
}

export async function startSession(tenantId: string): Promise<WhatsAppStatus> {
  const id = assertTenantSession(tenantId);
  const body = await gwJson<{ state: RawState }>(`/sessions/${id}/start`, {
    method: "POST",
  });
  return present(body.state);
}

export async function resetSession(tenantId: string): Promise<WhatsAppStatus> {
  const id = assertTenantSession(tenantId);
  const body = await gwJson<{ state: RawState }>(`/sessions/${id}/reset`, {
    method: "POST",
  });
  return present(body.state);
}

export async function logoutSession(tenantId: string): Promise<{ ok: true }> {
  const id = assertTenantSession(tenantId);
  await gwJson(`/sessions/${id}/logout`, { method: "POST" });
  return { ok: true };
}

export async function listChats(tenantId: string): Promise<WhatsAppChat[]> {
  const id = assertTenantSession(tenantId);
  const body = await gwJson<{ chats: RawChat[] }>(`/sessions/${id}/chats`);
  return (body.chats ?? [])
    .filter((chat) => !chat.archived && CHAT_JID.test(chat.id))
    .map((chat) => ({
      id: chat.id,
      name: chat.name?.trim() || chat.id.split("@")[0] || "Conversa",
      unread: chat.unread ?? 0,
      timestamp: chat.timestamp ?? 0,
      lastText: chat.lastText ?? "",
      lastFromMe: Boolean(chat.lastFromMe),
      isGroup: Boolean(chat.isGroup),
    }))
    .sort((a, b) => b.timestamp - a.timestamp);
}

export async function listMessages(
  tenantId: string,
  jid: string,
  limit = 50,
): Promise<WhatsAppMessage[]> {
  const id = assertTenantSession(tenantId);
  const chat = assertChatJid(jid);
  const size = Math.min(100, Math.max(1, limit));
  const body = await gwJson<{ messages: RawMessage[] }>(
    `/sessions/${id}/messages?jid=${encodeURIComponent(chat)}&limit=${size}`,
  );
  return (body.messages ?? []).map((message) => ({
    id: message.id,
    chatId: message.chatId,
    fromMe: Boolean(message.fromMe),
    timestamp: message.timestamp ?? 0,
    text: message.text ?? "",
    type: message.type ?? "other",
    ...(message.senderName ? { senderName: message.senderName } : {}),
  }));
}

export async function markRead(tenantId: string, jid: string): Promise<void> {
  const id = assertTenantSession(tenantId);
  const chat = assertChatJid(jid);
  await gwJson(`/sessions/${id}/read`, {
    method: "POST",
    body: JSON.stringify({ jid: chat }),
  });
}

export async function sendText(
  tenantId: string,
  jid: string,
  text: string,
  sender: { userId: string; userName: string },
): Promise<WhatsAppMessage> {
  const id = assertTenantSession(tenantId);
  const chat = assertChatJid(jid);
  const body = await gwJson<{ message: RawMessage }>(`/sessions/${id}/send`, {
    method: "POST",
    body: JSON.stringify({
      jid: chat,
      text,
      sender: { ...sender, type: "agent" },
    }),
  });
  const message = body.message;
  return {
    id: message.id,
    chatId: message.chatId,
    fromMe: true,
    timestamp: message.timestamp ?? Math.floor(Date.now() / 1000),
    text: message.text ?? text,
    type: message.type ?? "text",
    senderName: message.senderName ?? sender.userName,
  };
}
