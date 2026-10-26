/**
 * DATA-02 — inventário SOMENTE LEITURA de prazos e audiências cujas datas
 * podem estar erradas por causa de bugs já corrigidos (ver BACKLOG DATA-02).
 *
 * Nada aqui grava no banco, chama serviço externo ou corrige datas. A saída é
 * uma lista de ids para a advogada conferir contra a fonte oficial.
 *
 * Grupos (critério de época = `createdAt`, o `updatedAt` é tocado pela
 * sincronização com o Google):
 *  - H1 audiências com `createdAt` < 2026-10-01T00:55Z e `allDay = false`:
 *       o horário digitado era gravado 3 h antes.
 *  - H2 prazos legados com `createdAt` < 2026-09-07T22:59Z gravados às 00:00Z:
 *       a tela mostra o dia certo, mas o Google recebia D−1.
 *  - H3 prazos com `createdAt` < 2026-10-01T00:55Z: a tela mostrava D−1 e
 *       alguém pode ter compensado digitando D+1.
 */

import type { PrismaClient } from "@prisma/client";
import {
  dateOnlyKey,
  formatDateTimeBR,
  formatTimeBR,
  saoPauloDateKey,
} from "@/lib/datas";

export const CORTE_AUDIENCIA = new Date("2026-10-01T00:55:00.000Z");
export const CORTE_PRAZO_LEGADO = new Date("2026-09-07T22:59:00.000Z");
export const CORTE_PRAZO_EXIBICAO = CORTE_AUDIENCIA;

export type Grupo = "H1" | "H2" | "H3";
export type Tipo = "audiencia" | "prazo";
export type PadraoUtc = "00:00Z" | "03:00Z" | "12:00Z" | "15:00Z" | "outro";

export interface AudienciaRow {
  id: number;
  processId: number;
  date: Date;
  allDay: boolean;
  status: string;
  createdAt: Date;
  googleEventId: string | null;
  processNumber?: string | null;
}

export interface PrazoRow {
  id: number;
  processId: number;
  dueDate: Date;
  completedAt: Date | null;
  createdAt: Date;
  googleEventId: string | null;
  processNumber?: string | null;
}

export interface ItemInventario {
  grupo: Grupo;
  tipo: Tipo;
  id: number;
  processId: number;
  /** Só preenchido com --include-cnj. */
  processNumber: string;
  valorGravadoUtc: string;
  padraoUtc: PadraoUtc;
  exibidoHojeSp: string;
  futuroOuAberto: boolean;
  googleEvent: boolean;
  createdAt: string;
  status: string;
  sinais: string[];
}

export function padraoUtc(date: Date): PadraoUtc {
  if (date.getUTCSeconds() !== 0 || date.getUTCMilliseconds() !== 0) {
    return "outro";
  }
  switch (date.toISOString().slice(11, 16)) {
    case "00:00":
      return "00:00Z";
    case "03:00":
      return "03:00Z";
    case "12:00":
      return "12:00Z";
    case "15:00":
      return "15:00Z";
    default:
      return "outro";
  }
}

const AUDIENCIA_ABERTA = new Set(["agendada", "adiada"]);

export function classificarAudiencia(
  row: AudienciaRow,
  agora: Date,
): ItemInventario[] {
  if (row.allDay || row.createdAt >= CORTE_AUDIENCIA) return [];
  const sinais: string[] = ["gravada_antes_da_correcao"];
  const horaSp = Number(formatTimeBR(row.date).slice(0, 2));
  if (horaSp < 7) sinais.push("hora_sp_antes_das_07");
  const horaUtc = row.date.getUTCHours();
  if (horaUtc >= 8 && horaUtc <= 20) sinais.push("hora_utc_parece_comercial");
  return [
    {
      grupo: "H1",
      tipo: "audiencia",
      id: row.id,
      processId: row.processId,
      processNumber: row.processNumber ?? "",
      valorGravadoUtc: row.date.toISOString(),
      padraoUtc: padraoUtc(row.date),
      exibidoHojeSp: formatDateTimeBR(row.date),
      futuroOuAberto:
        row.date.getTime() >= agora.getTime() &&
        AUDIENCIA_ABERTA.has(row.status),
      googleEvent: row.googleEventId !== null,
      createdAt: row.createdAt.toISOString(),
      status: row.status,
      sinais,
    },
  ];
}

export function classificarPrazo(row: PrazoRow, agora: Date): ItemInventario[] {
  const itens: ItemInventario[] = [];
  const padrao = padraoUtc(row.dueDate);
  const dia = dateOnlyKey(row.dueDate) ?? "";
  const hoje = saoPauloDateKey(agora);
  const base = {
    tipo: "prazo" as const,
    id: row.id,
    processId: row.processId,
    processNumber: row.processNumber ?? "",
    valorGravadoUtc: row.dueDate.toISOString(),
    padraoUtc: padrao,
    exibidoHojeSp: dia,
    futuroOuAberto: row.completedAt === null && dia >= hoje,
    googleEvent: row.googleEventId !== null,
    createdAt: row.createdAt.toISOString(),
    status: row.completedAt ? "concluido" : "aberto",
  };

  if (row.createdAt < CORTE_PRAZO_LEGADO && padrao === "00:00Z") {
    itens.push({
      ...base,
      grupo: "H2",
      sinais: [
        "gravado_00h00_utc",
        ...(row.googleEventId ? ["google_pode_estar_um_dia_antes"] : []),
      ],
    });
  }
  if (row.createdAt < CORTE_PRAZO_EXIBICAO) {
    itens.push({
      ...base,
      grupo: "H3",
      sinais: [
        "criado_no_periodo_de_exibicao_errada",
        ...(padrao === "outro" ? ["horario_fora_dos_padroes_date_only"] : []),
      ],
    });
  }
  return itens;
}

/* ------------------------------ banco (leitura) --------------------------- */

export interface OpcoesInventario {
  agora?: Date;
  /** createdAt >= (inclusivo). */
  de?: Date;
  /** createdAt < (exclusivo). */
  ate?: Date;
  tenantId?: string | null;
  incluirCnj?: boolean;
}

const LOTE = 500;

/**
 * Lê audiências e prazos candidatos DENTRO de uma transação `READ ONLY`
 * (o próprio Postgres recusa qualquer escrita). Recebe o client por parâmetro:
 * nunca usa o `prisma` global, para o script não cair no `.env` por acidente.
 */
export async function inventariar(
  client: PrismaClient,
  opcoes: OpcoesInventario = {},
): Promise<ItemInventario[]> {
  const agora = opcoes.agora ?? new Date();
  const createdAt = (corte: Date) => ({
    ...(opcoes.de ? { gte: opcoes.de } : {}),
    lt: opcoes.ate && opcoes.ate < corte ? opcoes.ate : corte,
  });
  const process = opcoes.tenantId ? { tenantId: opcoes.tenantId } : undefined;
  const processSelect = opcoes.incluirCnj
    ? { select: { processNumber: true } }
    : false;

  return client.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      const itens: ItemInventario[] = [];

      for (let cursor = 0; ; ) {
        const lote = await tx.hearing.findMany({
          where: {
            id: { gt: cursor },
            allDay: false,
            createdAt: createdAt(CORTE_AUDIENCIA),
            ...(process ? { process } : {}),
          },
          select: {
            id: true,
            processId: true,
            date: true,
            allDay: true,
            status: true,
            createdAt: true,
            googleEventId: true,
            process: processSelect,
          },
          orderBy: { id: "asc" },
          take: LOTE,
        });
        if (lote.length === 0) break;
        for (const row of lote) {
          itens.push(
            ...classificarAudiencia(
              { ...row, processNumber: row.process?.processNumber },
              agora,
            ),
          );
        }
        cursor = lote[lote.length - 1].id;
      }

      for (let cursor = 0; ; ) {
        const lote = await tx.deadline.findMany({
          where: {
            id: { gt: cursor },
            createdAt: createdAt(CORTE_PRAZO_EXIBICAO),
            ...(process ? { process } : {}),
          },
          select: {
            id: true,
            processId: true,
            dueDate: true,
            completedAt: true,
            createdAt: true,
            googleEventId: true,
            process: processSelect,
          },
          orderBy: { id: "asc" },
          take: LOTE,
        });
        if (lote.length === 0) break;
        for (const row of lote) {
          itens.push(
            ...classificarPrazo(
              { ...row, processNumber: row.process?.processNumber },
              agora,
            ),
          );
        }
        cursor = lote[lote.length - 1].id;
      }
      return itens;
    },
    { timeout: 120_000 },
  );
}

/* --------------------------------- relatório ------------------------------ */

const CSV_COLUNAS = [
  "grupo",
  "tipo",
  "id",
  "processId",
  "processNumber",
  "valor_gravado_utc",
  "padrao_utc",
  "exibido_hoje_sp",
  "futuro_ou_aberto",
  "google_event_id",
  "createdAt",
  "status",
  "sinais",
] as const;

function csvCampo(valor: string | number | boolean): string {
  const texto = String(valor);
  return /[",\n;]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}

export function paraCsv(itens: ItemInventario[]): string {
  const linhas = itens.map((i) =>
    [
      i.grupo,
      i.tipo,
      i.id,
      i.processId,
      i.processNumber,
      i.valorGravadoUtc,
      i.padraoUtc,
      i.exibidoHojeSp,
      i.futuroOuAberto ? "sim" : "nao",
      i.googleEvent ? "sim" : "nao",
      i.createdAt,
      i.status,
      i.sinais.join("|"),
    ]
      .map(csvCampo)
      .join(","),
  );
  return [CSV_COLUNAS.join(","), ...linhas].join("\n") + "\n";
}

export interface ResumoInventario {
  total: number;
  porGrupo: Record<Grupo, number>;
  futuroOuAbertoPorGrupo: Record<Grupo, number>;
  porGrupoEPadrao: Record<string, number>;
  comGoogleEvent: Record<Grupo, number>;
}

export function resumir(itens: ItemInventario[]): ResumoInventario {
  const zero = (): Record<Grupo, number> => ({ H1: 0, H2: 0, H3: 0 });
  const resumo: ResumoInventario = {
    total: itens.length,
    porGrupo: zero(),
    futuroOuAbertoPorGrupo: zero(),
    porGrupoEPadrao: {},
    comGoogleEvent: zero(),
  };
  for (const i of itens) {
    resumo.porGrupo[i.grupo]++;
    if (i.futuroOuAberto) resumo.futuroOuAbertoPorGrupo[i.grupo]++;
    if (i.googleEvent) resumo.comGoogleEvent[i.grupo]++;
    const chave = `${i.grupo} ${i.padraoUtc}`;
    resumo.porGrupoEPadrao[chave] = (resumo.porGrupoEPadrao[chave] ?? 0) + 1;
  }
  return resumo;
}

export function resumoMarkdown(
  resumo: ResumoInventario,
  contexto: { geradoEm: Date; banco: string; modo: string; periodo: string },
): string {
  const linhaGrupo = (g: Grupo, nome: string) =>
    `| ${g} | ${nome} | ${resumo.porGrupo[g]} | ${resumo.futuroOuAbertoPorGrupo[g]} | ${resumo.comGoogleEvent[g]} |`;
  const padroes = Object.entries(resumo.porGrupoEPadrao)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n");
  return [
    "# DATA-02 — inventário de datas (somente leitura)",
    "",
    `- Gerado em: ${contexto.geradoEm.toISOString()}`,
    `- Origem: ${contexto.modo} (${contexto.banco})`,
    `- Período (createdAt): ${contexto.periodo}`,
    "- Nenhuma escrita foi feita. Nenhuma data foi corrigida.",
    "- Este relatório só tem contagens. A lista de ids está no CSV, que deve ficar cifrado e fora do Git.",
    "",
    "| Grupo | Descrição | Itens | Futuros/abertos | Com evento no Google |",
    "| --- | --- | ---: | ---: | ---: |",
    linhaGrupo("H1", "Audiências gravadas antes da correção do fuso"),
    linhaGrupo("H2", "Prazos legados às 00:00Z (Google D−1)"),
    linhaGrupo("H3", "Prazos do período de exibição errada"),
    "",
    "Um mesmo prazo pode estar em H2 e H3.",
    "",
    "## Padrões de horário gravado (UTC)",
    padroes || "- (nenhum item)",
    "",
    "## Próximo passo",
    "A advogada confere os itens futuros/abertos contra a fonte oficial. A correção (DATA-04) só começa depois do relatório assinado.",
    "",
  ].join("\n");
}

/* ------------------------------ dados sintéticos -------------------------- */

/** Cenários fictícios (modo --synthetic): cobrem os formatos do backlog. */
export function dadosSinteticos(): {
  audiencias: AudienciaRow[];
  prazos: PrazoRow[];
} {
  const antes = new Date("2026-08-15T12:00:00.000Z");
  const depois = new Date("2026-10-05T12:00:00.000Z");
  return {
    audiencias: [
      {
        id: 1,
        processId: 1,
        date: new Date("2026-11-10T14:00:00.000Z"),
        allDay: false,
        status: "agendada",
        createdAt: antes,
        googleEventId: "g1",
      },
      {
        id: 2,
        processId: 1,
        date: new Date("2026-11-10T14:00:00.000Z"),
        allDay: false,
        status: "agendada",
        createdAt: depois,
        googleEventId: null,
      },
      {
        id: 3,
        processId: 2,
        date: new Date("2026-09-01T03:00:00.000Z"),
        allDay: false,
        status: "realizada",
        createdAt: antes,
        googleEventId: null,
      },
    ],
    prazos: [
      {
        id: 10,
        processId: 1,
        dueDate: new Date("2026-11-20T00:00:00.000Z"),
        completedAt: null,
        createdAt: antes,
        googleEventId: "g2",
      },
      {
        id: 11,
        processId: 1,
        dueDate: new Date("2026-11-20T03:00:00.000Z"),
        completedAt: null,
        createdAt: antes,
        googleEventId: null,
      },
      {
        id: 12,
        processId: 2,
        dueDate: new Date("2026-11-20T15:00:00.000Z"),
        completedAt: null,
        createdAt: depois,
        googleEventId: null,
      },
    ],
  };
}
