import { formatTimeBR, saoPauloDateKey } from "@/lib/datas";

/**
 * Horário de atendimento do escritório: fonte única para o texto exibido no
 * site (rodapé, contato, cidades, agendamento), o JSON-LD (OPENING_HOURS em
 * data/escritorio.ts) e os horários oferecidos no agendamento online.
 *
 * Seg. a qui., 9h às 18h; sex., 9h às 17h; intervalo das 12h às 14h.
 */

/** Texto curto, para rodapé e cartões. */
export const HORARIO_TEXTO = "Seg. a qui., 9h às 18h · Sex., 9h às 17h";

/** Texto corrido, para frases ("Atendemos de ..."). */
export const HORARIO_TEXTO_LONGO =
  "segunda a quinta, das 9h às 18h, e sexta, das 9h às 17h";

const MANHA = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30"];
const TARDE_SEG_QUI = [
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
  "17:30",
];
const TARDE_SEX = ["14:00", "14:30", "15:00", "15:30", "16:00", "16:30"];

/** Todos os horários que podem ser oferecidos em algum dia útil. */
export const HORARIOS_AGENDAMENTO = [...MANHA, ...TARDE_SEG_QUI];

/** Antecedência mínima para um horário do próprio dia (minutos). */
const ANTECEDENCIA_MINUTOS = 60;

/** Dia da semana (0 = domingo) de uma data civil AAAA-MM-DD, sem depender do fuso do processo. */
export function diaDaSemana(dateKey: string): number {
  const [ano, mes, dia] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia, 12)).getUTCDay();
}

/** Data (AAAA-MM-DD) e hora (HH:MM) atuais em São Paulo. */
export function agoraEmSaoPaulo(agora: Date = new Date()): {
  dateKey: string;
  hora: string;
} {
  return { dateKey: saoPauloDateKey(agora), hora: formatTimeBR(agora) };
}

function somarMinutos(hora: string, minutos: number): string {
  const [h, m] = hora.split(":").map(Number);
  const total = Math.min(h * 60 + m + minutos, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Horários oferecidos numa data (AAAA-MM-DD), conforme o dia da semana.
 * Fim de semana: nenhum. Para hoje, só os que começam daqui a pelo menos
 * uma hora (horário de São Paulo).
 */
export function horariosDoDia(dateKey: string, agora: Date = new Date()) {
  const dow = diaDaSemana(dateKey);
  if (dow === 0 || dow === 6) return [];
  const doDia =
    dow === 5 ? [...MANHA, ...TARDE_SEX] : [...MANHA, ...TARDE_SEG_QUI];

  const hoje = agoraEmSaoPaulo(agora);
  if (dateKey !== hoje.dateKey) return doDia;
  const limite = somarMinutos(hoje.hora, ANTECEDENCIA_MINUTOS);
  return doDia.filter((h) => h >= limite);
}
