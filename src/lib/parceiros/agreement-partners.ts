/**
 * Parceiros informados no POST/PATCH de acordo.
 *
 * A regra de participação mora no PROCESSO (`ProcessPartnerLawyer`) e o
 * acordo a herda — por isso o parceiro enviado no acordo é gravado no
 * vínculo do processo do acordo, valendo para todos os acordos daquele
 * processo. Advogado ainda não vinculado: cria o vínculo com o padrão do
 * cadastro (Juliano 40, demais 50, sucumbência incluída). Já vinculado:
 * atualiza só o que veio (percentual e/ou sucumbência).
 *
 * Roda dentro da transação do acordo: se o acordo falhar, nada fica gravado.
 */

import type { Prisma } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { decimalToNumberOrNull } from "@/lib/money";
import {
  MissingPercentageError,
  resolvePartnerParticipation,
} from "./defaults";
import { validatePartnerPercentages } from "./partner-calc";
import { PartnerError } from "./repository";

export interface AgreementPartnerInput {
  lawyerId: number;
  percentage?: number;
  includeSuccumbency?: boolean;
  /** Percentual (nunca `fixo`); omitido = o do vínculo ou o padrão. */
  participationType?:
    | "percentual_contratual"
    | "percentual_sucumbencia"
    | "percentual_ambos";
}

const NEW_LINK_TYPE = "percentual_contratual";

export async function applyAgreementPartners(
  tx: Prisma.TransactionClient,
  params: {
    processId: number;
    tenantId: string | null;
    agreementId: number;
    partners: AgreementPartnerInput[];
    actorId: number;
  },
): Promise<void> {
  const { processId, tenantId, partners, actorId } = params;
  if (partners.length === 0) return;

  const lawyerIds = partners.map((partner) => partner.lawyerId);
  const lawyers = await tx.lawyer.findMany({
    where: { id: { in: lawyerIds }, ...(tenantId ? { tenantId } : {}) },
    select: {
      id: true,
      name: true,
      defaultPercentage: true,
      defaultIncludeSuccumbency: true,
    },
  });
  const existing = await tx.processPartnerLawyer.findMany({
    where: { processId },
    select: {
      id: true,
      lawyerId: true,
      participationType: true,
      percentage: true,
      includeSuccumbency: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const plan = partners.map((partner) => {
    const lawyer = lawyers.find((item) => item.id === partner.lawyerId);
    if (!lawyer)
      throw new PartnerError(
        `Advogado parceiro ${partner.lawyerId} não encontrado`,
        404,
      );
    const link = existing.find((item) => item.lawyerId === partner.lawyerId);
    if (link?.participationType === "fixo")
      throw new PartnerError(
        `${lawyer.name} tem participação de valor fixo neste processo — edite pela aba Parceiros do processo.`,
        409,
      );
    if (link) {
      return {
        lawyer,
        link,
        participationType: partner.participationType ?? link.participationType,
        percentage:
          partner.percentage ?? decimalToNumberOrNull(link.percentage),
        includeSuccumbency:
          partner.includeSuccumbency ?? link.includeSuccumbency,
      };
    }
    try {
      const resolved = resolvePartnerParticipation(
        {
          ...partner,
          participationType: partner.participationType ?? NEW_LINK_TYPE,
        },
        {
          defaultPercentage: decimalToNumberOrNull(lawyer.defaultPercentage),
          defaultIncludeSuccumbency: lawyer.defaultIncludeSuccumbency,
        },
      );
      return {
        lawyer,
        link: null,
        participationType: partner.participationType ?? NEW_LINK_TYPE,
        ...resolved,
      };
    } catch (error) {
      if (error instanceof MissingPercentageError)
        throw new PartnerError(
          `Informe o percentual de ${lawyer.name} (o cadastro dele não tem percentual padrão).`,
        );
      throw error;
    }
  });

  const touched = new Set(
    plan.flatMap((item) => (item.link ? [item.link.id] : [])),
  );
  const percentageError = validatePartnerPercentages([
    ...existing
      .filter((link) => !touched.has(link.id))
      .map((link) => ({
        participationType: link.participationType,
        percentage: decimalToNumberOrNull(link.percentage),
      })),
    ...plan.map((item) => ({
      participationType: item.participationType,
      percentage: item.percentage,
    })),
  ]);
  if (percentageError) throw new PartnerError(percentageError);

  for (const item of plan) {
    const data = {
      percentage: item.percentage,
      includeSuccumbency: item.includeSuccumbency,
      ...(item.link ? { participationType: item.participationType } : {}),
    };
    const saved = item.link
      ? await tx.processPartnerLawyer.update({
          where: { id: item.link.id },
          data,
          select: { id: true },
        })
      : await tx.processPartnerLawyer.create({
          data: {
            processId,
            lawyerId: item.lawyer.id,
            participationType: item.participationType,
            ...data,
          },
          select: { id: true },
        });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: item.link ? "UPDATE" : "CREATE",
        entityType: "ProcessPartnerLawyer",
        entityId: saved.id,
        changes: {
          via: "agreement",
          agreementId: params.agreementId,
          before: item.link
            ? {
                participationType: item.link.participationType,
                percentage: decimalToNumberOrNull(item.link.percentage),
                includeSuccumbency: item.link.includeSuccumbency,
              }
            : null,
          after: {
            lawyerId: item.lawyer.id,
            participationType: item.participationType,
            ...data,
          },
        } as Prisma.InputJsonValue,
      },
      tx,
    );
  }
}
