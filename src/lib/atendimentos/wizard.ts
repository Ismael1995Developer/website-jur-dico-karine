/**
 * Orquestração do wizard de Atendimento (BUG-013).
 *
 * Antes, `AtendimentoWizard.tsx` fazia 4 requisições HTTP sequenciais e
 * independentes (cliente → processo → lançamento financeiro → atendimento).
 * Se a última falhasse, as três primeiras já tinham sido persistidas — sem
 * o atendimento que as motivou — e um "tentar de novo" a partir do zero
 * duplicava cliente/processo/lançamento.
 *
 * Esta função reaproveita os MESMOS repositórios/validações já existentes
 * (createClient, createProcess, createEntries, createAttendance) — não
 * reimplementa nenhuma regra de negócio deles — só injeta o mesmo cliente
 * de transação em cada um, para que tudo aconteça atomicamente: falha em
 * qualquer etapa desfaz TODAS as anteriores.
 *
 * Tenant: o wizard recebe o `tenantId` resolvido no servidor pela rota
 * (`requireTenantPermission`, via TenantMembership — nunca do payload) e o
 * repassa a TODAS as entidades legadas que cria. Antes passava `null`, e o
 * cliente/processo/lançamento/atendimento nascia com tenantId NULL —
 * invisível para as listagens, que filtram pelo tenant atual.
 */

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/clientes/client-repository";
import { createClientSchema } from "@/lib/clientes/validation";
import { createProcess } from "@/lib/processos/process-repository";
import { createProcessSchema } from "@/lib/processos/validation";
import { createEntries } from "@/lib/financeiro/finance-repository";
import { createEntrySchema } from "@/lib/financeiro/validation";
import { createAttendance } from "./repository";
import { createAttendanceSchema } from "./validation";

export class AttendanceWizardError extends Error {
  constructor(
    message: string,
    public status = 400,
    public issues?: unknown,
  ) {
    super(message);
  }
}

const wizardRequestSchema = z.object({
  client: z.union([
    z.object({
      mode: z.literal("existing"),
      id: z.coerce.number().int().positive(),
    }),
    // Validado de verdade por createClientSchema logo abaixo — aqui só
    // garante o formato do envelope (mode + objeto).
    z.object({
      mode: z.literal("new"),
      data: z.record(z.string(), z.unknown()),
    }),
  ]),
  // clientId/processId NUNCA vêm do payload — são resolvidos no servidor a
  // cada etapa e injetados antes de validar com o schema completo de cada
  // módulo (mesma razão do BUG-004: nunca confiar em vínculo vindo pronto
  // do cliente da API quando o servidor já sabe o valor correto).
  process: z.record(z.string(), z.unknown()).optional(),
  financialEntry: z.record(z.string(), z.unknown()).optional(),
  attendance: z.record(z.string(), z.unknown()),
});

export type WizardRequest = z.infer<typeof wizardRequestSchema>;

export interface AttendanceWizardResult {
  clientId: number;
  processId: number | null;
  attendanceId: number;
}

function toWizardError(error: unknown, step: string): AttendanceWizardError {
  if (error instanceof z.ZodError) {
    return new AttendanceWizardError(
      `Dados inválidos em "${step}".`,
      400,
      error.issues,
    );
  }
  if (error instanceof Error) {
    const status = (error as Error & { status?: unknown }).status;
    return new AttendanceWizardError(
      error.message,
      typeof status === "number" ? status : 400,
    );
  }
  return new AttendanceWizardError(`Falha em "${step}".`, 500);
}

/**
 * Valida o payload bruto e executa as 4 etapas numa única transação. Lança
 * `AttendanceWizardError` (com `status` apropriado) em qualquer falha —
 * nada é persistido se qualquer etapa falhar.
 */
export async function runAttendanceWizard(
  rawInput: unknown,
  userId: number,
  tenantId: string,
): Promise<AttendanceWizardResult> {
  const parsedRequest = wizardRequestSchema.safeParse(rawInput);
  if (!parsedRequest.success) {
    throw new AttendanceWizardError(
      "Dados inválidos.",
      400,
      parsedRequest.error.issues,
    );
  }
  const input = parsedRequest.data;

  return prisma.$transaction(async (tx) => {
    // ---- 1) Cliente (existente ou novo) ----
    let clientId: number;
    if (input.client.mode === "existing") {
      // Mesmo tenant: um id válido de outro tenant (ou legado com tenantId
      // NULL) não pode receber um atendimento deste.
      const existing = await tx.client.findFirst({
        where: { id: input.client.id, tenantId },
        select: { id: true },
      });
      if (!existing) {
        throw new AttendanceWizardError("Cliente não encontrado.", 404);
      }
      clientId = existing.id;
    } else {
      let clientData;
      try {
        clientData = createClientSchema.parse(input.client.data);
      } catch (error) {
        throw toWizardError(error, "cliente");
      }
      const created = await createClient(clientData, tenantId, userId, tx);
      clientId = created.id;
    }

    // ---- 2) Processo (opcional) ----
    // Só para processo judicial JÁ existente, com CNJ. Caso novo, ainda
    // pré-processual, nasce como caso no workflow — nunca como um Process
    // "pre_protocolo" criado aqui (esse nasce da assinatura do contrato).
    let processId: number | null = null;
    if (input.process) {
      if (input.process.status === "pre_protocolo") {
        throw new AttendanceWizardError(
          "A etapa Processo do atendimento é só para processo judicial já existente, com número CNJ.",
          400,
        );
      }
      let processData;
      try {
        processData = createProcessSchema.parse({
          ...input.process,
          clientId,
        });
      } catch (error) {
        throw toWizardError(error, "processo");
      }
      const created = await createProcess(processData, tenantId, userId, tx);
      processId = created.id;
    }

    // ---- 3) Honorários (opcional) → Financeiro ----
    if (input.financialEntry) {
      let entryData;
      try {
        entryData = createEntrySchema.parse({
          ...input.financialEntry,
          clientId,
          processId: processId ?? undefined,
        });
      } catch (error) {
        throw toWizardError(error, "honorários");
      }
      // O wizard não tem tela de confirmação de avisos: a recusa dura
      // (pagamento no futuro) continua valendo pelo schema.
      await createEntries(entryData, tenantId, userId, tx, {
        skipWarnings: true,
      });
    }

    // ---- 4) Atendimento ----
    let attendanceData;
    try {
      attendanceData = createAttendanceSchema.parse({
        ...input.attendance,
        clientId,
        processId: processId ?? undefined,
      });
    } catch (error) {
      throw toWizardError(error, "atendimento");
    }
    const attendance = await createAttendance(
      attendanceData,
      tenantId,
      userId,
      tx,
    );

    return { clientId, processId, attendanceId: attendance.id };
  });
}
