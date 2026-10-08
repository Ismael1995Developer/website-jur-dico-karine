/**
 * Padrões de participação por advogado parceiro.
 *
 * Regra do escritório: Juliano fica com 40%, os demais parceiros com 50%, e
 * a sucumbência entra na divisão com o MESMO percentual. O padrão mora no
 * cadastro do advogado (`Lawyer.defaultPercentage` /
 * `defaultIncludeSuccumbency`) e só é usado quando o vínculo é criado sem
 * informar o valor — o que vier explícito sempre prevalece, e o vínculo
 * continua editável depois.
 */

export interface LawyerDefaults {
  defaultPercentage: number | null;
  defaultIncludeSuccumbency: boolean;
}

export interface PartnerParticipationInput {
  participationType: string;
  percentage?: number;
  includeSuccumbency?: boolean;
}

export interface ResolvedParticipation {
  percentage: number | null;
  includeSuccumbency: boolean;
}

export class MissingPercentageError extends Error {
  status = 400;
  constructor() {
    super(
      "Informe o percentual de participação (este advogado não tem percentual padrão cadastrado).",
    );
  }
}

export function resolvePartnerParticipation(
  input: PartnerParticipationInput,
  lawyer: LawyerDefaults,
): ResolvedParticipation {
  const includeSuccumbency =
    input.includeSuccumbency ?? lawyer.defaultIncludeSuccumbency;
  if (input.participationType === "fixo")
    return { percentage: input.percentage ?? null, includeSuccumbency };
  const percentage = input.percentage ?? lawyer.defaultPercentage;
  if (percentage === null || percentage === undefined)
    throw new MissingPercentageError();
  return { percentage, includeSuccumbency };
}
