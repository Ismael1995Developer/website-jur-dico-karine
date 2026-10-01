/**
 * Cenários PUROS do bundle Trabalhista v1: `decide()` percorre a árvore de
 * verdade (sem banco). Os subfluxos são exercitados com o contexto que a
 * raiz declarou no SPAWN — exatamente o que o runtime entrega ao filho.
 */
import { describe, expect, it } from "vitest";
import {
  compileWorkflowDefinition,
  type CompiledWorkflowDefinition,
} from "../../definition/compile";
import type { JsonObject } from "../../definition/types";
import { decide } from "../../engine/decide";
import { workflowKeys } from "../../engine/keys";
import type { WorkflowSignalInput } from "../../engine/signals";
import {
  initialWorkflowState,
  type DecisionResult,
  type RequestedEffect,
  type WorkflowState,
} from "../../engine/types";
import {
  AUDIENCIA_DEFINITION,
  PERICIA_DEFINITION,
  RECURSO_DEFINITION,
  TRABALHISTA_DEFINITION,
} from ".";

const NOW = new Date("2026-10-01T12:00:00.000Z");
const DEF = {
  trabalhista: compileWorkflowDefinition(TRABALHISTA_DEFINITION),
  pericia: compileWorkflowDefinition(PERICIA_DEFINITION),
  recurso: compileWorkflowDefinition(RECURSO_DEFINITION),
  audiencia: compileWorkflowDefinition(AUDIENCIA_DEFINITION),
};

type Spawn = Extract<RequestedEffect, { kind: "SPAWN_SUBFLOW" }>;
const ACTOR = { source: "USER", actorId: 7 } as const;

/** Um caso em memória: aplica sinais com decide() e guarda o estado. */
class Caso {
  state: WorkflowState;
  last!: DecisionResult;
  private seq = 0;

  constructor(
    readonly definition: CompiledWorkflowDefinition,
    context: JsonObject = {},
  ) {
    this.state = initialWorkflowState(context);
    this.send({
      type: "START",
      signalKey: workflowKeys.start(),
      source: "SYSTEM",
    });
  }

  send(signal: WorkflowSignalInput): DecisionResult {
    const result = decide({
      definition: this.definition,
      state: this.state,
      signal,
      now: NOW,
    });
    this.state = {
      ...this.state,
      status: result.status,
      currentNodeKey: result.toNodeKey,
      boardColumn: result.boardColumn,
      nodeVisit: result.nodeVisit,
      visits: result.visits,
      context: result.context,
      lockVersion: result.lockVersion,
    };
    this.last = result;
    return result;
  }

  get no() {
    return this.state.currentNodeKey!;
  }
  get ctx() {
    return this.state.context;
  }
  private id() {
    return ++this.seq;
  }

  concluir(payload?: JsonObject) {
    return this.send({
      type: "TASK_COMPLETED",
      signalKey: workflowKeys.taskCompleted(this.id()),
      taskRef: workflowKeys.taskRef(this.no, this.state.nodeVisit),
      ...ACTOR,
      ...(payload && { payload }),
    });
  }
  responder(
    optionKey: string,
    extra: { otherText?: string; payload?: JsonObject } = {},
  ) {
    return this.send({
      type: "DECISION_ANSWERED",
      signalKey: workflowKeys.decision(this.no, this.state.nodeVisit),
      nodeKey: this.no,
      nodeVisit: this.state.nodeVisit,
      optionKey,
      ...ACTOR,
      ...extra,
    });
  }
  /** Como ingestJudicialEvent entrega: payload do evento em `data`. */
  judicial(eventType: string, data: JsonObject = {}) {
    const id = this.id();
    return this.send({
      type: "JUDICIAL_EVENT",
      signalKey: workflowKeys.judicialEvent(id),
      eventType,
      judicialEventId: id,
      source: "API",
      payload: { judicialEventId: id, data },
    });
  }
  dominio(eventType: string, payload: JsonObject = {}) {
    return this.send({
      type: "DOMAIN_EVENT",
      signalKey: workflowKeys.domainEvent(eventType, this.id()),
      eventType,
      payload,
      source: "SYSTEM",
    });
  }
  acao(action: string, payload?: JsonObject) {
    return this.send({
      type: "GLOBAL_ACTION",
      signalKey: workflowKeys.globalAction(action, `req-${this.id()}`),
      action,
      ...ACTOR,
      ...(payload && { payload }),
    });
  }
  /** SUBFLOW_ENDED de um filho "dispara e segue" (como o runtime entrega). */
  filhoTerminou(subflowKey: string, outcome: string, childInstanceId: number) {
    return this.send({
      type: "SUBFLOW_ENDED",
      signalKey: `subflow-ended:${childInstanceId}:${this.id()}`,
      subflowKey,
      spawnRef: `on:filho:${childInstanceId}`,
      outcome,
      childInstanceId,
      source: "SYSTEM",
    });
  }

  spawns(result = this.last): Spawn[] {
    return result.effects.filter(
      (effect): effect is Spawn => effect.kind === "SPAWN_SUBFLOW",
    );
  }
  kinds(result = this.last) {
    return result.effects.map((effect) => effect.kind);
  }
}

const rejects = (fn: () => unknown, code: string) =>
  expect(fn).toThrowError(expect.objectContaining({ code }));

/** Caminho completo até a fase de conhecimento. */
function ateConhecimento(): Caso {
  const c = new Caso(DEF.trabalhista);
  c.responder("SEGUIR");
  c.concluir();
  c.concluir({
    contractId: 11,
    processId: 21,
    procuracao: true,
    hipossuficiencia: false,
  });
  c.concluir();
  c.responder("APROVADA");
  c.concluir({ rito: "ORDINARIO", segredoJustica: false });
  expect(c.no).toBe("FASE_CONHECIMENTO");
  return c;
}

const DATA_AUDIENCIA = {
  dataHora: "2026-11-10T14:00:00.000Z",
  tipo: "INSTRUCAO",
  local: "1ª Vara do Trabalho",
  modalidade: "PRESENCIAL",
  link: null,
};

describe("Trabalhista v1 — análise, contratação e inicial", () => {
  it("A. START cai na análise", () => {
    const c = new Caso(DEF.trabalhista);
    expect(c.state).toMatchObject({
      status: "ACTIVE",
      currentNodeKey: "ANALISE_VIABILIDADE",
      boardColumn: "ANALISE",
    });
    expect(c.last.steps.map((s) => s.toNodeKey)).toEqual([
      "ENTRADA",
      "ANALISE_VIABILIDADE",
    ]);
  });

  it("B. NAO_SEGUIR exige motivo e encerra como NAO_SEGUIR (sem mexer em processo)", () => {
    const c = new Caso(DEF.trabalhista);
    rejects(() => c.responder("NAO_SEGUIR"), "OTHER_TEXT_REQUIRED");
    c.responder("NAO_SEGUIR", { otherText: "Pretensão prescrita" });
    expect(c.state).toMatchObject({
      status: "CLOSED",
      currentNodeKey: "NAO_SEGUIU",
      boardColumn: "ENCERRADO",
    });
    expect(c.last.closeReason).toBe("NAO_SEGUIR");
    expect(c.ctx.analise).toEqual({
      decisao: "NAO_SEGUIR",
      motivo: "Pretensão prescrita",
    });
    expect(c.kinds()).toEqual([]);
  });

  it("C. SEGUIR → documentos (não bloqueia) → contratação → elaborar → revisar", () => {
    const c = new Caso(DEF.trabalhista);
    c.responder("SEGUIR");
    expect(c.no).toBe("DOCUMENTOS_INICIAIS");
    const [docs] = c.last.effects;
    expect(docs).toMatchObject({
      kind: "CREATE_TASK",
      effectKey: "task:DOCUMENTOS_INICIAIS:1",
    });
    expect(
      (
        docs as Extract<RequestedEffect, { kind: "CREATE_TASK" }>
      ).params.checklist.every((i) => !i.required),
    ).toBe(true);

    c.concluir(); // sem nenhum documento marcado
    expect(c.no).toBe("CONTRATACAO");
    c.concluir({
      contractId: 11,
      processId: 21,
      procuracao: true,
      hipossuficiencia: false,
    });
    expect(c.no).toBe("ELABORAR_INICIAL");
    expect(c.ctx.contratacao).toEqual({
      contractId: 11,
      processId: 21,
      procuracao: true,
      hipossuficiencia: false,
    });
    expect(c.last.effects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "CREATE_REMINDER",
          params: {
            title: "Conferir a configuração de honorários do processo",
          },
        }),
        expect.objectContaining({
          kind: "CREATE_TASK",
          effectKey: "task:ELABORAR_INICIAL:1",
        }),
      ]),
    );
    c.concluir();
    expect(c.state).toMatchObject({
      currentNodeKey: "REVISAR_INICIAL",
      boardColumn: "PRE_PROCESSO",
    });
  });

  it("D. revisão AJUSTES (texto obrigatório) ⇒ nova elaboração, nova tarefa", () => {
    const c = new Caso(DEF.trabalhista);
    c.responder("SEGUIR");
    c.concluir();
    c.concluir({});
    c.concluir();
    rejects(() => c.responder("AJUSTES"), "OTHER_TEXT_REQUIRED");
    c.responder("AJUSTES", { otherText: "Incluir pedido de horas extras" });
    expect(c.state).toMatchObject({
      currentNodeKey: "ELABORAR_INICIAL",
      nodeVisit: 2,
    });
    expect(c.last.effects).toContainEqual(
      expect.objectContaining({
        kind: "CREATE_TASK",
        effectKey: "task:ELABORAR_INICIAL:2",
      }),
    );
    expect(c.ctx.revisaoInicial).toEqual({
      resultado: "AJUSTES",
      ajustes: "Incluir pedido de horas extras",
    });
    c.concluir();
    expect(c.state).toMatchObject({
      currentNodeKey: "REVISAR_INICIAL",
      nodeVisit: 2,
    });
  });

  it("E. revisão APROVADA → protocolo (rito/segredo no contexto) → conhecimento", () => {
    const c = ateConhecimento();
    expect(c.state.boardColumn).toBe("EM_ANDAMENTO");
    expect(c.ctx.processo).toEqual({
      rito: "ORDINARIO",
      segredoJustica: false,
    });
  });
});

describe("Trabalhista v1 — incidentes na fase de conhecimento", () => {
  it("F. AUDIENCIA_DESIGNADA ⇒ a raiz fica na fase e dispara audiência com os dados do evento", () => {
    const c = ateConhecimento();
    const visit = c.state.nodeVisit;
    c.judicial("AUDIENCIA_DESIGNADA", DATA_AUDIENCIA);
    expect(c.state).toMatchObject({
      currentNodeKey: "FASE_CONHECIMENTO",
      nodeVisit: visit + 1,
    });
    const [spawn] = c.spawns();
    expect(spawn.params).toEqual({
      spawnRef: spawn.effectKey,
      definitionKey: "audiencia",
      subflowKey: "AUDIENCIA",
      waitForEnd: false,
      context: {
        audiencia: {
          origem: "EVENTO_JUDICIAL",
          judicialEventId: expect.any(Number),
          ...DATA_AUDIENCIA,
        },
      },
    });
  });

  it("G. duas audiências ⇒ dois spawns independentes; audiência do módulo leva o hearingId", () => {
    const c = ateConhecimento();
    const first = c.spawns(
      c.judicial("AUDIENCIA_DESIGNADA", DATA_AUDIENCIA),
    )[0];
    const second = c.spawns(
      c.judicial("AUDIENCIA_DESIGNADA", { ...DATA_AUDIENCIA, tipo: "UNA" }),
    )[0];
    expect(first.effectKey).not.toBe(second.effectKey);
    expect(
      [first, second].map(
        (s) => (s.params.context.audiencia as JsonObject).tipo,
      ),
    ).toEqual(["INSTRUCAO", "UNA"]);

    const fromModule = c.spawns(
      c.dominio("AUDIENCIA_AGENDADA", {
        hearingId: 55,
        tipo: "INICIAL_CONCILIACAO",
        dataHora: "2026-12-01T13:00:00.000Z",
      }),
    )[0];
    expect(fromModule.params.context).toEqual({
      audiencia: {
        origem: "MODULO_AUDIENCIAS",
        hearingId: 55,
        tipo: "INICIAL_CONCILIACAO",
        dataHora: "2026-12-01T13:00:00.000Z",
      },
    });
  });

  it("H. PERICIA_DESIGNADA ⇒ dispara perícia com tipo e data", () => {
    const c = ateConhecimento();
    c.judicial("PERICIA_DESIGNADA", {
      tipo: "MEDICA",
      dataHora: "2026-11-20T09:00:00.000Z",
    });
    expect(c.no).toBe("FASE_CONHECIMENTO");
    const [spawn] = c.spawns();
    expect(spawn.params).toMatchObject({
      definitionKey: "pericia",
      subflowKey: "PERICIA",
      waitForEnd: false,
      context: {
        pericia: {
          origem: "EVENTO_JUDICIAL",
          designada: true,
          tipo: "MEDICA",
          dataHora: "2026-11-20T09:00:00.000Z",
          local: null,
        },
      },
    });
  });

  it("I. duas perícias coexistem (cada filho segue sozinho)", () => {
    const c = ateConhecimento();
    const medica = c.spawns(
      c.judicial("PERICIA_DESIGNADA", { tipo: "MEDICA" }),
    )[0];
    const insalubridade = c.spawns(
      c.judicial("PERICIA_DESIGNADA", { tipo: "INSALUBRIDADE" }),
    )[0];
    expect(medica.effectKey).not.toBe(insalubridade.effectKey);

    const filhos = [medica, insalubridade].map(
      (s) => new Caso(DEF.pericia, s.params.context),
    );
    expect(
      filhos.map((f) => [f.no, (f.ctx.pericia as JsonObject).tipo]),
    ).toEqual([
      ["PREPARAR_PERICIA", "MEDICA"],
      ["PREPARAR_PERICIA", "INSALUBRIDADE"],
    ]);
    filhos[0].concluir();
    expect(filhos.map((f) => f.no)).toEqual(["QUESITOS", "PREPARAR_PERICIA"]);
    expect(c.no).toBe("FASE_CONHECIMENTO");
  });
});

describe("Trabalhista v1 — sentença, recursos e trânsito", () => {
  it("J. sentença favorável → não recorrer → trânsito → destino (sem decisão automática)", () => {
    const c = ateConhecimento();
    c.judicial("SENTENCA");
    expect(c.no).toBe("RESULTADO_SENTENCA");
    c.responder("FAVORAVEL");
    c.responder("NAO_RECORRER");
    expect(c.no).toBe("AGUARDANDO_TRANSITO");
    c.judicial("TRANSITO_JULGADO");
    expect(c.state).toMatchObject({
      status: "ACTIVE",
      currentNodeKey: "DESTINO_POS_TRANSITO",
    });
    expect(c.ctx.sentenca).toEqual({
      resultado: "FAVORAVEL",
      recurso: "NAO_RECORRER",
    });
    expect(c.kinds()).toEqual([]);
  });

  it("K. sentença desfavorável → recorrer ⇒ FASE_RECURSAL + peça recursal (INTERPOSTO)", () => {
    const c = ateConhecimento();
    c.judicial("SENTENCA");
    c.responder("DESFAVORAVEL");
    c.responder("RECORRER", { payload: { tipo: "ORDINARIO" } });
    expect(c.state).toMatchObject({
      currentNodeKey: "FASE_RECURSAL",
      boardColumn: "RECURSAL",
    });
    expect(c.spawns()[0].params).toMatchObject({
      definitionKey: "recurso",
      subflowKey: "RECURSO",
      context: {
        recurso: { origem: "SENTENCA", modo: "INTERPOSTO", tipo: "ORDINARIO" },
      },
    });
  });

  it("L. decisão recursal → recorrer de novo ⇒ loop; depois não recorrer", () => {
    const c = ateConhecimento();
    c.judicial("SENTENCA");
    c.responder("DESFAVORAVEL");
    c.responder("RECORRER");
    c.judicial("DECISAO_RECURSAL");
    expect(c.no).toBe("RESULTADO_RECURSAL");
    c.responder("PARCIALMENTE_FAVORAVEL");
    c.responder("RECORRER");
    expect(c.state).toMatchObject({
      currentNodeKey: "FASE_RECURSAL",
      nodeVisit: 2,
    });
    expect(c.spawns()[0].params.context).toEqual({
      recurso: { origem: "DECISAO_RECURSAL", modo: "INTERPOSTO", tipo: null },
    });
    c.judicial("DECISAO_RECURSAL");
    c.responder("DESFAVORAVEL");
    expect(c.state).toMatchObject({
      currentNodeKey: "DECIDIR_NOVO_RECURSO",
      nodeVisit: 2,
    });
    c.responder("NAO_RECORRER");
    expect(c.no).toBe("AGUARDANDO_TRANSITO");
    expect(c.ctx.recursal).toEqual({ ultimoResultado: "DESFAVORAVEL" });
  });

  it("M. recurso da parte contrária ⇒ contrarrazões (na fase recursal ou aguardando trânsito)", () => {
    const c = ateConhecimento();
    c.judicial("SENTENCA");
    c.responder("FAVORAVEL");
    c.responder("NAO_RECORRER");
    c.judicial("RECURSO_PARTE_CONTRARIA", { tipo: "ORDINARIO" });
    expect(c.no).toBe("FASE_RECURSAL");
    expect(c.spawns()[0].params.context).toMatchObject({
      recurso: {
        origem: "RECURSO_PARTE_CONTRARIA",
        modo: "CONTRARRAZOES",
        tipo: "ORDINARIO",
      },
    });
    c.judicial("RECURSO_PARTE_CONTRARIA", { tipo: "REVISTA" });
    expect(c.no).toBe("FASE_RECURSAL");
    expect(c.spawns()).toHaveLength(1);
  });
});

describe("Trabalhista v1 — liquidação e execução", () => {
  it("N. trânsito → liquidar → cálculos ⇄ manifestação → homologação → execução", () => {
    const c = ateConhecimento();
    c.judicial("SENTENCA");
    c.responder("FAVORAVEL");
    c.responder("NAO_RECORRER");
    c.judicial("TRANSITO_JULGADO");
    c.responder("LIQUIDAR");
    expect(c.state).toMatchObject({
      currentNodeKey: "CALCULOS_LIQUIDACAO",
      boardColumn: "LIQUIDACAO",
    });
    c.concluir();
    expect(c.no).toBe("AGUARDANDO_HOMOLOGACAO");
    c.judicial("INTIMACAO_CALCULOS");
    expect(c.no).toBe("MANIFESTAR_CALCULOS");
    c.concluir();
    expect(c.state).toMatchObject({
      currentNodeKey: "AGUARDANDO_HOMOLOGACAO",
      nodeVisit: 2,
    });
    c.judicial("HOMOLOGACAO_CALCULOS");
    expect(c.state).toMatchObject({
      currentNodeKey: "INICIO_EXECUCAO",
      boardColumn: "EXECUCAO",
    });
  });

  it("N. destinos alternativos: executar direto, improcedente (finalizado), sem valores (texto, sem status)", () => {
    const destino = () => {
      const c = new Caso(DEF.trabalhista, { entrada: { fase: "RECURSAL" } });
      c.judicial("TRANSITO_JULGADO");
      return c;
    };
    expect(destino().responder("EXECUTAR").toNodeKey).toBe("INICIO_EXECUCAO");

    const improcedente = destino();
    improcedente.responder("IMPROCEDENTE");
    expect(improcedente.last).toMatchObject({
      status: "CLOSED",
      closeReason: "IMPROCEDENTE_DEFINITIVO",
    });
    expect(improcedente.last.effects).toEqual([
      expect.objectContaining({
        kind: "SET_PROCESS_STATUS",
        params: { status: "finalizado" },
      }),
    ]);

    const semValores = destino();
    rejects(() => semValores.responder("SEM_VALORES"), "OTHER_TEXT_REQUIRED");
    semValores.responder("SEM_VALORES", {
      otherText: "Apenas obrigação de fazer",
    });
    expect(semValores.last).toMatchObject({
      closeReason: "OUTRO",
      effects: [],
    });
  });

  it("O. execução sem pagamento → providência → ato executivo → nova providência (nova tarefa)", () => {
    const c = new Caso(DEF.trabalhista, { entrada: { fase: "LIQUIDACAO" } });
    c.judicial("HOMOLOGACAO_CALCULOS");
    c.responder("NAO_PAGO");
    expect(c.no).toBe("PROVIDENCIAS_EXECUTIVAS");
    c.concluir();
    expect(c.no).toBe("AGUARDANDO_EXECUCAO");
    c.judicial("ATO_EXECUTIVO", {
      medida: "BLOQUEIO",
      resultado: "INFRUTIFERO",
    });
    expect(c.no).toBe("AVALIAR_ATO_EXECUTIVO");
    c.responder("NOVA_PROVIDENCIA");
    expect(c.state).toMatchObject({
      currentNodeKey: "PROVIDENCIAS_EXECUTIVAS",
      nodeVisit: 2,
    });
    expect(c.last.effects).toContainEqual(
      expect.objectContaining({
        kind: "CREATE_TASK",
        effectKey: "task:PROVIDENCIAS_EXECUTIVAS:2",
      }),
    );
    c.concluir();
    c.judicial("IMPUGNACAO_EXECUCAO");
    expect(c.no).toBe("MANIFESTAR_EXECUCAO");
    c.concluir();
    expect(c.no).toBe("AGUARDANDO_EXECUCAO");
  });

  it("P. pagamento parcial volta a acompanhar a execução", () => {
    const c = new Caso(DEF.trabalhista, { entrada: { fase: "EXECUCAO" } });
    c.judicial("PAGAMENTO");
    expect(c.no).toBe("CONFERIR_PAGAMENTO");
    c.concluir();
    c.responder("PARCIAL");
    expect(c.state).toMatchObject({
      status: "ACTIVE",
      currentNodeKey: "AGUARDANDO_EXECUCAO",
    });
  });

  it("Q. pagamento total ⇒ ENCERRADO_GANHO_PAGO (processo finalizado)", () => {
    const c = new Caso(DEF.trabalhista, { entrada: { fase: "LIQUIDACAO" } });
    c.judicial("HOMOLOGACAO_CALCULOS");
    c.responder("PAGO");
    expect(c.no).toBe("CONFERIR_PAGAMENTO");
    c.concluir();
    c.responder("SIM");
    expect(c.last).toMatchObject({
      status: "CLOSED",
      toNodeKey: "ENCERRADO_GANHO_PAGO",
      closeReason: "GANHO_PAGO",
    });
    expect(c.last.effects).toContainEqual(
      expect.objectContaining({
        kind: "SET_PROCESS_STATUS",
        params: { status: "finalizado" },
      }),
    );
  });
});

describe("Trabalhista v1 — acordo", () => {
  /** Até ELABORAR_INICIAL (contrato assinado, ainda sem protocolo). */
  function aposContrato() {
    const c = new Caso(DEF.trabalhista);
    c.responder("SEGUIR");
    c.concluir();
    c.concluir({ contractId: 11, processId: 21 });
    expect(c.no).toBe("ELABORAR_INICIAL");
    return c;
  }

  it("R. acordo antes do protocolo ⇒ AGUARDANDO_QUITACAO, guardando fase/nó de origem", () => {
    const c = aposContrato();
    c.dominio("ACORDO_REGISTRADO", { agreementId: 5 });
    expect(c.state).toMatchObject({
      currentNodeKey: "AGUARDANDO_QUITACAO",
      boardColumn: "ACORDO",
    });
    expect(c.ctx.acordo).toEqual({
      faseOrigem: "PRE_PROCESSO",
      nodeOrigem: "ELABORAR_INICIAL",
      agreementId: 5,
    });
    // A tarefa aberta é superada; o lembrete de conferir o acordo é criado.
    expect(c.kinds()).toEqual(["COMPLETE_TASK", "CREATE_REMINDER"]);

    // Antes do contrato não há processo: acordo não é aceito.
    const antes = new Caso(DEF.trabalhista);
    antes.responder("SEGUIR");
    rejects(
      () => antes.dominio("ACORDO_REGISTRADO", { agreementId: 6 }),
      "NOT_ACCEPTED",
    );
  });

  it("S. acordo depois do protocolo (registrado ou homologado) ⇒ AGUARDANDO_QUITACAO", () => {
    const c = ateConhecimento();
    c.dominio("ACORDO_REGISTRADO", { agreementId: 8 });
    expect(c.ctx.acordo).toEqual({
      faseOrigem: "EM_ANDAMENTO",
      nodeOrigem: "FASE_CONHECIMENTO",
      agreementId: 8,
    });

    const recursal = new Caso(DEF.trabalhista, {
      entrada: { fase: "RECURSAL" },
    });
    recursal.judicial("ACORDO_HOMOLOGADO");
    expect(recursal.no).toBe("AGUARDANDO_QUITACAO");
    expect(recursal.ctx.acordo).toEqual({
      faseOrigem: "RECURSAL",
      nodeOrigem: "FASE_RECURSAL",
      homologado: true,
    });
  });

  it("T. acordo quitado ⇒ ENCERRADO_ACORDO (processo finalizado); novo registro só atualiza o contexto", () => {
    const c = ateConhecimento();
    c.dominio("ACORDO_REGISTRADO", { agreementId: 8 });
    c.dominio("ACORDO_REGISTRADO", { agreementId: 9 });
    expect(c.state).toMatchObject({
      currentNodeKey: "AGUARDANDO_QUITACAO",
      status: "ACTIVE",
    });
    expect((c.ctx.acordo as JsonObject).agreementId).toBe(9);
    c.dominio("ACORDO_QUITADO");
    expect(c.last).toMatchObject({
      status: "CLOSED",
      closeReason: "ACORDO_QUITADO",
    });
    expect(c.last.effects).toEqual([
      expect.objectContaining({
        kind: "SET_PROCESS_STATUS",
        params: { status: "finalizado" },
      }),
    ]);
  });

  it("U. acordo descumprido ⇒ decisão de providência (nunca execução direta)", () => {
    const c = ateConhecimento();
    c.dominio("ACORDO_REGISTRADO", { agreementId: 8 });
    c.dominio("ACORDO_DESCUMPRIDO");
    expect(c.state).toMatchObject({
      currentNodeKey: "DECIDIR_PROVIDENCIA_ACORDO",
      boardColumn: "ACORDO",
    });
    expect(c.kinds()).toEqual([]);
  });

  it("V. descumprido → retomar a elaboração (nova tarefa)", () => {
    const c = aposContrato();
    c.dominio("ACORDO_REGISTRADO", { agreementId: 5 });
    c.dominio("ACORDO_DESCUMPRIDO");
    c.responder("RETOMAR_ELABORACAO");
    expect(c.state).toMatchObject({
      currentNodeKey: "ELABORAR_INICIAL",
      nodeVisit: 2,
    });
    expect(c.last.effects).toContainEqual(
      expect.objectContaining({
        kind: "CREATE_TASK",
        effectKey: "task:ELABORAR_INICIAL:2",
      }),
    );
    expect((c.ctx.acordo as JsonObject).providencia).toBe("RETOMAR_ELABORACAO");
  });

  it("W. descumprido → retomar a fase de conhecimento", () => {
    const c = ateConhecimento();
    c.dominio("ACORDO_REGISTRADO", { agreementId: 8 });
    c.dominio("ACORDO_DESCUMPRIDO");
    c.responder("RETOMAR_CONHECIMENTO");
    expect(c.state).toMatchObject({
      currentNodeKey: "FASE_CONHECIMENTO",
      status: "ACTIVE",
    });
  });

  it("X. descumprido → executar o acordo; OUTRA exige texto e volta a acompanhar o acordo", () => {
    const c = ateConhecimento();
    c.dominio("ACORDO_REGISTRADO", { agreementId: 8 });
    c.dominio("ACORDO_DESCUMPRIDO");
    c.responder("EXECUTAR_ACORDO");
    expect(c.no).toBe("PROVIDENCIAS_EXECUTIVAS");

    const outra = ateConhecimento();
    outra.dominio("ACORDO_REGISTRADO", { agreementId: 8 });
    outra.dominio("ACORDO_DESCUMPRIDO");
    rejects(() => outra.responder("OUTRA"), "OTHER_TEXT_REQUIRED");
    outra.responder("OUTRA", { otherText: "Aguardar nova proposta" });
    expect(outra.no).toBe("AGUARDANDO_QUITACAO");
    expect(outra.last.effects).toEqual([
      expect.objectContaining({
        kind: "CREATE_REMINDER",
        params: { title: "Definir a providência do acordo descumprido" },
      }),
    ]);
    // Renegociação a partir da decisão preserva a origem do 1º acordo.
    const reneg = ateConhecimento();
    reneg.dominio("ACORDO_REGISTRADO", { agreementId: 8 });
    reneg.dominio("ACORDO_DESCUMPRIDO");
    reneg.dominio("ACORDO_REGISTRADO", { agreementId: 12 });
    expect(reneg.ctx.acordo).toMatchObject({
      faseOrigem: "EM_ANDAMENTO",
      agreementId: 12,
    });
  });
});

describe("Trabalhista v1 — encerramentos e suspensão", () => {
  it("Y. desistência exige motivo; encerra como DESISTENCIA (processo arquivado)", () => {
    const c = ateConhecimento();
    rejects(() => c.acao("DESISTENCIA"), "NOT_ACCEPTED");
    c.acao("DESISTENCIA", {
      motivo: "Cliente desistiu da ação",
      origem: "CLIENTE",
    });
    expect(c.last).toMatchObject({
      status: "CLOSED",
      toNodeKey: "ENCERRADO_DESISTENCIA",
      closeReason: "DESISTENCIA",
    });
    expect(c.last.effects).toEqual([
      expect.objectContaining({
        kind: "SET_PROCESS_STATUS",
        params: { status: "arquivado" },
      }),
    ]);
    expect(c.ctx.encerramento).toEqual({
      motivo: "Cliente desistiu da ação",
      origem: "CLIENTE",
    });
  });

  it("Y. arquivamento/prescrição só depois do protocolo; OUTRO não mexe no processo", () => {
    const antes = new Caso(DEF.trabalhista);
    antes.responder("SEGUIR");
    rejects(
      () => antes.acao("ENCERRAR_ARQUIVAMENTO", { motivo: "x" }),
      "NOT_ACCEPTED",
    );

    const arquivar = ateConhecimento();
    arquivar.acao("ENCERRAR_ARQUIVAMENTO", { motivo: "Arquivado pelo juízo" });
    expect(arquivar.last.effects).toEqual([
      expect.objectContaining({ params: { status: "arquivado" } }),
    ]);
    const prescricao = ateConhecimento();
    prescricao.acao("ENCERRAR_PRESCRICAO", {
      motivo: "Prescrição reconhecida",
    });
    expect(prescricao.last).toMatchObject({ closeReason: "PRESCRICAO" });
    expect(prescricao.last.effects).toEqual([
      expect.objectContaining({ params: { status: "finalizado" } }),
    ]);
    antes.acao("ENCERRAR_OUTRO", { motivo: "Caso aberto em duplicidade" });
    expect(antes.last).toMatchObject({
      status: "CLOSED",
      closeReason: "OUTRO",
    });
    // Só fecha a tarefa aberta; nenhum SET_PROCESS_STATUS.
    expect(antes.kinds()).toEqual(["COMPLETE_TASK"]);
  });

  it("Z. suspensão (com motivo) mantém nó e visita; nada anda até retomar", () => {
    const c = ateConhecimento();
    const { currentNodeKey, nodeVisit } = c.state;
    rejects(() => c.acao("SUSPENDER"), "NOT_ACCEPTED");
    c.acao("SUSPENDER", { motivo: "Cliente viajando" });
    expect(c.state).toMatchObject({
      status: "PAUSED",
      currentNodeKey,
      nodeVisit,
    });
    rejects(() => c.judicial("SENTENCA"), "INSTANCE_PAUSED");
    c.acao("RETOMAR");
    expect(c.state).toMatchObject({
      status: "ACTIVE",
      currentNodeKey,
      nodeVisit,
    });
    c.judicial("SENTENCA");
    expect(c.no).toBe("RESULTADO_SENTENCA");
    // Desistência vale também com o caso suspenso.
    const suspenso = ateConhecimento();
    suspenso.acao("SUSPENDER", { motivo: "x" });
    suspenso.acao("DESISTENCIA", { motivo: "Encerrar mesmo suspenso" });
    expect(suspenso.state.status).toBe("CLOSED");
  });
});

describe("Subfluxos — audiência, perícia e recurso", () => {
  it("audiência designada: registra a Hearing, prepara conforme o tipo, redesignação e cancelamento", () => {
    const raiz = ateConhecimento();
    const ctx = raiz.spawns(
      raiz.judicial("AUDIENCIA_DESIGNADA", DATA_AUDIENCIA),
    )[0].params.context;
    const aud = new Caso(DEF.audiencia, ctx);
    expect(aud.last.steps.map((s) => s.toNodeKey)).toEqual([
      "ENTRADA",
      "REGISTRAR_AUDIENCIA",
      "ROTEAR_PREPARO",
      "PREPARAR_AUDIENCIA_INSTRUCAO",
    ]);
    expect(aud.last.effects).toContainEqual(
      expect.objectContaining({
        kind: "CREATE_HEARING",
        params: {
          date: DATA_AUDIENCIA.dataHora,
          type: "INSTRUCAO",
          location: DATA_AUDIENCIA.local,
          modality: "PRESENCIAL",
          link: null,
          judicialEventId: expect.any(Number),
        },
      }),
    );
    aud.concluir();
    aud.dominio("AUDIENCIA_REDESIGNADA", {
      dataHora: "2026-11-17T14:00:00.000Z",
    });
    expect(aud.no).toBe("AGUARDAR_AUDIENCIA");
    expect((aud.ctx.audiencia as JsonObject).dataHora).toBe(
      "2026-11-17T14:00:00.000Z",
    );
    expect(aud.kinds()).toEqual(["CREATE_REMINDER"]);

    // Já cadastrada no módulo: não cria outra Hearing; tipo simples.
    const doModulo = new Caso(DEF.audiencia, {
      audiencia: { hearingId: 55, tipo: "INICIAL_CONCILIACAO" },
    });
    expect(doModulo.no).toBe("PREPARAR_AUDIENCIA");
    expect(doModulo.kinds()).toEqual(["CREATE_TASK"]);
    doModulo.dominio("AUDIENCIA_CANCELADA");
    expect(doModulo.last).toMatchObject({
      status: "CLOSED",
      closeReason: "CANCELADA",
    });
    expect(doModulo.kinds()).toEqual(["COMPLETE_TASK"]);
  });

  it("AA. audiência com resultado PERICIA ⇒ a raiz dispara perícia, que aguarda a designação", () => {
    const raiz = ateConhecimento();
    const ctx = raiz.spawns(
      raiz.judicial("AUDIENCIA_DESIGNADA", DATA_AUDIENCIA),
    )[0].params.context;
    const aud = new Caso(DEF.audiencia, ctx);
    aud.concluir();
    aud.dominio("AUDIENCIA_REALIZADA");
    expect(aud.no).toBe("RESULTADO_AUDIENCIA");
    aud.responder("PERICIA");
    expect(aud.last).toMatchObject({
      status: "CLOSED",
      closeReason: "PERICIA",
    });

    // O runtime entrega SUBFLOW_ENDED(AUDIENCIA, outcome = closeReason).
    raiz.filhoTerminou("AUDIENCIA", "PERICIA", 501);
    expect(raiz.no).toBe("FASE_CONHECIMENTO");
    const [spawn] = raiz.spawns();
    expect(spawn.params).toMatchObject({
      definitionKey: "pericia",
      context: { pericia: { origem: "AUDIENCIA", audienciaInstanceId: 501 } },
    });
    const pericia = new Caso(DEF.pericia, spawn.params.context);
    expect(pericia.no).toBe("AGUARDANDO_DESIGNACAO");
    pericia.judicial("PERICIA_DESIGNADA", { tipo: "PERICULOSIDADE" });
    expect(pericia.no).toBe("PREPARAR_PERICIA");
    expect((pericia.ctx.pericia as JsonObject).tipo).toBe("PERICULOSIDADE");

    // ACORDO na audiência não move a raiz (só o módulo Acordos move).
    rejects(
      () => raiz.filhoTerminou("AUDIENCIA", "ACORDO", 502),
      "NOT_ACCEPTED",
    );
  });

  it("AB. audiência com INSTRUCAO_ENCERRADA atualiza o contexto da raiz", () => {
    const raiz = ateConhecimento();
    raiz.filhoTerminou("AUDIENCIA", "INSTRUCAO_ENCERRADA", 503);
    expect(raiz.no).toBe("FASE_CONHECIMENTO");
    expect(raiz.ctx.conhecimento).toEqual({
      instrucaoEncerrada: true,
      audienciaInstrucao: 503,
    });
    expect(raiz.kinds()).toEqual([]);
  });

  it("AC. perícia: laudo → impugnar → novo laudo → aceitar", () => {
    const p = new Caso(DEF.pericia, {
      pericia: { designada: true, tipo: "INSALUBRIDADE" },
    });
    expect(p.no).toBe("PREPARAR_PERICIA");
    p.concluir();
    expect(p.no).toBe("QUESITOS");
    p.concluir();
    p.dominio("PERICIA_REALIZADA");
    expect(p.no).toBe("AGUARDAR_LAUDO");
    p.judicial("LAUDO_JUNTADO");
    p.responder("IMPUGNAR");
    expect(p.no).toBe("MANIFESTAR_LAUDO");
    p.concluir();
    expect(p.no).toBe("AGUARDAR_DESFECHO");
    p.judicial("LAUDO_JUNTADO");
    expect(p.state).toMatchObject({
      currentNodeKey: "ANALISAR_LAUDO",
      nodeVisit: 2,
    });
    p.responder("ACEITAR");
    expect(p.last).toMatchObject({
      status: "CLOSED",
      closeReason: "CONCLUIDA",
    });

    // Tipo desconhecido ⇒ pergunta; OUTRA exige texto.
    const semTipo = new Caso(DEF.pericia, {
      pericia: { designada: true, tipo: "XYZ" },
    });
    expect(semTipo.no).toBe("DEFINIR_TIPO");
    rejects(() => semTipo.responder("OUTRA"), "OTHER_TEXT_REQUIRED");
    semTipo.responder("OUTRA", { otherText: "Grafotécnica" });
    expect(semTipo.ctx.pericia).toMatchObject({
      tipo: "OUTRA",
      tipoDescricao: "Grafotécnica",
    });
  });

  it("AD. recurso: AJUSTES volta à elaboração (nova tarefa) e termina no protocolo", () => {
    const r = new Caso(DEF.recurso, {
      recurso: { modo: "INTERPOSTO", tipo: "ORDINARIO" },
    });
    expect(r.no).toBe("ELABORAR_RECURSO");
    r.concluir();
    r.responder("AJUSTES", { otherText: "Rebater a prescrição" });
    expect(r.state).toMatchObject({
      currentNodeKey: "ELABORAR_RECURSO",
      nodeVisit: 2,
    });
    expect(r.last.effects).toContainEqual(
      expect.objectContaining({
        kind: "CREATE_TASK",
        effectKey: "task:ELABORAR_RECURSO:2",
      }),
    );
    r.concluir();
    r.responder("APROVADA");
    r.concluir();
    expect(r.last).toMatchObject({
      status: "CLOSED",
      closeReason: "PROTOCOLADA",
    });

    // Sem modo/tipo no contexto, o subfluxo pergunta.
    const semDados = new Caso(DEF.recurso);
    expect(semDados.no).toBe("DEFINIR_MODO");
    semDados.responder("INTERPOSTO");
    expect(semDados.no).toBe("DEFINIR_TIPO");
    semDados.responder("EMBARGOS_DECLARACAO");
    expect(semDados.no).toBe("ELABORAR_RECURSO");
  });

  it("AE. contrarrazões usam o mesmo template RECURSO", () => {
    const r = new Caso(DEF.recurso, {
      recurso: { modo: "CONTRARRAZOES", tipo: null },
    });
    expect(r.no).toBe("DEFINIR_TIPO");
    r.responder("ORDINARIO");
    expect(r.no).toBe("ELABORAR_CONTRARRAZOES");
    r.concluir();
    r.responder("AJUSTES", { otherText: "Reforçar preliminar" });
    expect(r.state).toMatchObject({
      currentNodeKey: "ELABORAR_CONTRARRAZOES",
      nodeVisit: 2,
    });
    // Tipo fora da lista de produto que já chega no contexto é aceito.
    const novo = new Caso(DEF.recurso, {
      recurso: { modo: "CONTRARRAZOES", tipo: "RECURSO_ADESIVO" },
    });
    expect(novo.no).toBe("ELABORAR_CONTRARRAZOES");
  });
});
