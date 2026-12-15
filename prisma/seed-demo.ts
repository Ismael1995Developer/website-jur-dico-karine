/**
 * Dados de DEMONSTRAÇÃO — simula um escritório real em operação para testes
 * manuais (Dashboard, Acordos, Financeiro, Clientes, Processos, CRM, Agenda).
 *
 * NUNCA rodar em produção. Só existe para popular um banco local recém
 * resetado (`prisma migrate reset`) com um cenário coerente e variado.
 * Não faz parte do `db:seed` normal (esse continua só criando o admin real
 * + os artigos do blog — produção-safe).
 *
 * Uso:
 *   npx tsx prisma/seed-demo.ts
 *
 * Idempotência: só roda se o banco estiver vazio de Clientes (evita
 * duplicar dados em execuções repetidas sem reset).
 */
import { createPrismaClient } from "../src/lib/prisma-client";
import {
  createAgreement,
  updateAgreementInstallment,
} from "../src/lib/acordos/repository";

const prisma = createPrismaClient();

function daysAgo(days: number): Date {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - days);
  return date;
}

function daysFromNow(days: number): Date {
  return daysAgo(-days);
}

function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

async function main() {
  const existing = await prisma.client.count();
  if (existing > 0) {
    console.log(
      `Já existem ${existing} cliente(s) no banco — abortando para não duplicar. ` +
        `Rode "npx prisma migrate reset" antes de gerar dados de demonstração de novo.`,
    );
    return;
  }

  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" } });
  if (!admin) {
    console.log(
      'Nenhum usuário ADMIN encontrado — rode "npx prisma db seed" primeiro.',
    );
    return;
  }
  const actorId = admin.id;

  console.log(
    "=== Etapas do Kanban de Ações (já existem — migration 20260804220000) ===",
  );
  const stages = await prisma.legalActionStage.findMany();
  const stageByKey = Object.fromEntries(
    stages.map((stage) => [stage.key, stage.id]),
  );
  console.log(
    `  ${stages.length} etapas reaproveitadas: ${stages.map((s) => s.key).join(", ")}`,
  );

  console.log("=== Leads (CRM) ===");
  const leadSeeds = [
    {
      name: "Marcos Vinícius Tessari",
      area: "trabalhista",
      temperature: "hot",
      status: "GANHO",
      daysAgoCreated: 150,
    },
    {
      name: "Patrícia Lurdes Zanotto",
      area: "familia",
      temperature: "hot",
      status: "GANHO",
      daysAgoCreated: 130,
    },
    {
      name: "Roberto Kunz Bertolini",
      area: "empresarial",
      temperature: "warm",
      status: "GANHO",
      daysAgoCreated: 70,
    },
    {
      name: "Simone Aparecida Weber",
      area: "previdenciario",
      temperature: "hot",
      status: "QUALIFICADO",
      daysAgoCreated: 12,
    },
    {
      name: "Tiago Henrique Sartori",
      area: "civil",
      temperature: "warm",
      status: "QUALIFICADO",
      daysAgoCreated: 9,
    },
    {
      name: "Vanessa Cristina Piccoli",
      area: "trabalhista",
      temperature: "hot",
      status: "QUALIFICADO",
      daysAgoCreated: 6,
    },
    {
      name: "William Zago Comachio",
      area: "criminal",
      temperature: "warm",
      status: "EM_CONTATO",
      daysAgoCreated: 5,
    },
    {
      name: "Adriana Follmann Reginato",
      area: "familia",
      temperature: "warm",
      status: "EM_CONTATO",
      daysAgoCreated: 4,
    },
    {
      name: "Cleiton Roberto Dal Bosco",
      area: "civil",
      temperature: "cold",
      status: "EM_CONTATO",
      daysAgoCreated: 3,
    },
    {
      name: "Elisangela Maria Trentin",
      area: "previdenciario",
      temperature: "warm",
      status: "EM_CONTATO",
      daysAgoCreated: 2,
    },
    {
      name: "Fabrício Luís Andreazza",
      area: "trabalhista",
      temperature: "hot",
      status: "NOVO",
      daysAgoCreated: 1,
    },
    {
      name: null,
      area: "civil",
      temperature: "warm",
      status: "NOVO",
      daysAgoCreated: 1,
    },
    {
      name: "Giovana Piovesan Menegat",
      area: "familia",
      temperature: "cold",
      status: "NOVO",
      daysAgoCreated: 0,
    },
    {
      name: null,
      area: null,
      temperature: "cold",
      status: "NOVO",
      daysAgoCreated: 0,
    },
    {
      name: "Henrique Lucchese Girardi",
      area: "empresarial",
      temperature: "cold",
      status: "PERDIDO",
      daysAgoCreated: 60,
    },
    {
      name: "Isadora Comin Pasqualotto",
      area: "civil",
      temperature: "cold",
      status: "PERDIDO",
      daysAgoCreated: 45,
    },
    {
      name: "João Pedro Slongo Zilli",
      area: "trabalhista",
      temperature: "warm",
      status: "PERDIDO",
      daysAgoCreated: 40,
    },
  ] as const;

  const leads = [];
  for (const [index, seed] of leadSeeds.entries()) {
    const createdAt = daysAgo(seed.daysAgoCreated);
    const lead = await prisma.lead.create({
      data: {
        trackingCode: `demo-${String(index + 1).padStart(3, "0")}-${Date.now()}`,
        name: seed.name,
        email: seed.name
          ? `${seed.name
              .toLowerCase()
              .normalize("NFD")
              .replace(/[̀-ͯ]/g, "")
              .replace(/[^a-z]+/g, ".")}@exemplo.com`
          : null,
        temperature: seed.temperature,
        score:
          seed.temperature === "hot"
            ? 85
            : seed.temperature === "warm"
              ? 55
              : 20,
        probability:
          seed.temperature === "hot"
            ? 70
            : seed.temperature === "warm"
              ? 40
              : 10,
        declaredArea: seed.area,
        status: seed.status,
        consent: true,
        consentAt: createdAt,
        firstSeenAt: createdAt,
        lastSeenAt: daysAgo(Math.max(0, seed.daysAgoCreated - 1)),
        createdAt,
        totalVisits: 1 + Math.floor(Math.random() * 6),
      },
    });
    leads.push(lead);
  }
  console.log(`  ${leads.length} leads criados.`);

  console.log("=== Clientes ===");
  type ClientSeed = {
    type: "PF" | "PJ";
    name: string;
    cpf?: string;
    cnpj?: string;
    company?: string;
    city: string;
    daysAgoCreated: number;
    isActive: boolean;
    convertedFromLeadId?: number;
  };
  const clientSeeds: ClientSeed[] = [
    {
      type: "PF",
      name: "Ana Beatriz Souza",
      cpf: "45612378900",
      city: "Bento Gonçalves",
      daysAgoCreated: 150,
      isActive: true,
      convertedFromLeadId: leads[0].id,
    },
    {
      type: "PF",
      name: "Bruno Carvalho Lima",
      cpf: "32145678911",
      city: "Caxias do Sul",
      daysAgoCreated: 130,
      isActive: true,
      convertedFromLeadId: leads[1].id,
    },
    {
      type: "PF",
      name: "Carla Fernandes Mendes",
      cpf: "78945612322",
      city: "Farroupilha",
      daysAgoCreated: 105,
      isActive: true,
    },
    {
      type: "PF",
      name: "Diego Rodrigues Alves",
      cpf: "15975346833",
      city: "Garibaldi",
      daysAgoCreated: 90,
      isActive: true,
    },
    {
      type: "PJ",
      name: "Empório Santos Confecções Ltda",
      cnpj: "12345678000199",
      company: "Empório Santos",
      city: "Bento Gonçalves",
      daysAgoCreated: 75,
      isActive: true,
    },
    {
      type: "PF",
      name: "Fabiana Costa Pereira",
      cpf: "65432198744",
      city: "Nova Petrópolis",
      daysAgoCreated: 70,
      isActive: true,
    },
    {
      type: "PJ",
      name: "Grupo Vinícola Serra Ltda",
      cnpj: "98765432000155",
      company: "Vinícola Serra",
      city: "Bento Gonçalves",
      daysAgoCreated: 55,
      isActive: true,
      convertedFromLeadId: leads[2].id,
    },
    {
      type: "PF",
      name: "Helena Martins Duarte",
      cpf: "36925814766",
      city: "São Marcos",
      daysAgoCreated: 140,
      isActive: false,
    },
    {
      type: "PF",
      name: "Ivo Antônio Bertoldi",
      cpf: "85274196377",
      city: "Flores da Cunha",
      daysAgoCreated: 30,
      isActive: true,
    },
    {
      type: "PF",
      name: "Juliana Zanella Rossi",
      cpf: "74185296388",
      city: "Carlos Barbosa",
      daysAgoCreated: 3,
      isActive: true,
    },
  ];

  const clients = [];
  for (const seed of clientSeeds) {
    const createdAt = daysAgo(seed.daysAgoCreated);
    const client = await prisma.client.create({
      data: {
        type: seed.type,
        name: seed.name,
        cpf: seed.cpf,
        cnpj: seed.cnpj,
        company: seed.company,
        city: seed.city,
        state: "RS",
        country: "Brasil",
        isActive: seed.isActive,
        convertedFromLeadId: seed.convertedFromLeadId,
        createdById: actorId,
        createdAt,
        updatedAt: createdAt,
      },
    });
    clients.push(client);
  }
  console.log(`  ${clients.length} clientes criados.`);
  const [
    ana,
    bruno,
    carla,
    diego,
    emporio,
    fabiana,
    vinicola,
    helena,
    ivo,
    juliana,
  ] = clients;

  console.log("=== Processos + honorários/sucumbência ===");
  type ProcessSeed = {
    client: (typeof clients)[number];
    processNumber: string;
    area: string;
    status: string;
    claimValue: number | null;
    daysAgoCreated: number;
    feePercentage?: number;
    feeFixed?: number;
    succumbency?: { percentage: number; baseType: string };
  };
  const processSeeds: ProcessSeed[] = [
    {
      client: ana,
      processNumber: "50012340020268210001",
      area: "trabalhista",
      status: "em_andamento",
      claimValue: 45000,
      daysAgoCreated: 148,
      feePercentage: 25,
      succumbency: { percentage: 15, baseType: "valor_causa" },
    },
    {
      client: bruno,
      processNumber: "50012340120268210001",
      area: "familia",
      status: "em_andamento",
      claimValue: null,
      daysAgoCreated: 128,
      feeFixed: 4500,
    },
    {
      client: carla,
      processNumber: "50012340220268210001",
      area: "civel",
      status: "em_andamento",
      claimValue: 30000,
      daysAgoCreated: 103,
      feePercentage: 20,
    },
    {
      client: diego,
      processNumber: "50012340320268210001",
      area: "previdenciario",
      status: "em_andamento",
      claimValue: 60000,
      daysAgoCreated: 88,
      feePercentage: 30,
      succumbency: { percentage: 10, baseType: "valor_causa" },
    },
    {
      client: emporio,
      processNumber: "50012340420268210001",
      area: "trabalhista",
      status: "finalizado",
      claimValue: 25000,
      daysAgoCreated: 73,
      feePercentage: 25,
    },
    {
      client: vinicola,
      processNumber: "50012340520268210001",
      area: "empresarial",
      status: "em_andamento",
      claimValue: 120000,
      daysAgoCreated: 53,
      feePercentage: 15,
      succumbency: { percentage: 8, baseType: "valor_causa" },
    },
    {
      client: ivo,
      processNumber: "50012340620268210001",
      area: "criminal",
      status: "em_andamento",
      claimValue: null,
      daysAgoCreated: 28,
      feeFixed: 8000,
    },
    {
      client: ana,
      processNumber: "50012340720268210001",
      area: "civel",
      status: "arquivado",
      claimValue: 15000,
      daysAgoCreated: 145,
      feePercentage: 20,
    },
  ];

  const processes = [];
  for (const seed of processSeeds) {
    const createdAt = daysAgo(seed.daysAgoCreated);
    const process = await prisma.process.create({
      data: {
        processNumber: seed.processNumber,
        clientId: seed.client.id,
        area: seed.area,
        status: seed.status,
        claimValue: seed.claimValue,
        responsibleLawyerId: actorId,
        createdById: actorId,
        createdAt,
        updatedAt: createdAt,
      },
    });
    processes.push(process);

    if (seed.feePercentage) {
      await prisma.feeConfiguration.create({
        data: {
          processId: process.id,
          kind: "percentual",
          percentage: seed.feePercentage,
        },
      });
    }
    if (seed.feeFixed) {
      await prisma.feeConfiguration.create({
        data: {
          processId: process.id,
          kind: "fixo",
          fixedAmount: seed.feeFixed,
          fixedPaymentPlan: "avista",
        },
      });
    }
    if (seed.succumbency) {
      await prisma.succumbencyFee.create({
        data: {
          processId: process.id,
          hasProvision: true,
          type: "percentual",
          percentage: seed.succumbency.percentage,
          baseType: seed.succumbency.baseType,
          status: "estimado",
        },
      });
    }
  }
  console.log(
    `  ${processes.length} processos criados (com honorários/sucumbência).`,
  );
  const [procAna, procBruno, procCarla, procDiego, procEmporio, procVinicola] =
    processes;

  console.log("=== Prazos ===");
  const deadlineSeeds = [
    {
      process: procAna,
      title: "Contestação — prazo final",
      daysFromToday: 0,
      completed: false,
    },
    {
      process: procCarla,
      title: "Réplica à contestação",
      daysFromToday: 1,
      completed: false,
    },
    {
      process: procDiego,
      title: "Juntada de laudo pericial",
      daysFromToday: 3,
      completed: false,
    },
    {
      process: procVinicola,
      title: "Recurso ordinário",
      daysFromToday: 6,
      completed: false,
    },
    {
      process: procBruno,
      title: "Manifestação sobre partilha",
      daysFromToday: 12,
      completed: false,
    },
    {
      process: procEmporio,
      title: "Cumprimento de sentença",
      daysFromToday: -5,
      completed: false,
    },
    {
      process: procAna,
      title: "Especificação de provas",
      daysFromToday: -2,
      completed: false,
    },
    {
      process: procCarla,
      title: "Petição inicial protocolada",
      daysFromToday: -30,
      completed: true,
    },
    {
      process: procDiego,
      title: "Juntada de documentos",
      daysFromToday: -20,
      completed: true,
    },
    {
      process: procVinicola,
      title: "Audiência de conciliação — ata",
      daysFromToday: 20,
      completed: false,
    },
  ];
  for (const seed of deadlineSeeds) {
    await prisma.deadline.create({
      data: {
        processId: seed.process.id,
        title: seed.title,
        dueDate: daysFromNow(seed.daysFromToday),
        completedAt: seed.completed
          ? daysFromNow(seed.daysFromToday - 1)
          : null,
        completedById: seed.completed ? actorId : null,
        responsibleId: actorId,
      },
    });
  }
  console.log(`  ${deadlineSeeds.length} prazos criados.`);

  console.log("=== Audiências ===");
  const hearingSeeds = [
    {
      process: procAna,
      type: "Instrução",
      daysFromToday: 4,
      status: "agendada",
    },
    {
      process: procDiego,
      type: "Conciliação",
      daysFromToday: 9,
      status: "agendada",
    },
    {
      process: procVinicola,
      type: "Julgamento",
      daysFromToday: 25,
      status: "agendada",
    },
    {
      process: procBruno,
      type: "UNA",
      daysFromToday: -10,
      status: "realizada",
    },
    {
      process: procCarla,
      type: "Conciliação",
      daysFromToday: -15,
      status: "realizada",
    },
    {
      process: procEmporio,
      type: "Instrução",
      daysFromToday: -40,
      status: "realizada",
    },
  ];
  for (const seed of hearingSeeds) {
    await prisma.hearing.create({
      data: {
        processId: seed.process.id,
        type: seed.type,
        date: daysFromNow(seed.daysFromToday),
        status: seed.status,
        responsibleId: actorId,
      },
    });
  }
  console.log(`  ${hearingSeeds.length} audiências criadas.`);

  console.log("=== Atendimentos ===");
  const attendanceSeeds = [
    { client: ana, area: "trabalhista", daysAgo: 149 },
    { client: bruno, area: "familia", daysAgo: 129 },
    { client: carla, area: "civil", daysAgo: 104 },
    { client: diego, area: "previdenciario", daysAgo: 89 },
    { client: fabiana, area: "civil", daysAgo: 69 },
    { client: vinicola, area: "empresarial", daysAgo: 54 },
    { client: ivo, area: "criminal", daysAgo: 27 },
    { client: juliana, area: "familia", daysAgo: 2 },
  ];
  for (const seed of attendanceSeeds) {
    const createdAt = daysAgo(seed.daysAgo);
    await prisma.attendance.create({
      data: {
        clientId: seed.client.id,
        area: seed.area,
        status: "concluido",
        summary:
          "Atendimento inicial — levantamento de documentos e viabilidade.",
        createdById: actorId,
        createdAt,
        updatedAt: createdAt,
      },
    });
  }
  console.log(`  ${attendanceSeeds.length} atendimentos criados.`);

  console.log("=== Agendamentos (site público) ===");
  const bookingSeeds = [
    { name: "Marcelo Antunes Fagundes", area: "trabalhista", daysFromToday: 0 },
    { name: "Renata Bianchi Fontana", area: "familia", daysFromToday: 1 },
    { name: "Sérgio Luiz Bonatto", area: "previdenciario", daysFromToday: 2 },
    { name: "Tatiane Colombo Gasparin", area: "civil", daysFromToday: 3 },
    { name: "Vagner Piovesan Toniolo", area: "criminal", daysFromToday: -1 },
  ];
  for (const seed of bookingSeeds) {
    await prisma.booking.create({
      data: {
        clientName: seed.name,
        clientEmail: `${seed.name.split(" ")[0].toLowerCase()}@exemplo.com`,
        clientPhone: "54999990000",
        lawyerName: "Dra. Karine Paulino",
        lawyerEmail: "advkarinecorreia@gmail.com",
        area: seed.area,
        preferredDate: dateKey(daysFromNow(seed.daysFromToday)),
        preferredTime: "14:00",
        status: "NOVO",
        lgpdConsent: true,
      },
    });
  }
  console.log(`  ${bookingSeeds.length} agendamentos criados.`);

  console.log("=== Ações (Kanban) ===");
  const actionSeeds = [
    {
      client: ana,
      process: procAna,
      title: "Elaborar contestação",
      stage: "EM_ANDAMENTO",
      priority: "alta",
    },
    {
      client: diego,
      process: procDiego,
      title: "Solicitar perícia médica",
      stage: "AGUARDANDO_CLIENTE",
      priority: "normal",
    },
    {
      client: vinicola,
      process: procVinicola,
      title: "Revisar contrato societário",
      stage: "NOVA",
      priority: "alta",
    },
    {
      client: bruno,
      process: procBruno,
      title: "Minuta de acordo de partilha",
      stage: "EM_ANDAMENTO",
      priority: "normal",
    },
    {
      client: emporio,
      process: procEmporio,
      title: "Arquivar processo finalizado",
      stage: "CONCLUIDA",
      priority: "baixa",
    },
    {
      client: carla,
      process: procCarla,
      title: "Réplica — aguardando documentos",
      stage: "AGUARDANDO_CLIENTE",
      priority: "urgente",
    },
  ];
  for (const seed of actionSeeds) {
    await prisma.legalAction.create({
      data: {
        title: seed.title,
        actionType: "processual",
        priority: seed.priority,
        clientId: seed.client.id,
        processId: seed.process.id,
        responsibleId: actorId,
        stageId: stageByKey[seed.stage],
        createdById: actorId,
      },
    });
  }
  console.log(`  ${actionSeeds.length} ações criadas.`);

  console.log(
    "=== Acordos (honorários / sucumbência / repasse ao cliente) ===",
  );
  type AgreementSeed = {
    client: (typeof clients)[number];
    process?: (typeof processes)[number];
    daysAgoCreated: number;
    installments: {
      dueOffsetDays: number;
      baseAmount: number;
      feeAmount?: number;
      succumbencyFeeAmount?: number;
      paidOffsetDays?: number; // se definido, marca como paga nesse deslocamento em relação a hoje
    }[];
  };

  const agreementSeeds: AgreementSeed[] = [
    // Ana — honorário puro, parcelado, todas pagas (histórico).
    {
      client: ana,
      process: procAna,
      daysAgoCreated: 120,
      installments: [
        { dueOffsetDays: -110, baseAmount: 1500, paidOffsetDays: -108 },
        { dueOffsetDays: -80, baseAmount: 1500, paidOffsetDays: -79 },
        { dueOffsetDays: -50, baseAmount: 1500, paidOffsetDays: -48 },
      ],
    },
    // Bruno — acordo de partilha com repasse ao cliente (bruto 30.000, honorário 9.000).
    {
      client: bruno,
      process: procBruno,
      daysAgoCreated: 60,
      installments: [
        {
          dueOffsetDays: -55,
          baseAmount: 15000,
          feeAmount: 4500,
          paidOffsetDays: -52,
        },
        {
          dueOffsetDays: -25,
          baseAmount: 15000,
          feeAmount: 4500,
          paidOffsetDays: -20,
        },
      ],
    },
    // Carla — parcela única, vencida e não paga (testa "Atrasado").
    {
      client: carla,
      process: procCarla,
      daysAgoCreated: 20,
      installments: [{ dueOffsetDays: -10, baseAmount: 3000 }],
    },
    // Diego — sucumbência + repasse ao cliente (INSS, valor bruto maior).
    {
      client: diego,
      process: procDiego,
      daysAgoCreated: 45,
      installments: [
        {
          dueOffsetDays: -40,
          baseAmount: 24000,
          feeAmount: 6000,
          succumbencyFeeAmount: 1800,
          paidOffsetDays: -35,
        },
        { dueOffsetDays: 15, baseAmount: 6000, feeAmount: 6000 },
      ],
    },
    // Empório — parcelado em 6x, metade pago, metade a vencer.
    {
      client: emporio,
      process: procEmporio,
      daysAgoCreated: 70,
      installments: [
        { dueOffsetDays: -65, baseAmount: 2000, paidOffsetDays: -64 },
        { dueOffsetDays: -35, baseAmount: 2000, paidOffsetDays: -33 },
        { dueOffsetDays: -5, baseAmount: 2000, paidOffsetDays: -4 },
        { dueOffsetDays: 25, baseAmount: 2000 },
        { dueOffsetDays: 55, baseAmount: 2000 },
        { dueOffsetDays: 85, baseAmount: 2000 },
      ],
    },
    // Vinícola — contrato grande, repasse relevante ao cliente.
    {
      client: vinicola,
      process: procVinicola,
      daysAgoCreated: 40,
      installments: [
        {
          dueOffsetDays: -30,
          baseAmount: 40000,
          feeAmount: 12000,
          succumbencyFeeAmount: 3000,
          paidOffsetDays: -28,
        },
        {
          dueOffsetDays: 10,
          baseAmount: 40000,
          feeAmount: 12000,
          succumbencyFeeAmount: 3000,
        },
      ],
    },
    // Ivo — honorário fixo criminal, pago à vista.
    {
      client: ivo,
      daysAgoCreated: 25,
      installments: [
        { dueOffsetDays: -20, baseAmount: 8000, paidOffsetDays: -18 },
      ],
    },
    // Helena — cliente inativa, acordo antigo já totalmente quitado.
    {
      client: helena,
      daysAgoCreated: 135,
      installments: [
        { dueOffsetDays: -130, baseAmount: 5000, paidOffsetDays: -128 },
        { dueOffsetDays: -100, baseAmount: 5000, paidOffsetDays: -98 },
      ],
    },
    // Juliana — cliente recém-chegada, acordo recém-criado, parcelas futuras.
    {
      client: juliana,
      daysAgoCreated: 2,
      installments: [
        { dueOffsetDays: 20, baseAmount: 1800 },
        { dueOffsetDays: 50, baseAmount: 1800 },
      ],
    },
    // Fabiana — consulta avulsa que virou acordo pequeno, pago no mês atual.
    {
      client: fabiana,
      daysAgoCreated: 15,
      installments: [
        { dueOffsetDays: -8, baseAmount: 1200, paidOffsetDays: -3 },
      ],
    },
  ];

  let agreementCount = 0;
  let paidInstallmentCount = 0;
  for (const seed of agreementSeeds) {
    const agreement = await createAgreement(
      {
        clientId: seed.client.id,
        processId: seed.process?.id,
        responsibleId: actorId,
        installments: seed.installments.map((installment) => ({
          dueDate: dateKey(daysFromNow(installment.dueOffsetDays)),
          baseAmount: installment.baseAmount,
          adjustmentAmount: 0,
          discountAmount: 0,
          feeAmount: installment.feeAmount,
          succumbencyFeeAmount: installment.succumbencyFeeAmount,
        })),
      },
      null,
      actorId,
    );
    agreementCount += 1;

    // Backdata createdAt do acordo para refletir a "idade" real do contrato
    // (createAgreement sempre grava now() — corrigido aqui à parte, só para
    // o cenário de demonstração ficar coerente nos gráficos por período).
    await prisma.agreement.update({
      where: { id: agreement.id },
      data: { createdAt: daysAgo(seed.daysAgoCreated) },
    });

    for (const [index, installmentSeed] of seed.installments.entries()) {
      if (installmentSeed.paidOffsetDays === undefined) continue;
      const installment = agreement.installments[index];
      await updateAgreementInstallment(
        agreement.id,
        installment.id,
        null,
        {
          paid: true,
          paidAt: dateKey(daysFromNow(installmentSeed.paidOffsetDays)),
          paidAmount: (installmentSeed.baseAmount ?? 0) || installment.amount,
        },
        actorId,
      );
      paidInstallmentCount += 1;
    }
  }
  console.log(
    `  ${agreementCount} acordos criados (${paidInstallmentCount} parcelas marcadas como pagas).`,
  );

  console.log(
    "=== Lançamentos financeiros avulsos (despesas fixas + receitas avulsas) ===",
  );
  const monthlyRentOffsets = [150, 120, 90, 60, 30, 5];
  for (const offset of monthlyRentOffsets) {
    const due = daysAgo(offset);
    await prisma.financialEntry.create({
      data: {
        type: "despesa",
        description: "Aluguel do escritório",
        amount: 2800,
        category: "aluguel",
        dueDate: due,
        paidAt: due,
        paidAmount: 2800,
        createdById: actorId,
      },
    });
  }
  const otherExpenses = [
    {
      desc: "Assinatura de software jurídico",
      amount: 450,
      daysAgoDue: 40,
      paid: true,
    },
    { desc: "Honorários contábeis", amount: 900, daysAgoDue: 20, paid: true },
    { desc: "Material de escritório", amount: 320, daysAgoDue: 10, paid: true },
    { desc: "Internet e telefonia", amount: 280, daysAgoDue: -5, paid: false },
  ];
  for (const expense of otherExpenses) {
    const due = daysAgo(expense.daysAgoDue);
    await prisma.financialEntry.create({
      data: {
        type: "despesa",
        description: expense.desc,
        amount: expense.amount,
        category: "despesas_operacionais",
        dueDate: due,
        paidAt: expense.paid ? due : null,
        paidAmount: expense.paid ? expense.amount : null,
        createdById: actorId,
      },
    });
  }
  const avulsoReceitas = [
    {
      client: fabiana,
      desc: "Consulta inicial — Direito de Família",
      amount: 300,
      daysAgoDue: 68,
      paid: true,
    },
    {
      client: ivo,
      desc: "Consulta inicial — Direito Criminal",
      amount: 350,
      daysAgoDue: 26,
      paid: true,
    },
    {
      client: juliana,
      desc: "Consulta inicial — Direito de Família",
      amount: 300,
      daysAgoDue: 2,
      paid: true,
    },
  ];
  for (const receita of avulsoReceitas) {
    const due = daysAgo(receita.daysAgoDue);
    await prisma.financialEntry.create({
      data: {
        type: "receita",
        description: receita.desc,
        amount: receita.amount,
        category: "consulta",
        clientId: receita.client.id,
        dueDate: due,
        paidAt: receita.paid ? due : null,
        paidAmount: receita.paid ? receita.amount : null,
        createdById: actorId,
      },
    });
  }
  console.log(
    `  ${monthlyRentOffsets.length + otherExpenses.length} despesas e ${avulsoReceitas.length} receitas avulsas criadas.`,
  );

  console.log("\n✅ Dados de demonstração prontos.");
  console.log(
    `   Clientes: ${clients.length} · Processos: ${processes.length} · Leads: ${leads.length} · Acordos: ${agreementCount}`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
