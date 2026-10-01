/**
 * Integração com o Google Agenda (Calendar) via REST (sem dependências).
 * OAuth2 "offline" (refresh token) + criação de eventos. Credenciais e token
 * ficam em `Setting`. Ativa quando o admin configura Client ID/Secret e conclui
 * o "Conectar".
 */

import { env } from "@/config/env";
import { getJwtSecret } from "@/lib/jwt-secret";
import { getSettings, setSetting } from "./settings";
import { encryptSecret, decryptSecret } from "./crypto";
import jwt from "jsonwebtoken";

export const GOOGLE_KEYS = {
  clientId: "google_client_id",
  clientSecret: "google_client_secret",
  calendarId: "google_calendar_id",
  refreshToken: "google_refresh_token",
  lastSyncedAt: "google_last_synced_at",
  lastSyncError: "google_last_sync_error",
} as const;

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const GOOGLE_OAUTH_STATE_MAX_AGE = 60 * 10; // 10 minutos
const TIME_ZONE = "America/Sao_Paulo";

interface GoogleOAuthState {
  purpose: "google_calendar_oauth";
  userId: number;
  role: string;
}

export interface GoogleCalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string | null;
  /** Evento de dia inteiro (start/end vieram como `date`, sem hora). */
  allDay: boolean;
  location: string | null;
  description: string | null;
  /** Link do Google Meet (hangoutLink ou conferenceData). */
  meetLink: string | null;
  /** Tipo do evento no Google (default | outOfOffice | focusTime | ...). */
  eventType: string | null;
  htmlLink: string | null;
  /** E-mail do organizador — usado para tentar relacionar a um usuário interno. */
  organizerEmail: string | null;
}

/** URI de callback (registrar no Google Cloud Console). */
export function redirectUri(): string {
  return `${env.SITE_URL.replace(/\/$/, "")}/api/painel/integracoes/google/callback`;
}

export interface GoogleStatus {
  configured: boolean; // client id/secret salvos
  connected: boolean; // refresh token presente
  calendarId: string;
  /** Resultado da última leitura de eventos (getUpcomingGoogleEvents). */
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}

export async function getGoogleStatus(): Promise<GoogleStatus> {
  const s = await getSettings([
    GOOGLE_KEYS.clientId,
    GOOGLE_KEYS.clientSecret,
    GOOGLE_KEYS.refreshToken,
    GOOGLE_KEYS.calendarId,
    GOOGLE_KEYS.lastSyncedAt,
    GOOGLE_KEYS.lastSyncError,
  ]);
  return {
    configured: Boolean(s[GOOGLE_KEYS.clientId] && s[GOOGLE_KEYS.clientSecret]),
    connected: Boolean(s[GOOGLE_KEYS.refreshToken]),
    calendarId: s[GOOGLE_KEYS.calendarId] || "primary",
    lastSyncedAt: s[GOOGLE_KEYS.lastSyncedAt] || null,
    lastSyncError: s[GOOGLE_KEYS.lastSyncError] || null,
  };
}

/** Registra o resultado da última leitura de eventos do Google (best-effort). */
async function recordReadSync(error: string | null): Promise<void> {
  try {
    await setSetting(GOOGLE_KEYS.lastSyncedAt, new Date().toISOString());
    await setSetting(GOOGLE_KEYS.lastSyncError, error ?? "");
  } catch {
    // Nunca deixa o registro de status derrubar a leitura em si.
  }
}

/** URL de consentimento do Google (com acesso offline p/ refresh token). */
export function signGoogleOAuthState(user: {
  id: number;
  role: string;
}): string {
  return jwt.sign(
    {
      purpose: "google_calendar_oauth",
      userId: user.id,
      role: user.role,
    } satisfies GoogleOAuthState,
    getJwtSecret(),
    { expiresIn: GOOGLE_OAUTH_STATE_MAX_AGE },
  );
}

export function verifyGoogleOAuthState(state: string | null): boolean {
  if (!state) return false;
  // Fora do try, mesmo motivo de verifyToken em auth.ts: JWT_SECRET ausente
  // deve estourar alto, não virar silenciosamente "state inválido".
  const secret = getJwtSecret();
  try {
    const payload = jwt.verify(state, secret) as Partial<GoogleOAuthState>;
    return (
      payload.purpose === "google_calendar_oauth" && payload.role === "ADMIN"
    );
  } catch {
    return false;
  }
}

export async function buildAuthUrl(state?: string): Promise<string | null> {
  const s = await getSettings([GOOGLE_KEYS.clientId]);
  const clientId = s[GOOGLE_KEYS.clientId];
  if (!clientId) return null;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: "consent",
  });
  if (state) params.set("state", state);
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Troca o `code` por tokens e persiste o refresh token. */
export async function exchangeCode(code: string): Promise<boolean> {
  const s = await getSettings([GOOGLE_KEYS.clientId, GOOGLE_KEYS.clientSecret]);
  const clientId = s[GOOGLE_KEYS.clientId];
  const clientSecret = s[GOOGLE_KEYS.clientSecret]
    ? decryptSecret(s[GOOGLE_KEYS.clientSecret])
    : null;
  if (!clientId || !clientSecret) return false;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { refresh_token?: string };
  if (!data.refresh_token) return false;
  await setSetting(GOOGLE_KEYS.refreshToken, encryptSecret(data.refresh_token));
  return true;
}

/** Obtém um access token novo a partir do refresh token salvo. */
async function getAccessToken(): Promise<string | null> {
  const s = await getSettings([
    GOOGLE_KEYS.clientId,
    GOOGLE_KEYS.clientSecret,
    GOOGLE_KEYS.refreshToken,
  ]);
  if (
    !s[GOOGLE_KEYS.clientId] ||
    !s[GOOGLE_KEYS.clientSecret] ||
    !s[GOOGLE_KEYS.refreshToken]
  ) {
    return null;
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: s[GOOGLE_KEYS.clientId],
      client_secret: decryptSecret(s[GOOGLE_KEYS.clientSecret]),
      refresh_token: decryptSecret(s[GOOGLE_KEYS.refreshToken]),
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string };
  return data.access_token ?? null;
}

interface GoogleEventsPage {
  items?: Array<{
    id?: string;
    summary?: string;
    description?: string;
    eventType?: string;
    hangoutLink?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
    location?: string;
    htmlLink?: string;
    organizer?: { email?: string };
    conferenceData?: {
      entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
    };
  }>;
  nextPageToken?: string;
}

function mapGoogleEvent(
  event: NonNullable<GoogleEventsPage["items"]>[number],
): GoogleCalendarEvent | null {
  const start = event.start?.dateTime ?? event.start?.date;
  if (!event.id || !start) return null;
  const allDay = Boolean(event.start?.date && !event.start?.dateTime);
  const video = event.conferenceData?.entryPoints?.find(
    (e) => e.entryPointType === "video",
  );
  return {
    id: event.id,
    title: event.summary || "Evento sem título",
    start,
    end: event.end?.dateTime ?? event.end?.date ?? null,
    allDay,
    location: event.location ?? null,
    description: event.description ?? null,
    meetLink: event.hangoutLink ?? video?.uri ?? null,
    eventType: event.eventType ?? null,
    htmlLink: event.htmlLink ?? null,
    organizerEmail: event.organizer?.email ?? null,
  };
}

// Teto de segurança para não entrar em loop indefinido num calendário com
// milhares de eventos futuros; 10 páginas de 250 já cobre um volume alto.
const MAX_PAGES = 10;
const PAGE_SIZE = "250";

export async function getUpcomingGoogleEvents(): Promise<
  GoogleCalendarEvent[]
> {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    await recordReadSync("Google Agenda não conectado.");
    return [];
  }

  const { calendarId } = await getGoogleStatus();
  const events: GoogleCalendarEvent[] = [];
  let pageToken: string | undefined;

  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const params = new URLSearchParams({
        singleEvents: "true",
        orderBy: "startTime",
        timeMin: new Date().toISOString(),
        maxResults: PAGE_SIZE,
        ...(pageToken ? { pageToken } : {}),
      });

      const res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
          calendarId,
        )}/events?${params}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      if (!res.ok) {
        await recordReadSync(
          `Falha ao ler eventos do Google (HTTP ${res.status}).`,
        );
        return events;
      }

      const data = (await res.json()) as GoogleEventsPage;
      for (const item of data.items ?? []) {
        const mapped = mapGoogleEvent(item);
        if (mapped) events.push(mapped);
      }

      if (!data.nextPageToken) break;
      pageToken = data.nextPageToken;
    }
    await recordReadSync(null);
    return events;
  } catch (err) {
    await recordReadSync(
      err instanceof Error ? err.message : "Falha ao ler eventos do Google.",
    );
    return events;
  }
}

/** True se o Google Agenda está conectado (há refresh token válido). */
export async function isGoogleConnected(): Promise<boolean> {
  return (await getAccessToken()) !== null;
}

export interface CalendarEventInput {
  summary: string;
  description?: string | null;
  location?: string | null;
  start: Date;
  /** Fim; se omitido em evento com hora, assume início + 1h. */
  end?: Date | null;
  /** Dia inteiro (prazo). Usa datas YYYY-MM-DD em vez de horário. */
  allDay?: boolean;
  /** Gera um link do Google Meet (apenas na criação de eventos com hora). */
  createMeet?: boolean;
}

/** Data YYYY-MM-DD no fuso de São Paulo (evita deslocar o dia por UTC). */
function ymdInSaoPaulo(d: Date): string {
  // eslint-disable-next-line no-restricted-syntax -- técnico: data YYYY-MM-DD de evento de dia inteiro enviada à API do Google, não é data exibida.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Soma dias a uma data YYYY-MM-DD (fim exclusivo de evento all-day no Google). */
function addDaysToYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function buildEventBody(input: CalendarEventInput) {
  const base = {
    summary: input.summary,
    description: input.description ?? undefined,
    location: input.location ?? undefined,
  };
  if (input.allDay) {
    const startYmd = ymdInSaoPaulo(input.start);
    // No Google, o `end.date` de um evento de dia inteiro é EXCLUSIVO.
    return {
      ...base,
      start: { date: startYmd },
      end: { date: addDaysToYmd(startYmd, 1) },
    };
  }
  const end = input.end ?? new Date(input.start.getTime() + 3600_000);
  return {
    ...base,
    start: { dateTime: input.start.toISOString(), timeZone: TIME_ZONE },
    end: { dateTime: end.toISOString(), timeZone: TIME_ZONE },
  };
}

/**
 * Cria ou atualiza um evento no Google Agenda. Se `existingEventId` for
 * informado, faz PATCH (atualiza sem duplicar); se o evento sumiu (404/410),
 * recria. Retorna o id do evento, ou `null` se não conectado / falha.
 */
export async function upsertCalendarEvent(
  input: CalendarEventInput,
  existingEventId?: string | null,
): Promise<string | null> {
  const accessToken = await getAccessToken();
  if (!accessToken) return null;

  const { calendarId } = await getGoogleStatus();
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
  const baseUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
    calendarId,
  )}/events`;
  const body = JSON.stringify(buildEventBody(input));

  let res: Response;
  if (existingEventId) {
    res = await fetch(`${baseUrl}/${encodeURIComponent(existingEventId)}`, {
      method: "PATCH",
      headers,
      body,
    });
    // Evento removido no Google → recria do zero.
    if (res.status === 404 || res.status === 410) {
      res = await fetch(baseUrl, { method: "POST", headers, body });
    }
  } else {
    res = await fetch(baseUrl, { method: "POST", headers, body });
  }

  if (!res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { id?: string };
  return data.id ?? existingEventId ?? null;
}

/**
 * Cria um evento avulso (não vinculado a processo/agendamento) direto no Google
 * Agenda. Suporta gerar link do Meet. Retorna id + meetLink, ou null se não
 * conectado / falha.
 */
export async function createStandaloneEvent(
  input: CalendarEventInput,
): Promise<{ id: string; meetLink: string | null } | null> {
  const accessToken = await getAccessToken();
  if (!accessToken) return null;

  const { calendarId } = await getGoogleStatus();
  const wantMeet = Boolean(input.createMeet) && !input.allDay;
  const body: Record<string, unknown> = buildEventBody(input);
  if (wantMeet) {
    body.conferenceData = {
      createRequest: {
        requestId: `meet-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }

  const url =
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId,
    )}/events` + (wantMeet ? "?conferenceDataVersion=1" : "");

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) return null;

  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    hangoutLink?: string;
    conferenceData?: {
      entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
    };
  };
  if (!data.id) return null;
  const video = data.conferenceData?.entryPoints?.find(
    (e) => e.entryPointType === "video",
  );
  return { id: data.id, meetLink: data.hangoutLink ?? video?.uri ?? null };
}

/** Remove um evento do Google Agenda. Trata 404/410 como sucesso (já sumiu). */
export async function deleteCalendarEvent(eventId: string): Promise<boolean> {
  const accessToken = await getAccessToken();
  if (!accessToken) return false;

  const { calendarId } = await getGoogleStatus();
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId,
    )}/events/${encodeURIComponent(eventId)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } },
  );
  return res.ok || res.status === 404 || res.status === 410;
}
