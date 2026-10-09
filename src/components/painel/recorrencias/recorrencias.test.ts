/**
 * F3 — telas de despesas recorrentes. O projeto não tem DOM de teste: a
 * marcação é conferida com `renderToStaticMarkup` (mesmo padrão de
 * components.test.ts / BrDateInput.test.ts) e as interações vivem em funções
 * puras testadas à parte (presentation/form/api-client). "Hoje" fixo; roda
 * com TZ=UTC.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

import { EntryRow } from "@/components/painel/FinanceiroList";
import {
  DUE_DAY_CLAMP_HINT,
  START_NEXT_PERIOD_HINT,
  SYNC_EXPLANATION,
  WEEKLY_DUE_HINT,
} from "@/lib/financeiro/recurrence/presentation";
import type {
  FinanceUiPermissions,
  RecurrenceActionFlowState,
} from "@/lib/financeiro/recurrence/presentation";
import type { RecurrenceFormValues } from "@/lib/financeiro/recurrence/form";
import type { RecurrenceDetailDTO } from "@/lib/financeiro/recurrence/types";
import type { EntryDTO } from "@/lib/financeiro/types";
import RecorrenciaDetail from "./RecorrenciaDetail";
import RecorrenciaForm from "./RecorrenciaForm";
import RecorrenciasList from "./RecorrenciasList";

const TODAY = "2026-09-15";
const ALL: FinanceUiPermissions = {
  canView: true,
  canCreate: true,
  canEdit: true,
  canDelete: true,
};
const VIEW_ONLY: FinanceUiPermissions = {
  canView: true,
  canCreate: false,
  canEdit: false,
  canDelete: false,
};

const OPENAI: Partial<RecurrenceFormValues> = {
  description: "OpenAI",
  amount: "100,00",
  category: "softwares_sistemas",
  frequency: "MONTHLY",
  interval: "1",
  startDate: "2026-10-20",
};

function renderCreate(
  initialValues: Partial<RecurrenceFormValues> = {},
  initialErrors = {},
) {
  return renderToStaticMarkup(
    createElement(RecorrenciaForm, {
      mode: "create",
      initialValues,
      initialErrors,
      todayKey: TODAY,
    }),
  );
}

/** Texto visível (sem tags) — para conferir frases. */
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

/** Trecho da prévia (a partir do título). */
const previewOf = (html: string) =>
  text(html.slice(html.indexOf("Prévia dos lançamentos")));

function detail(
  overrides: Partial<RecurrenceDetailDTO> = {},
): RecurrenceDetailDTO {
  return {
    id: 7,
    type: "despesa",
    description: "OpenAI",
    amount: 100,
    category: "softwares_sistemas",
    paymentMethod: "cartao",
    notes: null,
    frequency: "MONTHLY",
    interval: 1,
    startDate: "2026-09-20",
    endDate: null,
    dueDay: 20,
    competenceOffsetMonths: 0,
    generateFrom: "2026-09-20",
    status: "ATIVA",
    pausedAt: null,
    endedAt: null,
    lastGeneratedAt: "2026-09-15T15:00:00.000Z",
    createdById: 1,
    createdAt: "2026-09-15T15:00:00.000Z",
    updatedAt: "2026-09-15T15:00:00.000Z",
    counts: { total: 3, open: 3, paid: 0, canceled: 0 },
    nextDueDate: "2026-09-20",
    occurrences: [
      {
        id: 101,
        period: "2026-09",
        description: "OpenAI",
        amount: 100,
        dueDate: "2026-09-20T15:00:00.000Z",
        paidAt: null,
        paidAmount: null,
        canceledAt: null,
        cancelReason: null,
        cancelSource: null,
        status: "pendente",
      },
    ],
    ...overrides,
  };
}

function renderDetail(
  data: RecurrenceDetailDTO,
  permissions: FinanceUiPermissions = ALL,
  initialFlow?: RecurrenceActionFlowState,
) {
  return renderToStaticMarkup(
    createElement(RecorrenciaDetail, {
      recurrenceId: data.id,
      permissions,
      initialData: data,
      initialFlow,
    }),
  );
}

const button = (html: string, label: string) =>
  new RegExp(
    `<button[^>]*>(?:(?!</button>).)*${label}(?:(?!</button>).)*</button>`,
    "s",
  ).test(html);

describe("formulário de nova despesa recorrente", () => {
  it("1. abre vazio, só despesa (sem opção de receita)", () => {
    const html = renderCreate();
    expect(html).toContain("Nova despesa recorrente");
    expect(text(html)).toContain("Tipo: Despesa");
    expect(html).not.toMatch(/Receita/);
    expect(html).toMatch(/id="[^"]*-description"[^>]*value=""/);
    expect(html).toContain("Informe frequência, intervalo e data de início");
    expect(html).toContain("Criar despesa recorrente");
    // frequências em português, nunca o código técnico na tela
    expect(text(html)).toMatch(/Mensal.*Semanal.*Anual/);
    expect(text(html)).not.toMatch(/MONTHLY|WEEKLY|YEARLY/);
  });

  it("2/8. mensal: prévia com pelo menos 3 próximos lançamentos", () => {
    const html = renderCreate(OPENAI);
    const preview = previewOf(html);
    expect(preview).toContain(
      "OpenAI · R$ 100,00 · Mensal · Vence todo dia 20",
    );
    expect(preview).toMatch(/20\/10\/2026 R\$ 100,00/);
    expect(preview).toMatch(/20\/11\/2026 R\$ 100,00/);
    expect(preview).toMatch(/20\/12\/2026 R\$ 100,00/);
    const items = html
      .slice(html.indexOf("Prévia dos lançamentos"))
      .match(/<li /g);
    expect(items?.length).toBeGreaterThanOrEqual(3);
    expect(preview).toContain("Serão lançados agora");
  });

  it("3. quinzenal: rótulo em português e sem dia de vencimento", () => {
    const html = renderCreate({
      ...OPENAI,
      frequency: "WEEKLY",
      interval: "2",
      startDate: "2026-09-28",
    });
    expect(text(html)).toContain("Quinzenal (a cada 2 semanas)");
    expect(html).toContain(WEEKLY_DUE_HINT);
    expect(html).not.toContain(DUE_DAY_CLAMP_HINT);
    expect(previewOf(html)).toMatch(/28\/09\/2026.*12\/10\/2026.*26\/10\/2026/);
  });

  it("4. anual", () => {
    const html = renderCreate({
      ...OPENAI,
      frequency: "YEARLY",
      startDate: "2026-11-10",
    });
    const preview = previewOf(html);
    expect(preview).toContain("Anual · Vence todo ano em 10/11");
    expect(preview).toMatch(
      /10\/11\/2026.*Próximos previstos.*10\/11\/2027.*10\/11\/2028/,
    );
  });

  it("5/6. dia de vencimento: explicado no mensal (e editável na edição); ausente no semanal", () => {
    expect(renderCreate(OPENAI)).toContain(DUE_DAY_CLAMP_HINT);
    const editMonthly = renderToStaticMarkup(
      createElement(RecorrenciaForm, {
        mode: "edit",
        recurrence: detail(),
        todayKey: TODAY,
      }),
    );
    expect(editMonthly).toMatch(
      /<label[^>]*for="[^"]*-dueDay"[^>]*>Dia do vencimento/,
    );
    expect(editMonthly).toMatch(/id="[^"]*-dueDay"[^>]*value="20"/);
    expect(editMonthly).toContain(DUE_DAY_CLAMP_HINT);

    const editWeekly = renderToStaticMarkup(
      createElement(RecorrenciaForm, {
        mode: "edit",
        recurrence: detail({ frequency: "WEEKLY", dueDay: null }),
        todayKey: TODAY,
      }),
    );
    expect(editWeekly).not.toMatch(/-dueDay"/);
    expect(editWeekly).toContain(WEEKLY_DUE_HINT);
  });

  it("7. datas pelo BrDateInput (DD/MM/AAAA), nunca type=date", () => {
    const html = renderCreate(OPENAI);
    expect(html).not.toContain('type="date"');
    expect(html).toMatch(
      /id="[^"]*-startDate"[^>]*placeholder="DD\/MM\/AAAA"[^>]*value="20\/10\/2026"|id="[^"]*-startDate"[^>]*value="20\/10\/2026"/,
    );
    expect(html).toMatch(/<label[^>]*for="[^"]*-startDate"/);
    expect(html).toMatch(/<label[^>]*for="[^"]*-endDate"/);
  });

  it("9. mensal dia 31: 31/01 → 28/02 → 31/03", () => {
    const html = renderToStaticMarkup(
      createElement(RecorrenciaForm, {
        mode: "create",
        initialValues: { ...OPENAI, startDate: "2027-01-31" },
        todayKey: "2027-01-10",
      }),
    );
    expect(previewOf(html)).toMatch(/31\/01\/2027.*28\/02\/2027.*31\/03\/2027/);
  });

  it("10. período atual já vencido: aviso visível, sem bloquear", () => {
    const html = renderCreate({ ...OPENAI, startDate: "2026-09-10" });
    expect(text(html)).toContain(
      "A primeira despesa será criada com vencimento em 10/09/2026 e já estará vencida.",
    );
    expect(html).toContain("já vencida");
    // não bloqueia: o botão de salvar continua habilitado
    expect(html).toMatch(/<button type="submit"(?![^>]*\sdisabled="")/);
    expect(previewOf(html)).not.toContain("períodos passados");
  });

  it("11. início antigo não gera prévia retroativa", () => {
    const html = renderCreate({ ...OPENAI, startDate: "2025-01-10" });
    const preview = previewOf(html);
    expect(preview).not.toMatch(/\/2025 R\$/);
    expect(preview).toMatch(/10\/09\/2026.*10\/10\/2026.*10\/11\/2026/);
    expect(preview).toContain("períodos passados não são lançados");
  });

  it("13. erro de validação (400) aparece no campo, associado ao input", () => {
    const html = renderCreate(OPENAI, {
      interval: "Intervalo máximo para esta frequência: 12",
    });
    expect(html).toMatch(/id="([^"]*-interval)"[^>]*aria-invalid="true"/);
    const [, inputId] =
      html.match(/id="([^"]*-interval)"[^>]*aria-invalid/) ?? [];
    expect(html).toContain(`id="${inputId}-erro"`);
    expect(html).toMatch(new RegExp(`aria-describedby="${inputId}-erro`));
    expect(html).toContain("Intervalo máximo para esta frequência: 12");
  });
});

describe("F3-H — dia do vencimento já na criação", () => {
  const dueDayInput = (html: string) =>
    html.match(/<input[^>]*id="[^"]*-dueDay"[^>]*>/)?.[0] ?? null;

  it("mensal: campo 'Dia do vencimento' com o dia do início como padrão e a regra de fim de mês", () => {
    const html = renderCreate(OPENAI);
    expect(html).toMatch(
      /<label[^>]*for="[^"]*-dueDay"[^>]*>Dia do vencimento/,
    );
    expect(dueDayInput(html)).toMatch(/value="20"/);
    expect(dueDayInput(html)).toMatch(/min="1"[^>]*max="31"/);
    expect(dueDayInput(html)).toMatch(/aria-describedby="[^"]*-dueDay-ajuda"/);
    expect(text(html)).toContain("Vence todo dia 20.");
    expect(html).toContain(DUE_DAY_CLAMP_HINT);
    expect(DUE_DAY_CLAMP_HINT).toContain(
      "Se o mês não tiver este dia, será utilizado o último dia do mês",
    );
  });

  it("anual: campo presente (dia no mês da data de início)", () => {
    const html = renderCreate({
      ...OPENAI,
      frequency: "YEARLY",
      startDate: "2026-11-10",
    });
    expect(dueDayInput(html)).toMatch(/value="10"/);
    expect(text(html)).toContain("Vence todo ano em 10/11.");
  });

  it("semanal: sem campo de dia do vencimento", () => {
    const html = renderCreate({
      ...OPENAI,
      frequency: "WEEKLY",
      startDate: "2026-09-28",
    });
    expect(dueDayInput(html)).toBeNull();
    expect(html).toContain(WEEKLY_DUE_HINT);
  });

  it("prévia reage ao dia escolhido: OpenAI início 01/10/2026 + dia 20 → 20/10, 20/11, 20/12", () => {
    const html = renderCreate({
      ...OPENAI,
      startDate: "2026-10-01",
      dueDay: "20",
    });
    expect(dueDayInput(html)).toMatch(/value="20"/);
    const preview = previewOf(html);
    expect(preview).toContain("Mensal · Vence todo dia 20");
    expect(preview).toMatch(
      /20\/10\/2026 R\$ 100,00.*20\/11\/2026 R\$ 100,00.*20\/12\/2026 R\$ 100,00/,
    );
    expect(preview).not.toMatch(/01\/1[0-2]\/2026 R\$/);
  });

  it("primeira ocorrência vencida com o dia escolhido: mesmo aviso, sem bloquear", () => {
    const html = renderToStaticMarkup(
      createElement(RecorrenciaForm, {
        mode: "create",
        initialValues: { ...OPENAI, startDate: "2026-10-01", dueDay: "5" },
        todayKey: "2026-10-20",
      }),
    );
    expect(text(html)).toContain(
      "A primeira despesa será criada com vencimento em 05/10/2026 e já estará vencida.",
    );
    expect(html).toMatch(/<button type="submit"(?![^>]*\sdisabled="")/);
  });

  it("dia inválido: a prévia some em vez de mostrar algo errado", () => {
    const html = renderCreate({ ...OPENAI, dueDay: "32" });
    expect(html).toContain("Informe frequência, intervalo e data de início");
  });

  it("F3.1 — início 25/10 com dia 5: prévia começa em 05/11 e o aviso aparece só nesse caso", () => {
    const html = renderCreate({
      ...OPENAI,
      startDate: "2026-10-25",
      dueDay: "5",
    });
    const preview = previewOf(html);
    expect(preview).toMatch(/05\/11\/2026 R\$ 100,00.*05\/12\/2026 R\$ 100,00/);
    expect(preview).not.toContain("05/10/2026");
    expect(text(html)).toContain(START_NEXT_PERIOD_HINT);
    expect(text(html)).toContain(
      "Nenhum vencimento é gerado antes desta data.",
    );

    // dia >= dia do início: sem aviso (formulário não fica carregado)
    expect(text(renderCreate(OPENAI))).not.toContain(START_NEXT_PERIOD_HINT);
    expect(
      text(renderCreate({ ...OPENAI, frequency: "WEEKLY" })),
    ).not.toContain(START_NEXT_PERIOD_HINT);
  });

  it("textos não dizem que é preciso sincronizar manualmente", () => {
    const create = text(renderCreate(OPENAI));
    expect(create).toContain(SYNC_EXPLANATION);
    expect(create).not.toContain("ao sincronizar as recorrências");
    const list = text(
      renderToStaticMarkup(
        createElement(RecorrenciasList, {
          permissions: ALL,
          initialData: [],
          todayKey: TODAY,
        }),
      ),
    );
    expect(list).toContain(SYNC_EXPLANATION);
    // o botão manual continua (fallback / antecipar)
    expect(list).toContain("Sincronizar recorrências");
    // honesto antes do agendador existir: não afirma automação ativa
    expect(SYNC_EXPLANATION).not.toMatch(/automátic|agendad|\bcron\b/i);
  });
});

describe("edição", () => {
  it("frequência travada depois de gerar lançamento: mostra como encerrar e recriar", () => {
    const html = renderToStaticMarkup(
      createElement(RecorrenciaForm, {
        mode: "edit",
        recurrence: detail(),
        todayKey: TODAY,
      }),
    );
    expect(html).toContain("Para alterar a frequência");
    expect(html).not.toMatch(/name="[^"]*-frequency"/);
    expect(html).not.toMatch(/id="[^"]*-interval"/);
  });

  it("sem lançamento ainda: frequência e início editáveis (segue a API)", () => {
    const html = renderToStaticMarkup(
      createElement(RecorrenciaForm, {
        mode: "edit",
        recurrence: detail({
          counts: { total: 0, open: 0, paid: 0, canceled: 0 },
          occurrences: [],
        }),
        todayKey: TODAY,
      }),
    );
    expect(html).toMatch(/name="[^"]*-frequency"/);
    expect(html).toMatch(/id="[^"]*-startDate"/);
  });

  it("encerrada não abre edição", () => {
    const html = renderToStaticMarkup(
      createElement(RecorrenciaForm, {
        mode: "edit",
        recurrence: detail({ status: "ENCERRADA" }),
        todayKey: TODAY,
      }),
    );
    expect(html).toContain("está encerrada e não pode ser editada");
    expect(html).not.toContain("Salvar alterações");
  });
});

describe("detalhe da recorrência — ações e confirmações", () => {
  it("ativa: editar, pausar e encerrar; nenhum diálogo antes do clique", () => {
    const html = renderDetail(detail());
    expect(html).toContain("Editar");
    expect(button(html, "Pausar")).toBe(true);
    expect(button(html, "Encerrar")).toBe(true);
    expect(button(html, "Reativar")).toBe(false);
    expect(button(html, "Excluir")).toBe(false); // já gerou lançamento
    expect(html).not.toContain('role="dialog"');
  });

  it("14. pausar exige confirmação (texto do diálogo)", () => {
    const html = renderDetail(detail(), ALL, { pending: "PAUSE", busy: false });
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(text(html)).toContain("Pausar esta recorrência?");
    expect(text(html)).toContain("Novos lançamentos deixarão de ser gerados.");
  });

  it("15. reativar exige confirmação", () => {
    const html = renderDetail(
      detail({ status: "PAUSADA", pausedAt: "2026-09-16T15:00:00.000Z" }),
      ALL,
      { pending: "RESUME", busy: false },
    );
    expect(button(html, "Reativar")).toBe(true);
    expect(text(html)).toContain("Reativar esta recorrência?");
    expect(text(html)).toContain("Cancelamentos manuais não serão reabertos.");
  });

  it("16. encerrar exige confirmação", () => {
    const html = renderDetail(detail(), ALL, { pending: "END", busy: false });
    expect(text(html)).toContain("Encerrar esta recorrência?");
    expect(text(html)).toContain("Ela não poderá ser reativada.");
  });

  it("17. encerrada: só visualizar, sem reativar", () => {
    const html = renderDetail(
      detail({
        status: "ENCERRADA",
        endedAt: "2026-09-20T15:00:00.000Z",
        endDate: "2026-09-30",
      }),
    );
    for (const label of ["Reativar", "Pausar", "Encerrar", "Excluir"]) {
      expect(button(html, label)).toBe(false);
    }
    expect(html).not.toContain("/editar");
    expect(text(html)).toContain("não pode ser reativada");
  });

  it("18. excluir só aparece sem lançamento; confirmação explica que é definitivo", () => {
    const empty = detail({
      counts: { total: 0, open: 0, paid: 0, canceled: 0 },
      occurrences: [],
    });
    expect(button(renderDetail(empty), "Excluir")).toBe(true);
    const html = renderDetail(empty, ALL, { pending: "DELETE", busy: false });
    expect(text(html)).toContain("Excluir esta recorrência?");
  });

  it("19. somente VIEW: nenhuma ação de escrita no detalhe", () => {
    const html = renderDetail(detail(), VIEW_ONLY);
    for (const label of ["Pausar", "Reativar", "Encerrar", "Excluir"]) {
      expect(button(html, label)).toBe(false);
    }
    expect(html).not.toContain("/editar");
    // a leitura continua: dados e lançamentos
    expect(text(html)).toContain("Lançamentos desta recorrência");
  });
});

describe("lista de despesas recorrentes", () => {
  const items = [
    detail(),
    detail({
      id: 8,
      description: "Contador",
      frequency: "MONTHLY",
      interval: 3,
      status: "PAUSADA",
      nextDueDate: null,
    }),
  ];

  it("mostra frequência em português, status em texto, próximo vencimento e vigência", () => {
    const html = renderToStaticMarkup(
      createElement(RecorrenciasList, {
        permissions: ALL,
        initialData: items,
        todayKey: TODAY,
      }),
    );
    const visible = text(html);
    expect(visible).toContain("OpenAI");
    expect(visible).toContain("A cada 3 meses");
    expect(visible).toContain("Ativa");
    expect(visible).toContain("Pausada");
    expect(visible).toContain("desde 20/09/2026");
    expect(visible).toContain("20/09/2026");
    expect(visible).not.toMatch(/MONTHLY|ATIVA|PAUSADA/);
  });

  it("responsivo: tabela no desktop e cards no celular", () => {
    const html = renderToStaticMarkup(
      createElement(RecorrenciasList, {
        permissions: ALL,
        initialData: items,
        todayKey: TODAY,
      }),
    );
    expect(html).toMatch(/class="hidden[^"]*md:block[^"]*"/);
    expect(html).toMatch(/<ul class="[^"]*md:hidden/);
  });

  it("sincronizar e nova despesa só para quem pode criar", () => {
    const withCreate = renderToStaticMarkup(
      createElement(RecorrenciasList, {
        permissions: ALL,
        initialData: items,
        todayKey: TODAY,
      }),
    );
    expect(withCreate).toContain("Sincronizar recorrências");
    expect(withCreate).toContain("Nova despesa");

    const viewOnly = renderToStaticMarkup(
      createElement(RecorrenciasList, {
        permissions: VIEW_ONLY,
        initialData: items,
        todayKey: TODAY,
      }),
    );
    expect(viewOnly).not.toContain("Sincronizar recorrências");
    expect(viewOnly).not.toContain("/recorrencias/nova");
  });

  it("estado vazio e carregando", () => {
    const empty = renderToStaticMarkup(
      createElement(RecorrenciasList, {
        permissions: ALL,
        initialData: [],
        todayKey: TODAY,
      }),
    );
    expect(text(empty)).toContain("Nenhuma despesa recorrente cadastrada.");
    const loading = renderToStaticMarkup(
      createElement(RecorrenciasList, { permissions: ALL, todayKey: TODAY }),
    );
    expect(loading).toMatch(/role="status"[^>]*aria-live="polite"/);
    expect(text(loading)).toContain("Carregando despesas recorrentes");
  });
});

describe("20. lançamento recorrente na lista do Financeiro", () => {
  const entry = (overrides: Partial<EntryDTO>): EntryDTO =>
    ({
      id: 101,
      tenantId: "t1",
      type: "despesa",
      description: "OpenAI",
      amount: 100,
      paidAmount: null,
      dueDate: "2026-10-20T15:00:00.000Z",
      paidAt: null,
      canceledAt: null,
      cancelReason: null,
      category: "softwares_sistemas",
      paymentMethod: null,
      notes: null,
      clientId: null,
      processId: null,
      installmentGroupId: null,
      installmentNumber: 1,
      installmentTotal: 1,
      partnerLawyerId: null,
      recurrenceId: null,
      recurrencePeriod: null,
      cancelSource: null,
      createdById: 1,
      createdAt: "2026-09-15T15:00:00.000Z",
      updatedAt: "2026-09-15T15:00:00.000Z",
      status: "pendente",
      clientName: null,
      processNumber: null,
      ...overrides,
    }) as EntryDTO;

  const row = (e: EntryDTO) =>
    renderToStaticMarkup(
      createElement(
        "table",
        null,
        createElement(
          "tbody",
          null,
          createElement(EntryRow, { e, togglePaid: vi.fn(), remove: vi.fn() }),
        ),
      ),
    );

  it("selo 'Recorrente' leva à regra; sem botão de excluir; demais dados preservados", () => {
    const html = row(entry({ recurrenceId: 7, recurrencePeriod: "2026-10" }));
    expect(text(html)).toContain("Recorrente");
    expect(html).toContain('href="/painel/financeiro/recorrencias/7"');
    expect(html).not.toContain('title="Excluir"');
    expect(text(html)).toContain("OpenAI");
    expect(text(html)).toContain("20/10/2026");
    expect(text(html)).toContain("R$ 100,00");
  });

  it("lançamento comum: sem selo e com excluir, como antes", () => {
    const html = row(entry({}));
    expect(text(html)).not.toContain("Recorrente");
    expect(html).toContain('title="Excluir"');
  });
});
