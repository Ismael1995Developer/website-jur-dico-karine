import type { ParticipationType } from "./types";

/** Rótulos (PT-BR) dos tipos de participação de advogado parceiro —
 * compartilhados entre a tela do processo e a do acordo (que só exibe a
 * participação herdada). */
export const PARTICIPATION_LABELS: Record<ParticipationType, string> = {
  percentual_contratual: "Percentual sobre honorários contratuais",
  percentual_sucumbencia: "Percentual sobre sucumbência",
  percentual_ambos: "Percentual sobre ambos",
  fixo: "Valor fixo",
};
