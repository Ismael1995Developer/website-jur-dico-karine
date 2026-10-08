/**
 * Participação de advogados parceiros aplicada aos honorários de UMA parcela
 * de acordo — função pura, sem banco.
 *
 * A regra de participação vive no PROCESSO (`ProcessPartnerLawyer`), nunca no
 * acordo: o acordo apenas herda o percentual do processo ao qual está
 * vinculado (Processo -> Parceiro -> % -> Acordo -> Parcelas -> Financeiro).
 * Por isso aqui não existe nenhum campo novo de percentual — só a aplicação
 * do que já está cadastrado.
 *
 * O que é participação do parceiro NÃO é receita do escritório: entra como
 * dedução da receita bruta (`officeNetRevenueAmount`), do mesmo jeito que o
 * repasse ao cliente já era tratado (ClientCaseReceipt).
 *
 * LIMITE DELIBERADO — participação do tipo `fixo` não é deduzida aqui.
 * Um valor fixo é do PROCESSO inteiro, não de cada parcela, e ratear esse
 * valor entre as parcelas exigiria uma regra de rateio que o sistema não
 * tem. Continua como sempre foi: lançamento de repasse manual no Financeiro
 * (ver `createPartnerPayout`).
 */

export interface PartnerParticipationLike {
  participationType: string;
  /** 0-100. Decimal do Prisma já convertido, ou null. */
  percentage: number | null;
  includeSuccumbency: boolean;
}

const CONTRACTUAL_TYPES = new Set([
  "percentual_contratual",
  "percentual_ambos",
]);
const SUCCUMBENCY_TYPES = new Set([
  "percentual_sucumbencia",
  "percentual_ambos",
]);

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/** Soma dos percentuais que incidem sobre os honorários CONTRATUAIS, com
 * teto de 100% (a validação de cadastro já impede passar disso — o teto
 * aqui é defesa para dados legados/importados). */
export function contractualPartnerPercent(
  partners: PartnerParticipationLike[],
): number {
  return clampPercent(
    partners.reduce(
      (sum, partner) =>
        CONTRACTUAL_TYPES.has(partner.participationType)
          ? sum + (partner.percentage ?? 0)
          : sum,
      0,
    ),
  );
}

/** Soma dos percentuais que incidem sobre a SUCUMBÊNCIA. Só entra quem tem
 * regra explícita para isso: tipo `percentual_sucumbencia`/`percentual_ambos`,
 * ou `percentual_contratual` com `includeSuccumbency` marcado no cadastro.
 * Sucumbência nunca é rateada por suposição (ver seção 12 da tarefa). */
export function succumbencyPartnerPercent(
  partners: PartnerParticipationLike[],
): number {
  return clampPercent(
    partners.reduce((sum, partner) => {
      const explicit = SUCCUMBENCY_TYPES.has(partner.participationType);
      const optedIn =
        partner.participationType === "percentual_contratual" &&
        partner.includeSuccumbency;
      return explicit || optedIn ? sum + (partner.percentage ?? 0) : sum;
    }, 0),
  );
}

/** Participação total dos parceiros sobre os honorários de uma parcela.
 * `feeAmount` = honorários contratuais; `succumbencyFeeAmount` = sucumbência.
 * O restante da parcela (repasse ao cliente) nunca entra nesta conta. */
export function partnerShareOnInstallment(
  feeAmount: number,
  succumbencyFeeAmount: number,
  partners: PartnerParticipationLike[],
): number {
  if (partners.length === 0) return 0;
  const contractual = feeAmount * (contractualPartnerPercent(partners) / 100);
  const succumbency =
    succumbencyFeeAmount * (succumbencyPartnerPercent(partners) / 100);
  return contractual + succumbency;
}

/** Parte de cada parceiro (mesma ordem de `partners`) na participação total
 * de `partnerShareOnInstallment` — para relatórios por advogado. A
 * elegibilidade e o teto de 100% vêm das MESMAS funções de percentual
 * (aplicadas a cada parceiro sozinho e ao conjunto): se a soma passar de
 * 100% (dado legado), cada parte é reduzida na mesma proporção, e a soma das
 * partes continua igual à participação total. */
export function partnerSharesOnInstallment(
  feeAmount: number,
  succumbencyFeeAmount: number,
  partners: PartnerParticipationLike[],
): number[] {
  const scaledShares = (
    base: number,
    percentOf: (list: PartnerParticipationLike[]) => number,
  ) => {
    const own = partners.map((partner) => percentOf([partner]));
    const sum = own.reduce((total, value) => total + value, 0);
    const capped = percentOf(partners);
    return own.map((value) =>
      sum === 0 ? 0 : base * (capped / 100) * (value / sum),
    );
  };
  const contractual = scaledShares(feeAmount, contractualPartnerPercent);
  const succumbency = scaledShares(
    succumbencyFeeAmount,
    succumbencyPartnerPercent,
  );
  return partners.map((_, index) => contractual[index] + succumbency[index]);
}

/** Quanto ainda falta repassar a UM parceiro numa parcela: a parte dele
 * sobre o que já foi RECEBIDO (`receivedFraction`, 0–1 — parcial conta na
 * proporção) menos o que já foi repassado. Nunca negativo; centavos. */
export function partnerDueOnInstallment(params: {
  feeAmount: number;
  succumbencyFeeAmount: number;
  partners: PartnerParticipationLike[];
  partnerIndex: number;
  receivedFraction: number;
  alreadyPaid: number;
}): number {
  const shares = partnerSharesOnInstallment(
    params.feeAmount,
    params.succumbencyFeeAmount,
    params.partners,
  );
  const share = (shares[params.partnerIndex] ?? 0) * params.receivedFraction;
  return Math.max(0, Math.round((share - params.alreadyPaid) * 100) / 100);
}
