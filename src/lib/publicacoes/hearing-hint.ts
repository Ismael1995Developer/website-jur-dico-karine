/**
 * Data/hora SUGERIDAS de audiência a partir do texto de uma publicação —
 * função pura. Só pré-preenche o formulário de audiência do processo; quem
 * grava é a pessoa, depois de conferir. Prazos NUNCA são calculados daqui.
 *
 * Uma data perto de "audiência" só conta se parecer o AGENDAMENTO: vem logo
 * depois de "para o dia", "no dia", "designada para"… ou é seguida de um
 * horário ("às 10h00"). Isso evita pegar outras datas do texto (ex.: "manifestação
 * anexada em 08/10/2026", visto em publicação real). Sem pista: null.
 */

import { normalizeForMatch } from "./text";

export interface HearingHint {
  date: string; // YYYY-MM-DD
  time: string | null; // HH:mm
}

const DATE_RE = /(\d{2})\/(\d{2})\/(\d{4})/g;
const TIME_RE =
  /^\s*(?:,\s*)?(?:as|a\s+partir\s+das|pelas)\s*(\d{1,2})\s*(?:h|:)\s*(\d{2})?/;
/** Pista de agendamento imediatamente antes da data. */
const CUE_RE =
  /(?:para\s+o\s+dia|no\s+dia|do\s+dia|para\s+o\s+proximo\s+dia|(?:designad|redesignad|marcad|agendad|remarcad)[ao]s?\s+(?:para\s+)?(?:o\s+dia\s+)?|para|dia)\s*$/;

export function extractHearingHint(text: string): HearingHint | null {
  const normalized = normalizeForMatch(text);
  let from = normalized.indexOf("audiencia");
  while (from >= 0) {
    const window = normalized.slice(from, from + 200);
    for (const match of window.matchAll(DATE_RE)) {
      const [, dd, mm, yyyy] = match;
      const day = Number(dd);
      const month = Number(mm);
      if (day < 1 || day > 31 || month < 1 || month > 12) continue;
      const index = match.index ?? 0;
      const before = window.slice(Math.max(0, index - 40), index);
      const after = window.slice(
        index + match[0].length,
        index + match[0].length + 30,
      );
      const time = TIME_RE.exec(after);
      if (!CUE_RE.test(before) && !time) continue;
      const hour = time ? Number(time[1]) : null;
      const minute = time?.[2] ? Number(time[2]) : 0;
      return {
        date: `${yyyy}-${mm}-${dd}`,
        time:
          hour !== null && hour <= 23 && minute <= 59
            ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
            : null,
      };
    }
    from = normalized.indexOf("audiencia", from + 1);
  }
  return null;
}
