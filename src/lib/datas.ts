/**
 * Datas do sistema — fonte única de conversão e formatação (F1a).
 *
 * Isomórfico (servidor e navegador) e sem dependências. Em produção o
 * servidor roda em UTC: nada aqui usa o fuso local do processo — getters
 * locais (`getDate`, `new Date(y, m, d)`, `toLocale*` sem `timeZone`) são
 * exatamente o que este módulo substitui.
 *
 * Dois tipos de valor, nunca misturados:
 *
 * DATE-ONLY — um DIA CIVIL (vencimento, pagamento informado, nascimento…).
 *  - Texto técnico: "YYYY-MM-DD" (APIs, `<input type="date">`).
 *  - Gravação nova em coluna DateTime: meio-dia de São Paulo
 *    (`toDateOnlyInstant` → 15:00Z), a mesma convenção de `parseBrazilDate`.
 *    Qualquer fuso de UTC−12 a UTC+8 enxerga o mesmo dia.
 *  - Leitura: o dia civil é o dia UTC do instante gravado (`dateOnlyKey`).
 *    Vale para as três convenções que existem no banco: 15:00Z (meio-dia SP),
 *    03:00Z (meia-noite SP) e o legado 00:00Z (`new Date("YYYY-MM-DD")` ou
 *    meia-noite local de servidor UTC). Aplicar America/Sao_Paulo a um
 *    date-only mostraria o legado 00:00Z no dia ANTERIOR — por isso não se
 *    aplica.
 *
 * DATETIME — um INSTANTE real (audiência, createdAt, envio de e-mail…).
 *  - Exibido sempre em America/Sao_Paulo: "DD/MM/AAAA HH:mm".
 *  - Hora digitada sem fuso ("YYYY-MM-DDTHH:mm", `datetime-local`) é hora de
 *    São Paulo — nunca a do servidor.
 */

export const SAO_PAULO_TIME_ZONE = "America/Sao_Paulo";

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const BR_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const MONTH_KEY_RE = /^(\d{4})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?$/;
/** Data + hora sem fuso: hora de parede (em São Paulo, por convenção). */
const NAIVE_DATETIME_RE =
  /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)$/;
/** Data + hora com fuso explícito (Z ou ±HH:MM): já é um instante. */
const ZONED_DATETIME_RE =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?)(Z|[+-]\d{2}:?\d{2})$/;

type DateInput = Date | string | null | undefined;

const pad2 = (value: number) => String(value).padStart(2, "0");

/** Dia que existe no calendário — sem o rollover silencioso do JavaScript
 * (31/02 não vira 03/03). Anos de 4 dígitos, 1000–9999. */
function isRealDay(year: number, month: number, day: number): boolean {
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1) {
    return false;
  }
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const toDateKey = (year: number, month: number, day: number) =>
  `${year}-${pad2(month)}-${pad2(day)}`;

/** "YYYY-MM-DD" que existe no calendário (2026-02-31 é inválido). Retorna
 * `boolean` (não type guard): uma string que falha aqui ainda é string. */
export function isValidDateKey(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const match = DATE_KEY_RE.exec(value);
  return (
    match !== null &&
    isRealDay(Number(match[1]), Number(match[2]), Number(match[3]))
  );
}

function parseTime(
  value: string,
): { hour: number; minute: number; second: number } | null {
  const match = TIME_RE.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = match[3] ? Number(match[3]) : 0;
  if (hour > 23 || minute > 59 || second > 59) return null;
  return { hour, minute, second };
}

/* ------------------------------- date-only -------------------------------- */

/**
 * Dia civil ("YYYY-MM-DD") de um valor DATE-ONLY, ou `null` se vazio/inválido.
 * - "YYYY-MM-DD": o próprio texto (validado);
 * - texto ISO com hora ("2026-09-30T15:00:00.000Z"): o dia escrito nele —
 *   mesma regra de `parseBrazilDate`, igual ao dia UTC dos DTOs (`toISOString`);
 * - `Date`: o dia UTC do instante (ver topo — cobre 15:00Z, 03:00Z e 00:00Z).
 */
export function dateOnlyKey(value: DateInput): string | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const text = value.trim();
    if (isValidDateKey(text)) return text;
    const prefix = text.slice(0, 10);
    if (
      text.length > 10 &&
      text[10] === "T" &&
      isValidDateKey(prefix) &&
      !Number.isNaN(Date.parse(text))
    ) {
      return prefix;
    }
    return null;
  }
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return null;
  return toDateKey(
    value.getUTCFullYear(),
    value.getUTCMonth() + 1,
    value.getUTCDate(),
  );
}

/** Instante a gravar para um dia civil: 12:00 de São Paulo (= 15:00Z).
 * Aceita "YYYY-MM-DD", texto ISO ou um `Date` date-only (re-ancora no
 * meio-dia). Lança `RangeError` para data inválida — nunca grava
 * `Invalid Date` nem rola 31/02 para março. */
export function toDateOnlyInstant(value: Date | string): Date {
  const key = dateOnlyKey(value);
  if (!key) throw new RangeError(`Data inválida: ${String(value)}`);
  return new Date(`${key}T12:00:00-03:00`);
}

/** Limite inferior (inclusivo) do dia civil `dateKey` numa coluna date-only:
 * meia-noite UTC. `coluna < startOfDateOnlyDay(hoje)` ⇔ o dia civil gravado
 * é anterior a hoje — nas três convenções gravadas (ver topo). */
export function startOfDateOnlyDay(dateKey: string): Date {
  if (!isValidDateKey(dateKey)) {
    throw new RangeError(`Data inválida: ${dateKey}`);
  }
  return new Date(`${dateKey}T00:00:00.000Z`);
}

/** Soma meses a um dia civil, sempre a partir do dia-base original: 31/01 +1
 * = 28/02 (ou 29/02), +2 = 31/03 — o fim de mês de um mês curto nunca vira
 * o novo dia-base. */
export function addMonthsToDateKey(dateKey: string, months: number): string {
  const match = DATE_KEY_RE.exec(dateKey);
  if (!match || !isValidDateKey(dateKey)) {
    throw new RangeError(`Data inválida: ${dateKey}`);
  }
  const day = Number(match[3]);
  const monthIndex = Number(match[1]) * 12 + (Number(match[2]) - 1) + months;
  const year = Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return toDateKey(year, month, Math.min(day, lastDay));
}

/** Dia ("YYYY-MM-DD") de uma CÉLULA de calendário montada no navegador com
 * `new Date(ano, mês, dia)` — usa os componentes LOCAIS de propósito, porque
 * a célula É o dia local clicado. `toISOString().slice(0, 10)` numa célula
 * dessas devolvia o dia anterior para quem está a leste de UTC. */
export function calendarCellDateKey(cell: Date): string {
  return toDateKey(cell.getFullYear(), cell.getMonth() + 1, cell.getDate());
}

/** Soma dias a um dia civil ("YYYY-MM-DD"). */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const start = startOfDateOnlyDay(dateKey);
  start.setUTCDate(start.getUTCDate() + days);
  return start.toISOString().slice(0, 10);
}

/** Dias corridos de `from` até `to` (dias civis; negativo se `to` < `from`). */
export function diffDaysBetweenDateKeys(from: string, to: string): number {
  return Math.round(
    (startOfDateOnlyDay(to).getTime() - startOfDateOnlyDay(from).getTime()) /
      86_400_000,
  );
}

/** Último dia civil do mês de `dateKey`: 2028-02-10 → 2028-02-29. */
export function endOfMonthDateKey(dateKey: string): string {
  const match = DATE_KEY_RE.exec(dateKey);
  if (!match || !isValidDateKey(dateKey)) {
    throw new RangeError(`Data inválida: ${dateKey}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  return toDateKey(
    year,
    month,
    new Date(Date.UTC(year, month, 0)).getUTCDate(),
  );
}

/** Semana ISO-8601 de um dia civil: "YYYY-Www" com o ANO-SEMANA ISO (não o
 * ano civil) — 2027-01-01 (sexta) é "2026-W53"; 2024-12-30 é "2025-W01".
 * Semana começa na segunda; a 1ª semana é a que contém a primeira quinta. */
export function isoWeekKey(dateKey: string): string {
  const date = startOfDateOnlyDay(dateKey);
  const weekday = date.getUTCDay() || 7; // segunda = 1 … domingo = 7
  // A quinta-feira da mesma semana decide o ano-semana ISO.
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const isoYear = date.getUTCFullYear();
  const firstDay = Date.UTC(isoYear, 0, 1);
  const week = Math.floor((date.getTime() - firstDay) / 86_400_000 / 7) + 1;
  return `${isoYear}-W${pad2(week)}`;
}

/**
 * Filtro de período de uma coluna DATE-ONLY: dias civis `from`…`to`
 * (inclusivos) → `{ gte: from 00:00Z, lt: (to + 1 dia) 00:00Z }`.
 *
 * Pega o MESMO dia civil em todas as convenções gravadas no banco — 00:00Z
 * (legado de servidor UTC / `new Date("YYYY-MM-DD")`), 03:00Z (meia-noite
 * de SP), 12:00Z (seed de demonstração) e 15:00Z (atual). A faixa em
 * meia-noite de SP (`saoPauloDateRange`) deixava o legado 00:00Z do dia 1º
 * no mês ANTERIOR. Nunca usar para timestamp (createdAt…): esse é por SP.
 * Datas inválidas/ausentes ficam de fora do filtro, como antes.
 */
export function dateOnlyRange(
  from?: string,
  to?: string,
): { gte?: Date; lt?: Date } {
  return {
    ...(from && isValidDateKey(from) ? { gte: startOfDateOnlyDay(from) } : {}),
    ...(to && isValidDateKey(to)
      ? { lt: startOfDateOnlyDay(addDaysToDateKey(to, 1)) }
      : {}),
  };
}

/* -------------------------------- datetime -------------------------------- */

interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const saoPauloParts = new Intl.DateTimeFormat("en-US", {
  timeZone: SAO_PAULO_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Hora de parede em São Paulo de um instante. */
function wallTimeInSaoPaulo(instant: Date): WallTime {
  const parts = saoPauloParts.formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? NaN);
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
}

/** Dia civil em São Paulo de um INSTANTE ("hoje" do escritório). */
export function saoPauloDateKey(instant: Date = new Date()): string {
  const wall = wallTimeInSaoPaulo(instant);
  return toDateKey(wall.year, wall.month, wall.day);
}

/** Um vencimento DATE-ONLY (prazo, tarefa, título) já passou? Só quando o
 * dia civil dele é anterior a HOJE em São Paulo — vence hoje nunca está
 * vencido, nem às 23:59. Comparar o instante gravado (`dueDate < agora`)
 * marcava atraso ao meio-dia do próprio vencimento. Sem data → `false`. */
export function isPastDateOnly(
  value: DateInput,
  now: Date = new Date(),
): boolean {
  const key = dateOnlyKey(value);
  return key !== null && key < saoPauloDateKey(now);
}

/** Deslocamento de São Paulo (ms) num instante — pela tabela de fusos, não um
 * -03:00 fixo: datas antigas com horário de verão continuam corretas. */
function saoPauloOffsetMs(instantMs: number): number {
  const wall = wallTimeInSaoPaulo(new Date(instantMs));
  const wallAsUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
  return wallAsUtc - Math.floor(instantMs / 1000) * 1000;
}

/**
 * Data civil + hora de São Paulo → instante.
 * `("2026-09-30", "14:30")` → 2026-09-30T17:30:00.000Z.
 * Lança `RangeError` para data ou hora inválida.
 */
export function saoPauloDateTimeToInstant(date: string, time: string): Date {
  const dateMatch = DATE_KEY_RE.exec(date);
  const clock = parseTime(time);
  if (!dateMatch || !isValidDateKey(date) || !clock) {
    throw new RangeError(`Data/hora inválida: ${date} ${time}`);
  }
  const wallMs = Date.UTC(
    Number(dateMatch[1]),
    Number(dateMatch[2]) - 1,
    Number(dateMatch[3]),
    clock.hour,
    clock.minute,
    clock.second,
  );
  // Duas passadas: o deslocamento é o do instante resultante, não o do
  // "relógio de parede lido como UTC" (difere perto de troca de horário).
  const guess = wallMs - saoPauloOffsetMs(wallMs);
  return new Date(wallMs - saoPauloOffsetMs(guess));
}

/**
 * Texto de data/hora vindo de API/formulário → instante, ou `null`.
 * - sem fuso ("2026-09-30T14:30", `datetime-local`): hora de São Paulo;
 * - com fuso ("…Z", "…-03:00"): o próprio instante.
 * Datas inexistentes (31/02) e horas fora do relógio são rejeitadas.
 */
export function parseDateTimeInput(value: string): Date | null {
  const text = value.trim();
  const naive = NAIVE_DATETIME_RE.exec(text);
  if (naive) {
    if (!isValidDateKey(naive[1]) || !parseTime(naive[2])) return null;
    return saoPauloDateTimeToInstant(naive[1], naive[2]);
  }
  const zoned = ZONED_DATETIME_RE.exec(text);
  if (zoned) {
    if (!isValidDateKey(zoned[1]) || !parseTime(zoned[2])) return null;
    const instant = new Date(text);
    return Number.isNaN(instant.getTime()) ? null : instant;
  }
  return null;
}

function toInstant(value: DateInput): Date | null {
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value !== "string") return null;
  return parseDateTimeInput(value);
}

/* -------------------------------- exibição -------------------------------- */

/** Dia civil (date-only) em DD/MM/AAAA. "2026-09-30" → "30/09/2026".
 * Para a DATA de um instante, use `formatDateBR(saoPauloDateKey(instante))`. */
export function formatDateBR(value: DateInput, fallback = "—"): string {
  const key = dateOnlyKey(value);
  if (!key) return fallback;
  const [year, month, day] = key.split("-");
  return `${day}/${month}/${year}`;
}

/** Só a HORA de um instante em São Paulo: "14:30" (24 h). Para listas já
 * agrupadas por dia (Agenda). */
export function formatTimeBR(value: DateInput, fallback = "—"): string {
  const instant = toInstant(value);
  if (!instant) return fallback;
  const wall = wallTimeInSaoPaulo(instant);
  return `${pad2(wall.hour)}:${pad2(wall.minute)}`;
}

const longDateFormats = {
  withYear: new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }),
  withoutYear: new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }),
};

/** Dia civil POR EXTENSO para texto narrativo (cabeçalhos da Agenda,
 * confirmações): "quarta-feira, 30 de setembro de 2026". Tabelas, cards e
 * formulários usam `formatDateBR`. Recebe um date-only; para a data de um
 * instante, passe `saoPauloDateKey(instante)`. */
export function formatLongDateBR(
  value: DateInput,
  { year = true }: { year?: boolean } = {},
  fallback = "—",
): string {
  const key = dateOnlyKey(value);
  if (!key) return fallback;
  // Meio-dia UTC do dia civil, formatado em UTC: nenhum fuso muda o dia.
  const noon = new Date(`${key}T12:00:00.000Z`);
  return (year ? longDateFormats.withYear : longDateFormats.withoutYear).format(
    noon,
  );
}

/** Só a DATA de um INSTANTE (createdAt, lastLoginAt…), no dia civil de São
 * Paulo: "DD/MM/AAAA". Não use `formatDateBR` num instante — ele lê o dia
 * UTC (regra de date-only) e um cadastro feito às 22:00 de SP apareceria
 * com o dia seguinte. */
export function formatInstantDateBR(value: DateInput, fallback = "—"): string {
  // Um dia civil puro ("YYYY-MM-DD") não é instante: o dia é ele mesmo.
  if (typeof value === "string" && isValidDateKey(value.trim())) {
    return formatDateBR(value);
  }
  const instant = toInstant(value);
  return instant ? formatDateBR(saoPauloDateKey(instant)) : fallback;
}

/** Instante em São Paulo: "DD/MM/AAAA HH:mm" (sem vírgula nem segundos).
 * 2026-10-01T02:59:00Z → "30/09/2026 23:59". */
export function formatDateTimeBR(value: DateInput, fallback = "—"): string {
  const instant = toInstant(value);
  if (!instant) return fallback;
  const wall = wallTimeInSaoPaulo(instant);
  return (
    `${pad2(wall.day)}/${pad2(wall.month)}/${wall.year} ` +
    `${pad2(wall.hour)}:${pad2(wall.minute)}`
  );
}

/** Mês/ano ("09/2026") de uma competência: `{ year, month }`, "YYYY-MM",
 * ou um date-only ("YYYY-MM-DD", texto ISO, `Date`). */
export function formatMonthYearBR(
  value: DateInput | { year: number; month: number },
  fallback = "—",
): string {
  if (value != null && typeof value === "object" && !(value instanceof Date)) {
    const { year, month } = value;
    return Number.isInteger(year) &&
      Number.isInteger(month) &&
      isRealDay(year, month, 1)
      ? `${pad2(month)}/${year}`
      : fallback;
  }
  if (typeof value === "string") {
    const monthMatch = MONTH_KEY_RE.exec(value.trim());
    if (monthMatch) {
      const year = Number(monthMatch[1]);
      const month = Number(monthMatch[2]);
      return isRealDay(year, month, 1) ? `${monthMatch[2]}/${year}` : fallback;
    }
  }
  const key = dateOnlyKey(value);
  if (!key) return fallback;
  const [year, month] = key.split("-");
  return `${month}/${year}`;
}

/* --------------------------------- entrada -------------------------------- */

/** "DD/MM/AAAA" digitado → "YYYY-MM-DD", ou `null` se incompleto/inválido.
 * 31/02/2026 e 29/02/2027 são rejeitados; 29/02/2028 é aceito. */
export function parseDateInput(value: string): string | null {
  const match = BR_DATE_RE.exec(value.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  return isRealDay(year, month, day) ? toDateKey(year, month, day) : null;
}

export type DateTypingState = "empty" | "incomplete" | "invalid" | "valid";

export interface DateTyping {
  /** O que o campo mostra: sempre DD/MM/AAAA (parcial enquanto digita). */
  text: string;
  /** Valor técnico: "YYYY-MM-DD" quando `valid`, senão "". */
  value: string;
  state: DateTypingState;
}

/**
 * Interpreta o que foi digitado ou COLADO num campo de data brasileiro
 * (base do `BrDateInput`): só dígitos contam e a máscara DD/MM/AAAA é
 * aplicada — "30092026", "30/09/2026" e "30.09.2026" viram "30/09/2026".
 * Colar o formato técnico "2026-09-30" também funciona. Datas que não
 * existem (31/02, 29/02 fora de bissexto) ficam `invalid`, nunca roladas.
 */
export function readDateTyping(raw: string): DateTyping {
  const iso = DATE_KEY_RE.exec(raw.trim());
  const digits = iso
    ? `${iso[3]}${iso[2]}${iso[1]}`
    : raw.replace(/\D/g, "").slice(0, 8);
  const text =
    digits.length <= 2
      ? digits
      : digits.length <= 4
        ? `${digits.slice(0, 2)}/${digits.slice(2)}`
        : `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  if (digits.length === 0) return { text: "", value: "", state: "empty" };
  if (digits.length < 8) return { text, value: "", state: "incomplete" };
  const value = parseDateInput(text);
  return value
    ? { text, value, state: "valid" }
    : { text, value: "", state: "invalid" };
}
