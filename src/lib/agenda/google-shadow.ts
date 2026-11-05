/**
 * "Sombra" local (AgendaEvent, origin=GOOGLE) de eventos nativos do Google
 * Agenda — permite anexar categoria/responsável/lembretes a um evento que o
 * sistema não criou. Título/horário/local são sempre atualizados a partir do
 * Google (fonte de verdade para eventos que não pertencem ao sistema);
 * status/prioridade/responsável/participantes/observações são geridos aqui
 * dentro e nunca sobrescritos pelo sync. A categoria só é reclassificada
 * automaticamente enquanto `categorySource` for AUTO — uma correção manual
 * (`categorySource=MANUAL`) nunca é sobrescrita num resync futuro.
 *
 * O SYNC (leitura) nunca dispara notificação (evita disparo em massa na
 * importação inicial de um histórico grande do Google) e nunca empurra nada
 * de volta para o Google. Já as ações explícitas de um usuário sobre uma
 * sombra valem lá também (decisão de 05/11/2026): editar atualiza o evento
 * no Google (com o título sem prefixo de categoria), cancelar remove o
 * evento do Google e excluir apaga o evento do Google.
 */

import { prisma } from "@/lib/prisma";
import type { GoogleCalendarEvent } from "@/lib/integracoes/google";
import { classifyGoogleEvent } from "./classify-google-event";
import { agendaEventInclude } from "./repository-shared";
import { cancelReminders } from "./reminder-repository";

/** Marca de uma sombra cujo evento sumiu do Google (apagado lá). */
export const SHADOW_REMOVED_STATUS = "REMOVIDO_NO_GOOGLE";

export interface ExistingShadow {
  id: number;
  googleEventId: string | null;
  categorySource: string;
  category: string;
  // Campos espelhados do Google — usados para pular a escrita quando nada
  // mudou (opcionais: os testes antigos montam só o necessário).
  title?: string;
  description?: string | null;
  start?: Date;
  end?: Date | null;
  allDay?: boolean;
  location?: string | null;
  modality?: string | null;
  googleCalendarId?: string | null;
  status?: string;
  syncStatus?: string | null;
}

/**
 * Decide a categoria/origem da classificação numa sombra nova ou existente.
 * Função pura (sem I/O) — isolada só para poder testar a regra "categoria
 * manual nunca é sobrescrita num resync" sem precisar de banco de dados.
 */
export function resolveShadowCategory(
  event: { title: string; description: string | null },
  existing: ExistingShadow | undefined,
): { category: string; categorySource: "AUTO" | "MANUAL" } {
  if (existing?.categorySource === "MANUAL") {
    return { category: existing.category, categorySource: "MANUAL" };
  }
  return {
    category: classifyGoogleEvent({
      title: event.title,
      description: event.description,
    }),
    categorySource: "AUTO",
  };
}

/**
 * Google devolve `dateTime` (com timezone embutido, ex. "...-03:00") para
 * eventos com hora, ou `date` ("YYYY-MM-DD", SEM timezone) para eventos de
 * dia inteiro. `new Date("YYYY-MM-DD")` trata isso como MEIA-NOITE UTC (regra
 * do JS para o formato "date-only" do ISO 8601) — num fuso negativo como o do
 * Brasil (UTC-3), meia-noite UTC já é o dia ANTERIOR às 21h local. Resultado
 * real (achado em produção): todo evento de dia inteiro importado do Google
 * aparecia um dia antes do que estava marcado no Google Agenda.
 *
 * Ancorar ao meio-dia local em vez de meia-noite evita a fronteira de dia
 * nos dois sentidos, o mesmo padrão já usado para eventos de dia inteiro
 * criados pelo próprio sistema (`combineDateTime` em
 * `agenda-event-repository.ts`/`google-sync.ts`).
 */
export function parseGoogleDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00-03:00`);
  }
  return new Date(value);
}

/**
 * Fim de uma sombra. No Google o `end.date` de um evento de DIA INTEIRO é
 * exclusivo (o dia seguinte ao último): um evento só do dia 18 chega com
 * end "…-19". Gravado direto, a Agenda mostrava o evento ocupando dois dias.
 * Aqui vira o último dia (inclusivo); evento de um dia só fica sem fim, como
 * os de dia inteiro criados no próprio sistema.
 */
export function googleShadowEnd(event: {
  start: string;
  end: string | null;
  allDay: boolean;
}): Date | null {
  if (!event.end) return null;
  if (!event.allDay || !/^\d{4}-\d{2}-\d{2}$/.test(event.end)) {
    return parseGoogleDate(event.end);
  }
  const last = new Date(`${event.end}T00:00:00Z`);
  last.setUTCDate(last.getUTCDate() - 1);
  const lastYmd = last.toISOString().slice(0, 10);
  return lastYmd > event.start.slice(0, 10) ? parseGoogleDate(lastYmd) : null;
}

/** Campos que o sync espelha do Google numa sombra. */
function mirroredFields(event: GoogleCalendarEvent, calendarId: string) {
  return {
    title: event.title,
    description: event.description,
    start: parseGoogleDate(event.start),
    end: googleShadowEnd(event),
    allDay: event.allDay,
    location: event.location,
    modality: event.meetLink ? ("online" as const) : null,
    googleCalendarId: calendarId,
  };
}

const sameTime = (a: Date | null | undefined, b: Date | null) =>
  (a?.getTime() ?? null) === (b?.getTime() ?? null);

/**
 * A sombra precisa ser regravada? Antes TODA abertura da Agenda fazia um
 * UPDATE por evento futuro do Google (centenas de escritas por visita, todas
 * em paralelo, disputando o pool de conexões) mesmo sem nada ter mudado.
 */
export function shadowNeedsUpdate(
  event: GoogleCalendarEvent,
  calendarId: string,
  existing: ExistingShadow,
): boolean {
  const next = mirroredFields(event, calendarId);
  const { category, categorySource } = resolveShadowCategory(event, existing);
  return !(
    existing.title === next.title &&
    (existing.description ?? null) === (next.description ?? null) &&
    sameTime(existing.start, next.start) &&
    sameTime(existing.end, next.end) &&
    existing.allDay === next.allDay &&
    (existing.location ?? null) === (next.location ?? null) &&
    (existing.modality ?? null) === next.modality &&
    existing.googleCalendarId === next.googleCalendarId &&
    existing.category === category &&
    existing.categorySource === categorySource &&
    existing.syncStatus !== SHADOW_REMOVED_STATUS
  );
}

/**
 * Sombras cujo evento foi APAGADO no Google: saem da Agenda (status
 * CANCELADO, lembretes cancelados). Antes ficavam para sempre — o fallback
 * "mostrar a sombra quando o Google não devolve o evento" não distinguia
 * falha de leitura de evento apagado. Só chamar com leitura completa.
 */
export async function markShadowsRemovedInGoogle(
  ids: number[],
  reason: "apagado" | "duplicado" = "apagado",
): Promise<void> {
  if (ids.length === 0) return;
  await prisma.agendaEvent.updateMany({
    where: { id: { in: ids } },
    data: {
      status: "CANCELADO",
      syncStatus: reason === "apagado" ? SHADOW_REMOVED_STATUS : "DUPLICADO",
      syncError:
        reason === "apagado"
          ? "Evento apagado no Google Agenda."
          : "Cópia de um evento publicado pelo próprio sistema (prazo, audiência ou agendamento).",
      lastSyncedAt: new Date(),
    },
  });
  for (const id of ids) await cancelReminders("agendaEvent", id);
}

/** Tenta relacionar o organizador do evento a um usuário ativo pelo e-mail. */
async function matchResponsibleByEmail(
  email: string | null,
): Promise<number | null> {
  if (!email) return null;
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, active: true },
    select: { id: true },
  });
  return user?.id ?? null;
}

/** Cria ou atualiza a linha-sombra de um evento externo do Google. */
export async function upsertGoogleShadow(
  event: GoogleCalendarEvent,
  calendarId: string,
  existing: ExistingShadow | undefined,
) {
  const { category, categorySource } = resolveShadowCategory(event, existing);

  const sharedData = {
    ...mirroredFields(event, calendarId),
    category,
    categorySource,
    lastSyncedAt: new Date(),
    syncStatus: "OK",
    syncError: null,
  };

  if (existing) {
    return prisma.agendaEvent.update({
      where: { id: existing.id },
      data: {
        ...sharedData,
        // O evento tinha sumido do Google e voltou (restaurado da lixeira,
        // agenda trocada e destrocada): volta a aparecer.
        ...(existing.syncStatus === SHADOW_REMOVED_STATUS
          ? { status: "A_FAZER" }
          : {}),
      },
      include: agendaEventInclude,
    });
  }

  const responsibleId = await matchResponsibleByEmail(event.organizerEmail);
  return prisma.agendaEvent.create({
    data: {
      ...sharedData,
      origin: "GOOGLE",
      status: "A_FAZER",
      priority: "normal",
      googleEventId: event.id,
      responsibleId,
    },
    include: agendaEventInclude,
  });
}
