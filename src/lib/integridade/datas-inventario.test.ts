import { describe, expect, it } from "vitest";
import {
  CORTE_AUDIENCIA,
  CORTE_PRAZO_LEGADO,
  classificarAudiencia,
  classificarPrazo,
  dadosSinteticos,
  padraoUtc,
  paraCsv,
  resumir,
  resumoMarkdown,
  type AudienciaRow,
  type PrazoRow,
} from "./datas-inventario";

const AGORA = new Date("2026-10-26T15:00:00.000Z");
const ANTES = new Date("2026-08-15T12:00:00.000Z");
const DEPOIS = new Date("2026-10-05T12:00:00.000Z");

const audiencia = (over: Partial<AudienciaRow> = {}): AudienciaRow => ({
  id: 1,
  processId: 7,
  date: new Date("2026-11-10T14:00:00.000Z"),
  allDay: false,
  status: "agendada",
  createdAt: ANTES,
  googleEventId: null,
  processNumber: "00000000000000000000",
  ...over,
});

const prazo = (over: Partial<PrazoRow> = {}): PrazoRow => ({
  id: 1,
  processId: 7,
  dueDate: new Date("2026-11-20T00:00:00.000Z"),
  completedAt: null,
  createdAt: ANTES,
  googleEventId: null,
  processNumber: "00000000000000000000",
  ...over,
});

describe("padraoUtc", () => {
  it.each([
    ["2026-11-20T00:00:00.000Z", "00:00Z"],
    ["2026-11-20T03:00:00.000Z", "03:00Z"],
    ["2026-11-20T12:00:00.000Z", "12:00Z"],
    ["2026-11-20T15:00:00.000Z", "15:00Z"],
    ["2026-11-20T14:00:00.000Z", "outro"],
    ["2026-11-20T15:00:30.000Z", "outro"],
  ])("%s -> %s", (iso, esperado) => {
    expect(padraoUtc(new Date(iso))).toBe(esperado);
  });
});

describe("classificarAudiencia (H1)", () => {
  it("marca audiência de horário gravada antes da correção", () => {
    const [item] = classificarAudiencia(audiencia(), AGORA);
    expect(item.grupo).toBe("H1");
    expect(item.futuroOuAberto).toBe(true);
    expect(item.exibidoHojeSp).toBe("10/11/2026 11:00");
    expect(item.sinais).toContain("gravada_antes_da_correcao");
    expect(item.sinais).toContain("hora_utc_parece_comercial");
  });

  it("ignora audiência criada depois do corte e dia inteiro", () => {
    expect(
      classificarAudiencia(audiencia({ createdAt: DEPOIS }), AGORA),
    ).toEqual([]);
    expect(classificarAudiencia(audiencia({ allDay: true }), AGORA)).toEqual(
      [],
    );
  });

  it("o corte é exclusivo", () => {
    expect(
      classificarAudiencia(audiencia({ createdAt: CORTE_AUDIENCIA }), AGORA),
    ).toEqual([]);
  });

  it("passada ou realizada não é futuro/aberta", () => {
    const passada = audiencia({ date: new Date("2026-09-01T14:00:00.000Z") });
    expect(classificarAudiencia(passada, AGORA)[0].futuroOuAberto).toBe(false);
    const realizada = audiencia({ status: "realizada" });
    expect(classificarAudiencia(realizada, AGORA)[0].futuroOuAberto).toBe(
      false,
    );
  });

  it("sinaliza hora de SP antes das 07h (03:00Z = 00:00 SP)", () => {
    const [item] = classificarAudiencia(
      audiencia({ date: new Date("2026-11-10T03:00:00.000Z") }),
      AGORA,
    );
    expect(item.sinais).toContain("hora_sp_antes_das_07");
  });

  it("não expõe o CNJ quando a linha não o traz", () => {
    const [item] = classificarAudiencia(
      audiencia({ processNumber: undefined }),
      AGORA,
    );
    expect(item.processNumber).toBe("");
  });
});

describe("classificarPrazo (H2/H3)", () => {
  it("prazo legado 00:00Z com Google cai em H2 e H3", () => {
    const itens = classificarPrazo(prazo({ googleEventId: "g" }), AGORA);
    expect(itens.map((i) => i.grupo)).toEqual(["H2", "H3"]);
    expect(itens[0].sinais).toContain("google_pode_estar_um_dia_antes");
    expect(itens[0].exibidoHojeSp).toBe("2026-11-20");
    expect(itens[0].googleEvent).toBe(true);
  });

  it("prazo 03:00Z criado no período de exibição errada cai só em H3", () => {
    const itens = classificarPrazo(
      prazo({ dueDate: new Date("2026-11-20T03:00:00.000Z") }),
      AGORA,
    );
    expect(itens.map((i) => i.grupo)).toEqual(["H3"]);
  });

  it("prazo 15:00Z criado depois do corte não entra", () => {
    expect(
      classificarPrazo(
        prazo({
          dueDate: new Date("2026-11-20T15:00:00.000Z"),
          createdAt: DEPOIS,
        }),
        AGORA,
      ),
    ).toEqual([]);
  });

  it("00:00Z criado depois de H2 mas antes de H3 só entra em H3", () => {
    const createdAt = new Date(CORTE_PRAZO_LEGADO.getTime() + 60_000);
    expect(
      classificarPrazo(prazo({ createdAt }), AGORA).map((i) => i.grupo),
    ).toEqual(["H3"]);
  });

  it("concluído ou vencido não é futuro/aberto; vence hoje ainda é", () => {
    const concluido = prazo({ completedAt: new Date("2026-09-01T00:00:00Z") });
    expect(classificarPrazo(concluido, AGORA)[0].futuroOuAberto).toBe(false);
    const vencido = prazo({ dueDate: new Date("2026-10-01T00:00:00.000Z") });
    expect(classificarPrazo(vencido, AGORA)[0].futuroOuAberto).toBe(false);
    const hoje = prazo({ dueDate: new Date("2026-10-26T00:00:00.000Z") });
    expect(classificarPrazo(hoje, AGORA)[0].futuroOuAberto).toBe(true);
  });
});

describe("relatório", () => {
  const dados = dadosSinteticos();
  const itens = [
    ...dados.audiencias.flatMap((r) => classificarAudiencia(r, AGORA)),
    ...dados.prazos.flatMap((r) => classificarPrazo(r, AGORA)),
  ];

  it("modo sintético cobre os grupos esperados", () => {
    const resumo = resumir(itens);
    expect(resumo.porGrupo).toEqual({ H1: 2, H2: 1, H3: 2 });
    expect(resumo.futuroOuAbertoPorGrupo).toEqual({ H1: 1, H2: 1, H3: 2 });
    expect(resumo.comGoogleEvent).toEqual({ H1: 1, H2: 1, H3: 1 });
    expect(resumo.porGrupoEPadrao["H3 00:00Z"]).toBe(1);
    expect(resumo.porGrupoEPadrao["H3 03:00Z"]).toBe(1);
  });

  it("CSV não traz título, descrição, nome nem CNJ por padrão", () => {
    const csv = paraCsv(itens);
    const [cabecalho] = csv.split("\n");
    expect(cabecalho).not.toMatch(/title|descri|nome|name|notes/i);
    expect(csv).not.toContain("00000000000000000000");
    expect(csv.split("\n").length).toBe(itens.length + 2);
  });

  it("resumo em markdown só tem contagens (sem ids)", () => {
    const md = resumoMarkdown(resumir(itens), {
      geradoEm: AGORA,
      banco: "n/a",
      modo: "sintético",
      periodo: "tudo",
    });
    expect(md).toContain("Nenhuma escrita foi feita");
    expect(md).toContain("| H1 |");
    expect(md).not.toMatch(/g1|g2/);
  });
});
