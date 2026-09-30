/**
 * Runtime 2B — comportamentos que só aparecem com COMMIT real: CAS entre
 * transações concorrentes e rollback feito pelo próprio runtime (quando ele
 * abre a transação). Por isso aqui NÃO se usa `inRollback`: os dados são
 * gravados de verdade no banco descartável e apagados no afterEach.
 *
 * WorkflowDefinition publicada não pode ser apagada (trigger da Rodada 1):
 * as definitions deste arquivo têm chave derivada do checksum
 * (`tx-root-<hash>`) e são reaproveitadas entre execuções.
 */
import type { PrismaClient, WorkflowDefinition } from "@prisma/client";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { computeDefinitionChecksum } from "../definition/versioning";
import { WorkflowConcurrencyError } from "../engine/errors";
import type { WorkflowSignalInput } from "../engine/signals";
import { dispatchWorkflow } from "./dispatch";
import { ingestJudicialEvent } from "./judicial-events";
import { startWorkflowInstance } from "./start";
import { CANCELED_BY_PARENT } from "./subflow";
import {
  COLETA_JSON,
  DB_TEST_OPTIONS,
  NOW,
  TAREFA_JSON,
  createCaseParties,
  createDefinition,
  createTestPrisma,
  etapaJson,
  exameJson,
  fakeHandlers,
  isLocalDb,
  newRequestKey,
  periciasJson,
  rootJson,
  signals,
} from "./test-support";
import type { EffectHandlerRegistry, Tx } from "./types";

describe.skipIf(!isLocalDb)(
  "runtime — transações reais: CAS e rollback (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const created = { clients: [] as number[], processes: [] as number[] };

    afterEach(async () => {
      const toPurge = { ...created };
      created.clients = [];
      created.processes = [];
      await purge(prisma, toPurge);
    });
    afterAll(() => prisma.$disconnect());

    async function definitionOnce(
      prefix: string,
      json: Record<string, unknown>,
    ): Promise<WorkflowDefinition> {
      const key = `${prefix}-${computeDefinitionChecksum(json).slice(7, 19)}`;
      const existing = await prisma.workflowDefinition.findUnique({
        where: { key_version: { key, version: 1 } },
      });
      return existing ?? createDefinition(prisma, { key, version: 1, json });
    }

    /** Raiz (commitada) cujo SUBFLOW aponta para `tx-exame` publicado. */
    async function rootDefinition() {
      const exame = await definitionOnce("tx-exame", exameJson());
      return definitionOnce("tx-root", rootJson(exame.key));
    }

    /** Caso raiz COMMITADO em COLETAR. */
    async function committedCase(definition?: WorkflowDefinition) {
      const def = definition ?? (await rootDefinition());
      const { client, process } = await createCaseParties(prisma);
      created.clients.push(client.id);
      created.processes.push(process.id);
      const fakes = fakeHandlers();
      const started = await startWorkflowInstance(
        prisma,
        {
          requestKey: newRequestKey(),
          definitionId: def.id,
          clientId: client.id,
          processId: process.id,
          startedVia: "ATTENDANCE",
        },
        { now: NOW, handlers: fakes.registry },
      );
      const id = started.instance.id;
      const send = async (
        build: (i: typeof started.instance) => WorkflowSignalInput,
        handlers: EffectHandlerRegistry = fakes.registry,
      ) =>
        dispatchWorkflow(
          prisma,
          {
            instanceId: id,
            signal: build(await snapshot().then((s) => s.instance)),
          },
          { now: NOW, handlers },
        );
      /** Tudo o que o rollback precisa preservar. */
      const snapshot = async () => ({
        instance: await prisma.workflowInstance.findUniqueOrThrow({
          where: { id },
        }),
        transitions: await prisma.workflowTransition.count({
          where: { instanceId: id },
        }),
        effects: await prisma.workflowEffect.count({
          where: { instanceId: id },
        }),
        children: await prisma.workflowInstance.count({
          where: { parentInstanceId: id },
        }),
        events: await prisma.judicialEvent.count({
          where: { processId: process.id },
        }),
      });
      return { def, client, process, fakes, id, send, snapshot };
    }

    /** pid do backend da transação T1 (ver waitForLockWaiter). */
    async function backendPid(tx: Tx): Promise<number> {
      const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`
        SELECT pg_backend_pid() AS pid`;
      return pid;
    }

    /** Espera uma sessão bloqueada PELA transação `blocker` (T1). Contar
     * qualquer espera de lock no banco não basta: suítes rodando em paralelo
     * no mesmo banco (ex.: corridas da publicação) também esperam locks, e
     * T1 seria liberada antes de T2 bloquear. */
    async function waitForLockWaiter(blocker: number) {
      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline) {
        const [row] = await prisma.$queryRaw<{ waiting: bigint }[]>`
        SELECT count(*) AS waiting FROM pg_stat_activity
        WHERE datname = current_database()
          AND ${blocker}::int = ANY(pg_blocking_pids(pid))`;
        if (Number(row.waiting) > 0) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error("nenhuma transação ficou esperando o lock da instância");
    }

    /**
     * T1 aplica `first` e SEGURA a transação aberta (linha travada pelo
     * CAS). T2 lê o estado ANTIGO (T1 não commitou), decide e bloqueia no
     * CAS; quando T1 commita, o UPDATE de T2 reavalia o WHERE e não acha mais
     * a versão lida.
     */
    async function race(
      c: Awaited<ReturnType<typeof committedCase>>,
      first: WorkflowSignalInput,
      second: WorkflowSignalInput,
    ) {
      let release!: () => void;
      const hold = new Promise<void>((resolve) => (release = resolve));
      let markApplied!: (pid: number) => void;
      const t1Applied = new Promise<number>(
        (resolve) => (markApplied = resolve),
      );

      const t1 = prisma.$transaction(
        async (tx) => {
          const result = await dispatchWorkflow(
            tx,
            { instanceId: c.id, signal: first },
            { now: NOW, handlers: c.fakes.registry },
          );
          markApplied(await backendPid(tx));
          await hold;
          return result;
        },
        { timeout: 30_000 },
      );
      const t1Pid = await t1Applied;
      const t2 = dispatchWorkflow(
        prisma,
        { instanceId: c.id, signal: second },
        { now: NOW, handlers: c.fakes.registry },
      ).then(
        (value) => ({ ok: true as const, value }),
        (error: unknown) => ({ ok: false as const, error }),
      );
      await waitForLockWaiter(t1Pid);
      release();
      return { t1: await t1, t2: await t2 };
    }

    it("9. dois dispatch concorrentes sobre a mesma versão: só um vence (CAS)", async () => {
      const c = await committedCase();
      const { instance } = await c.snapshot();

      const { t1, t2 } = await race(
        c,
        signals.taskDone(instance),
        signals.global("SUSPEND", "s1"),
      );
      expect(t1.status).toBe("APPLIED");
      expect(t2.ok).toBe(false);
      expect(!t2.ok && t2.error).toBeInstanceOf(WorkflowConcurrencyError);

      const after = await c.snapshot();
      expect(after.instance).toMatchObject({
        currentNodeKey: "AVALIAR",
        status: "ACTIVE",
        lockVersion: 2,
      });
      expect(after.transitions).toBe(2); // START + TASK_COMPLETED
    });

    it("duplo clique: o mesmo sinal concorrente vira ALREADY_APPLIED, não 409", async () => {
      const c = await committedCase();
      const { instance } = await c.snapshot();
      const signal = signals.taskDone(instance);

      const { t1, t2 } = await race(c, signal, signal);
      expect(t1.status).toBe("APPLIED");
      expect(t2).toMatchObject({
        ok: true,
        value: {
          status: "ALREADY_APPLIED",
          originalTransitionId:
            t1.status === "APPLIED" ? t1.transitions[0].id : -1,
        },
      });
      const after = await c.snapshot();
      expect(after.instance.lockVersion).toBe(2);
      expect(after.transitions).toBe(2);
    });

    it("16. handler que falha desfaz tudo: instância, histórico e ledger", async () => {
      const c = await committedCase();
      await c.send((i) => signals.taskDone(i)); // AVALIAR
      const before = await c.snapshot();

      const failing = fakeHandlers({ failOn: "CREATE_TASK" });
      await expect(
        c.send((i) => signals.answer(i, "NAO"), failing.registry),
      ).rejects.toThrow("falha simulada no handler CREATE_TASK");
      expect(await c.snapshot()).toEqual(before);
      expect(
        await prisma.workflowEffect.count({
          where: { instanceId: c.id, effectKey: "task:COLETAR:2" },
        }),
      ).toBe(0);
    });

    it("17. handler inexistente é erro explícito e nada é gravado (START e dispatch)", async () => {
      const def = await rootDefinition();
      const { client, process } = await createCaseParties(prisma);
      created.clients.push(client.id);
      created.processes.push(process.id);
      await expect(
        startWorkflowInstance(
          prisma,
          {
            requestKey: newRequestKey(),
            definitionId: def.id,
            clientId: client.id,
            startedVia: "MANUAL",
          },
          { now: NOW }, // só os handlers do domínio de workflow
        ),
      ).rejects.toMatchObject({ code: "EFFECT_HANDLER_MISSING", status: 500 });
      expect(
        await prisma.workflowInstance.count({ where: { clientId: client.id } }),
      ).toBe(0);

      const c = await committedCase(def);
      await c.send((i) => signals.taskDone(i)); // AVALIAR
      const before = await c.snapshot();
      await expect(
        c.send((i) => signals.answer(i, "NAO"), {}),
      ).rejects.toMatchObject({
        code: "EFFECT_HANDLER_MISSING",
        details: { kind: "CREATE_TASK", effectKey: "task:COLETAR:2" },
      });
      expect(await c.snapshot()).toEqual(before);
    });

    it("22. definition filha ausente na versão do pai ⇒ rollback do dispatch inteiro", async () => {
      const orphanRoot = await definitionOnce(
        "tx-root-sem-filho",
        rootJson("tx-exame-inexistente"),
      );
      const c = await committedCase(orphanRoot);
      await c.send((i) => signals.taskDone(i));
      await c.send((i) => signals.answer(i, "SIM")); // AGUARDAR
      const before = await c.snapshot();

      await expect(
        c.send(() => signals.domain("EXAME_SOLICITADO", 1)),
      ).rejects.toMatchObject({ code: "SUBFLOW_DEFINITION_NOT_FOUND" });
      expect(await c.snapshot()).toEqual(before);
    });

    it("38. falha de efeito durante a ingestão ⇒ rollback inteiro (nem o JudicialEvent fica)", async () => {
      const c = await committedCase();
      await c.send((i) => signals.taskDone(i));
      await c.send((i) => signals.answer(i, "SIM")); // AGUARDAR
      const before = await c.snapshot();

      const failing = fakeHandlers({ failOn: "SET_PROCESS_STATUS" });
      await expect(
        ingestJudicialEvent(
          prisma,
          {
            processId: c.process.id,
            type: "DECISAO_FINAL",
            source: "API",
            provider: "DJEN",
            externalId: "falha-1",
            dedupeKey: "djen:falha-1",
            occurredAt: NOW,
          },
          { now: NOW, handlers: failing.registry },
        ),
      ).rejects.toThrow("falha simulada no handler SET_PROCESS_STATUS");
      expect(await c.snapshot()).toEqual(before);
    });

    /** T1 roda `first` e segura a transação; T2 roda `second` e precisa
     * ficar bloqueada num lock até T1 terminar (commit, ou rollback se
     * `t1Fails`). */
    async function holdAndRace<T1, T2>(
      first: (tx: Tx) => Promise<T1>,
      second: () => Promise<T2>,
      options: { t1Fails?: boolean } = {},
    ) {
      let release!: () => void;
      const hold = new Promise<void>((resolve) => (release = resolve));
      let markDone!: (pid: number) => void;
      const t1Done = new Promise<number>((resolve) => (markDone = resolve));
      const settle = <T>(promise: Promise<T>) =>
        promise.then(
          (value) => ({ ok: true as const, value }),
          (error: unknown) => ({ ok: false as const, error }),
        );

      const t1 = settle(
        prisma.$transaction(
          async (tx) => {
            const result = await first(tx);
            markDone(await backendPid(tx));
            await hold;
            if (options.t1Fails) throw new Error("T1 desfeita");
            return result;
          },
          { timeout: 30_000 },
        ),
      );
      const t1Pid = await t1Done;
      const t2 = settle(second());
      await waitForLockWaiter(t1Pid);
      release();
      return { t1: await t1, t2: await t2 };
    }

    it("START: duas chamadas concorrentes com a mesma requestKey ⇒ um caso só; a segunda recebe ALREADY_STARTED (sem P2002)", async () => {
      const def = await rootDefinition();
      const { client, process } = await createCaseParties(prisma);
      created.clients.push(client.id);
      created.processes.push(process.id);
      const fakes = fakeHandlers();
      const input = {
        requestKey: newRequestKey(),
        definitionId: def.id,
        clientId: client.id,
        startedVia: "ATTENDANCE" as const,
      };
      const options = { now: NOW, handlers: fakes.registry };

      const { t1, t2 } = await holdAndRace(
        (tx) => startWorkflowInstance(tx, input, options),
        () => startWorkflowInstance(prisma, input, options),
      );
      expect(t1.ok && t1.value.status).toBe("STARTED");
      const first = t1.ok && t1.value.status === "STARTED" ? t1.value : null;
      expect(t2).toMatchObject({
        ok: true,
        value: {
          status: "ALREADY_STARTED",
          instance: { id: first?.instance.id },
          originalTransitionId: first?.transitions[0].id,
        },
      });
      expect(
        await prisma.workflowInstance.count({ where: { clientId: client.id } }),
      ).toBe(1);
    });

    it("START: se a primeira transação é desfeita, a concorrente com a mesma requestKey cria o caso", async () => {
      const def = await rootDefinition();
      const { client, process } = await createCaseParties(prisma);
      created.clients.push(client.id);
      created.processes.push(process.id);
      const fakes = fakeHandlers();
      const input = {
        requestKey: newRequestKey(),
        definitionId: def.id,
        clientId: client.id,
        startedVia: "ATTENDANCE" as const,
      };
      const options = { now: NOW, handlers: fakes.registry };

      const { t1, t2 } = await holdAndRace(
        (tx) => startWorkflowInstance(tx, input, options),
        () => startWorkflowInstance(prisma, input, options),
        { t1Fails: true },
      );
      expect(t1.ok).toBe(false);
      expect(t2).toMatchObject({ ok: true, value: { status: "STARTED" } });
      expect(
        await prisma.workflowInstance.findMany({
          where: { clientId: client.id },
          select: { startRequestKey: true },
        }),
      ).toEqual([{ startRequestKey: input.requestKey }]);
    });

    it("SUBFLOW_ENDED: falha no pai depois da conclusão da filha desfaz filha + pai", async () => {
      const exame = await definitionOnce("tx-exame", exameJson());
      const json = rootJson(exame.key) as { nodes: Record<string, unknown>[] };
      const exameNode = json.nodes.find((node) => node.key === "EXAME") as {
        transitions: Record<string, unknown>[];
      };
      // A transição de retorno do subfluxo declara um lembrete — que vai falhar.
      exameNode.transitions[1].effects = [
        {
          kind: "CREATE_REMINDER",
          key: "retorno-exame",
          title: "Conferir retorno do exame",
          params: { daysAfter: 1 },
        },
      ];
      const c = await committedCase(
        await definitionOnce("tx-root-retorno", json),
      );
      await c.send((i) => signals.taskDone(i));
      await c.send((i) => signals.answer(i, "SIM"));
      await c.send(() => signals.domain("EXAME_SOLICITADO", 1));
      const child = await prisma.workflowInstance.findFirstOrThrow({
        where: { parentInstanceId: c.id },
      });
      const childSnapshot = async () => ({
        instance: await prisma.workflowInstance.findUniqueOrThrow({
          where: { id: child.id },
        }),
        transitions: await prisma.workflowTransition.count({
          where: { instanceId: child.id },
        }),
      });
      const before = { root: await c.snapshot(), child: await childSnapshot() };

      const failing = fakeHandlers({ failOn: "CREATE_REMINDER" });
      await expect(
        dispatchWorkflow(
          prisma,
          {
            instanceId: child.id,
            signal: signals.judicial("LAUDO_JUNTADO", 9101),
          },
          { now: NOW, handlers: failing.registry },
        ),
      ).rejects.toThrow("falha simulada no handler CREATE_REMINDER");
      expect({
        root: await c.snapshot(),
        child: await childSnapshot(),
      }).toEqual(before);
      expect(before.child.instance.status).toBe("ACTIVE");
    });

    it("PAUSED: dispatch na filha concorrente com o SUSPEND da raiz espera a trava e respeita a suspensão", async () => {
      const tarefa = await definitionOnce("tx-tarefa", TAREFA_JSON);
      const c = await committedCase(
        await definitionOnce("tx-root-tarefa", rootJson(tarefa.key)),
      );
      await c.send((i) => signals.taskDone(i));
      await c.send((i) => signals.answer(i, "SIM"));
      await c.send(() => signals.domain("EXAME_SOLICITADO", 1));
      const child = await prisma.workflowInstance.findFirstOrThrow({
        where: { parentInstanceId: c.id },
      });
      const options = { now: NOW, handlers: c.fakes.registry };

      // T1 suspende a raiz e segura; T2 (na filha) leu tudo antes do commit
      // de T1, mas trava na raiz e só segue depois — já vendo PAUSED.
      const { t1, t2 } = await holdAndRace(
        (tx) =>
          dispatchWorkflow(
            tx,
            { instanceId: c.id, signal: signals.global("SUSPEND", "s-race") },
            options,
          ),
        () =>
          dispatchWorkflow(
            prisma,
            { instanceId: child.id, signal: signals.taskDone(child) },
            options,
          ),
      );
      expect(t1).toMatchObject({ ok: true, value: { status: "APPLIED" } });
      expect(t2.ok).toBe(false);
      expect(!t2.ok && t2.error).toMatchObject({
        code: "INSTANCE_PAUSED",
        details: { instanceId: child.id, pausedAncestorId: c.id },
      });
      expect(
        await prisma.workflowInstance.findUniqueOrThrow({
          where: { id: child.id },
        }),
      ).toEqual(child);
    });

    it("19. falha no meio da cascata do END da raiz desfaz tudo: raiz não fecha, nenhum descendente é cancelado", async () => {
      const coleta = await definitionOnce("tx-coleta", COLETA_JSON);
      const etapa = await definitionOnce("tx-etapa", etapaJson(coleta.key));
      const c = await committedCase(
        await definitionOnce("tx-pericias", periciasJson(etapa.key)),
      );
      await c.send((i) => signals.taskDone(i)); // 2 etapas, cada uma com 1 coleta
      const tree = () =>
        prisma.workflowInstance.findMany({
          where: { clientId: c.client.id, parentInstanceId: { not: null } },
          orderBy: { id: "asc" },
        });
      const before = { root: await c.snapshot(), tree: await tree() };
      const grandchildIds = before.tree
        .filter((instance) => instance.subflowKey === "COLETA")
        .map((instance) => instance.id);
      expect(grandchildIds).toHaveLength(2);

      // Falha simulada (só neste teste) no UPDATE do 2º nível da cascata —
      // depois que o 1º nível (etapas) já foi cancelado na transação.
      const cascadeLevels: number[][] = [];
      const faulty = prisma.$extends({
        query: {
          workflowInstance: {
            async updateMany({ args, query }) {
              const where = args.where as { id?: { in?: number[] } };
              const data = args.data as { closeReason?: unknown };
              if (data.closeReason === CANCELED_BY_PARENT) {
                const ids = where.id?.in ?? [];
                cascadeLevels.push(ids);
                if (ids.some((id) => grandchildIds.includes(id))) {
                  throw new Error("falha simulada no cancelamento em cascata");
                }
              }
              return query(args);
            },
          },
        },
      });

      await expect(
        dispatchWorkflow(
          faulty as unknown as PrismaClient,
          { instanceId: c.id, signal: signals.domain("ENCERRAR", 1) },
          { now: NOW, handlers: c.fakes.registry },
        ),
      ).rejects.toThrow("falha simulada no cancelamento em cascata");
      // As etapas chegaram a ser canceladas dentro da transação…
      expect(cascadeLevels).toHaveLength(2);
      // …e mesmo assim nada ficou: raiz, histórico, ledger e árvore intactos.
      expect({ root: await c.snapshot(), tree: await tree() }).toEqual(before);
      expect(before.root.instance.status).toBe("ACTIVE");
      expect(before.tree.map((instance) => instance.status)).toEqual([
        "ACTIVE",
        "ACTIVE",
        "ACTIVE",
        "ACTIVE",
      ]);
    });

    it("11. runtime compõe a transação do chamador: se o chamador falha depois, o dispatch também é desfeito", async () => {
      const c = await committedCase();
      const before = await c.snapshot();
      await expect(
        prisma.$transaction(async (tx) => {
          const result = await dispatchWorkflow(
            tx,
            { instanceId: c.id, signal: signals.taskDone(before.instance) },
            { now: NOW, handlers: c.fakes.registry },
          );
          expect(result.status).toBe("APPLIED");
          throw new Error("falha do chamador (ex.: assinatura do contrato)");
        }),
      ).rejects.toThrow("falha do chamador");
      expect(await c.snapshot()).toEqual(before);
    });
  },
);

/** Apaga o que os testes commitaram (ordem das FKs RESTRICT). */
async function purge(
  prisma: PrismaClient,
  created: { clients: number[]; processes: number[] },
) {
  if (created.clients.length === 0) return;
  const instances = await prisma.workflowInstance.findMany({
    where: { clientId: { in: created.clients } },
    select: { id: true },
    orderBy: { id: "desc" }, // filhos (id maior) antes dos pais
  });
  const ids = instances.map((i) => i.id);
  await prisma.workflowEffect.deleteMany({
    where: { instanceId: { in: ids } },
  });
  await prisma.workflowTransition.deleteMany({
    where: { instanceId: { in: ids } },
  });
  await prisma.judicialEvent.deleteMany({
    where: { processId: { in: created.processes } },
  });
  for (const id of ids) {
    await prisma.workflowInstance.delete({ where: { id } });
  }
  await prisma.process.deleteMany({ where: { id: { in: created.processes } } });
  await prisma.client.deleteMany({ where: { id: { in: created.clients } } });
}
