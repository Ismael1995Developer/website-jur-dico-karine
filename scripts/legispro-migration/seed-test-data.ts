/**
 * Fase 1.1 — dados SINTÉTICOS mínimos para testar a migration/backfill no
 * banco PARALELO (nunca dados reais da Karine — esta sessão não tem acesso
 * ao banco de produção). Só roda se DATABASE_URL apontar para o paralelo
 * (mesma trava de segurança do backfill).
 */
import { createPrismaClient } from "../../src/lib/prisma-client";

const prisma = createPrismaClient();

async function main() {
  const dbUrl = process.env.DATABASE_URL ?? "";
  if (!/legispro|paralelo/i.test(dbUrl)) {
    throw new Error(
      "[seed] DATABASE_URL não parece ser o banco paralelo. Abortando.",
    );
  }

  const user = await prisma.user.create({
    data: {
      name: "Advogada Teste",
      email: "teste@paralelo.local",
      passwordHash: "x",
      role: "ADMIN",
      status: "ACTIVE",
    },
  });

  const client1 = await prisma.client.create({
    data: { type: "PF", name: "Cliente Sintético 1" },
  });
  const client2 = await prisma.client.create({
    data: { type: "PF", name: "Cliente Sintético 2" },
  });

  const process1 = await prisma.process.create({
    data: { clientId: client1.id, area: "civil", responsibleLawyerId: user.id },
  });

  await prisma.financialEntry.create({
    data: {
      type: "receita",
      description: "Honorário teste 1",
      amount: 1000,
      dueDate: new Date(),
      clientId: client1.id,
      processId: process1.id,
    },
  });
  await prisma.financialEntry.create({
    data: {
      type: "receita",
      description: "Honorário teste 2",
      amount: 2500.5,
      dueDate: new Date(),
      clientId: client2.id,
    },
  });
  await prisma.financialEntry.create({
    data: {
      type: "despesa",
      description: "Despesa teste",
      amount: 300,
      dueDate: new Date(),
    },
  });

  await prisma.attendance.create({
    data: { clientId: client1.id, area: "civil" },
  });

  const stage = await prisma.legalActionStage.create({
    data: {
      key: "novo",
      name: "Novo",
      pipeline: { connect: { key: "GERAL" } },
    },
  });
  await prisma.legalAction.create({
    data: {
      title: "Ação teste",
      actionType: "peticao",
      clientId: client1.id,
      stageId: stage.id,
    },
  });

  console.log("[seed] Dados sintéticos criados no banco paralelo:");
  console.log(
    `  User: ${user.id}, Clients: ${client1.id},${client2.id}, Process: ${process1.id}`,
  );
}

main()
  .catch((error) => {
    console.error("[seed] Falhou:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
