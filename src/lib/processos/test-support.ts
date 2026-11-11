/**
 * Suporte dos testes de integração da Rodada 4B.1 (contrato avulso →
 * pré-processo → protocolo) contra PostgreSQL REAL — NÃO é código de
 * produção: só `*.integration.test.ts` importam daqui.
 *
 * Cada escritório tem tenant, usuário, cliente e etapas de Kanban PRÓPRIAS
 * (PROTOCOLAR_INICIAL/PROTOCOLADA): as etapas globais da migration e as de
 * outros escritórios nunca podem ser usadas.
 */
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

export async function createSigningOffice(
  db: PrismaClient,
  tag: string,
  options: { stages?: boolean } = {},
) {
  const suffix = `${tag}-${randomUUID().slice(0, 8)}`;
  const tenant = await db.tenant.create({
    data: { slug: `b41-${suffix}`, name: `Escritório ${suffix}` },
  });
  const user = await db.user.create({
    data: {
      name: `Advogada ${suffix}`,
      email: `adv-${suffix}@teste.local`,
      passwordHash: "x",
      status: "ACTIVE",
      active: true,
    },
  });
  await db.tenantMembership.create({
    data: { tenantId: tenant.id, userId: user.id },
  });
  const client = await db.client.create({
    data: { name: `Cliente ${suffix}`, tenantId: tenant.id },
  });
  // Etapas são por pipeline (keys reservadas repetem em cada um): cada
  // escritório de teste tem o seu, para não colidir com o Geral.
  const pipeline = await db.legalActionPipeline.create({
    data: {
      key: `T_${suffix}`.toUpperCase().replace(/[^A-Z0-9_]/g, "_"),
      name: `Pipeline ${suffix}`,
      kind: "GERAL",
    },
  });
  const stage = (key: string, name: string, sortOrder: number) =>
    db.legalActionStage.create({
      data: {
        tenantId: tenant.id,
        key,
        name,
        sortOrder,
        pipelineId: pipeline.id,
      },
    });
  const stages =
    options.stages === false
      ? null
      : {
          protocolar: await stage(
            "PROTOCOLAR_INICIAL",
            "Protocolar inicial",
            15,
          ),
          protocolada: await stage("PROTOCOLADA", "Protocolada", 50),
        };
  return { suffix, tenant, tenantId: tenant.id, user, client, stages };
}

export type SigningOffice = Awaited<ReturnType<typeof createSigningOffice>>;

/** Liga o Process a um CASO raiz (rootProcessId). Definition DRAFT de key
 * única: o teste não depende do bundle publicado e a limpeza consegue
 * apagá-la (PUBLISHED é imutável). */
export async function linkProcessToCase(
  db: PrismaClient,
  office: SigningOffice,
  processId: number,
) {
  const definition = await db.workflowDefinition.create({
    data: {
      key: `b41-${office.suffix}-${processId}`,
      area: "trabalhista",
      name: "Caso de teste 4B.1",
      version: 1,
      definition: {},
    },
  });
  return db.workflowInstance.create({
    data: {
      definitionId: definition.id,
      clientId: office.client.id,
      processId,
      rootProcessId: processId,
      currentNodeKey: "PROTOCOLAR_INICIAL",
      boardColumn: "PRE_PROCESSO",
      startedVia: "CONTRACT",
    },
  });
}

/** Apaga tudo o que o escritório criou (ordem das FKs RESTRICT). */
export async function purgeSigningOffice(
  db: PrismaClient,
  office: SigningOffice,
) {
  const clientId = office.client.id;
  await db.workflowInstance.deleteMany({ where: { clientId } });
  await db.workflowDefinition.deleteMany({
    where: { key: { startsWith: `b41-${office.suffix}-` }, status: "DRAFT" },
  });
  const actions = await db.legalAction.findMany({
    where: { clientId },
    select: { id: true },
  });
  await db.entityReminder.deleteMany({
    where: {
      targetType: "LEGAL_ACTION",
      targetId: { in: actions.map((action) => action.id) },
    },
  });
  await db.legalAction.deleteMany({ where: { clientId } });
  await db.process.deleteMany({ where: { clientId } });
  await db.contract.deleteMany({ where: { clientId } });
  await db.adverseParty.deleteMany({ where: { tenantId: office.tenantId } });
  await db.client.deleteMany({ where: { tenantId: office.tenantId } });
  await db.legalActionStage.deleteMany({
    where: { tenantId: office.tenantId },
  });
  await db.auditLog.deleteMany({ where: { actorId: office.user.id } });
  await db.tenantMembership.deleteMany({
    where: { tenantId: office.tenantId },
  });
  await db.user.delete({ where: { id: office.user.id } });
  await db.tenant.delete({ where: { id: office.tenantId } });
}
