import QRCode from "qrcode";
import type {
  WhatsAppChat,
  WhatsAppConnectionStatus,
  WhatsAppMessage,
  WhatsAppStatus,
} from "./types";

/** Mesmo critério de services/wpp-gateway/src/session-id.ts. */
const TENANT_SESSION_ID = /^[a-z0-9][a-z0-9_-]{2,40}$/;
const CHAT_JID = /^[0-9]+@(s\.whatsapp\.net|g\.us|lid)$/;
const MESSAGE_ID = /^[A-Za-z0-9]{6,64}$/;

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

export function assertMessageId(id: string): string {
  if (!MESSAGE_ID.test(id)) {
    throw new GatewayError(400, "Mensagem inválida.");
  }
  return id;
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
  ackStatus?: number;
  viewOnce?: boolean;
  mimetype?: string;
  fileName?: string;
}

function toMessage(
  message: RawMessage,
  fallbackText?: string,
): WhatsAppMessage {
  return {
    id: message.id,
    chatId: message.chatId,
    fromMe: Boolean(message.fromMe),
    timestamp: message.timestamp ?? Math.floor(Date.now() / 1000),
    text: message.text ?? fallbackText ?? "",
    type: message.type ?? "text",
    ...(message.senderName ? { senderName: message.senderName } : {}),
    ...(typeof message.ackStatus === "number"
      ? { ackStatus: message.ackStatus }
      : {}),
    ...(message.viewOnce ? { viewOnce: true } : {}),
    ...(message.mimetype ? { mimetype: message.mimetype } : {}),
    ...(message.fileName ? { fileName: message.fileName } : {}),
  };
}

/** Leitura dinâmica: o build de produção não pode gravar o token vazio na imagem. */
function readEnv(name: string): string {
  return process.env[name] ?? "";
}

function gatewayConfig(): { base: string; token: string } {
  const token = readEnv("WPP_GATEWAY_TOKEN");
  const base = (readEnv("WPP_GATEWAY_URL") || "http://127.0.0.1:8080").replace(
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
  return (body.messages ?? []).map((message) => toMessage(message));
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
  return toMessage(
    {
      ...body.message,
      fromMe: true,
      senderName: body.message.senderName ?? sender.userName,
    },
    text,
  );
}

async function gwBuffer(
  path: string,
  init: RequestInit & { headers: Record<string, string> },
): Promise<Response> {
  const { base, token } = gatewayConfig();
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...init,
      headers: { "x-gateway-token": token, ...init.headers },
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
      /* corpo binário */
    }
    throw new GatewayError(
      response.status,
      publicGatewayMessage(response.status, body.error ?? "", token),
      body.errorCode,
    );
  }
  return response;
}

export async function sendMedia(
  tenantId: string,
  jid: string,
  file: { buffer: Buffer; mimetype: string; fileName?: string },
  options: { caption?: string; viewOnce?: boolean },
): Promise<WhatsAppMessage> {
  const id = assertTenantSession(tenantId);
  const chat = assertChatJid(jid);
  const headers: Record<string, string> = {
    "content-type": "application/octet-stream",
    "x-wa-jid": encodeURIComponent(chat),
    "x-wa-mime": encodeURIComponent(
      file.mimetype || "application/octet-stream",
    ),
  };
  if (file.fileName)
    headers["x-wa-filename"] = encodeURIComponent(file.fileName);
  if (options.caption)
    headers["x-wa-caption"] = encodeURIComponent(options.caption);
  if (options.viewOnce) headers["x-wa-view-once"] = "1";
  const response = await gwBuffer(`/sessions/${id}/send-media`, {
    method: "POST",
    headers,
    body: new Uint8Array(file.buffer),
  });
  const body = (await response.json()) as { message: RawMessage };
  return toMessage(body.message, options.caption);
}

export async function sendVoice(
  tenantId: string,
  jid: string,
  audio: Buffer,
): Promise<WhatsAppMessage> {
  const id = assertTenantSession(tenantId);
  const chat = assertChatJid(jid);
  const response = await gwBuffer(`/sessions/${id}/send-voice`, {
    method: "POST",
    headers: {
      "content-type": "application/octet-stream",
      "x-wa-jid": encodeURIComponent(chat),
    },
    body: new Uint8Array(audio),
  });
  const body = (await response.json()) as { message: RawMessage };
  return toMessage(body.message);
}

export async function forwardMessage(
  tenantId: string,
  messageId: string,
  toJid: string,
): Promise<WhatsAppMessage> {
  const id = assertTenantSession(tenantId);
  const mid = assertMessageId(messageId);
  const chat = assertChatJid(toJid);
  const body = await gwJson<{ message: RawMessage }>(
    `/sessions/${id}/forward`,
    {
      method: "POST",
      body: JSON.stringify({ mid, toJid: chat }),
    },
  );
  return toMessage(body.message);
}

export async function downloadMedia(
  tenantId: string,
  messageId: string,
): Promise<{ buffer: ArrayBuffer; mimetype: string; fileName?: string }> {
  const id = assertTenantSession(tenantId);
  const mid = assertMessageId(messageId);
  const response = await gwBuffer(
    `/sessions/${id}/media?mid=${encodeURIComponent(mid)}`,
    { method: "GET", headers: {} },
  );
  const disposition = response.headers.get("content-disposition") ?? "";
  const name = disposition.match(/filename\*=UTF-8''([^;]+)/)?.[1];
  return {
    buffer: await response.arrayBuffer(),
    mimetype:
      response.headers.get("content-type") || "application/octet-stream",
    ...(name ? { fileName: decodeURIComponent(name) } : {}),
  };
}
