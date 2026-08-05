/**
 * Helpers de leitura/escrita de `.xlsx` (exceljs) para o motor de
 * importação/exportação: aba "Instruções", aba "Listas auxiliares" (fonte
 * dos dropdowns), planilha de dados por entidade e parsing de upload.
 *
 * Sem macros/scripts — só estilo, dropdowns (data validation) e fórmulas de
 * referência de intervalo, que não disparam alerta de segurança do Excel.
 */
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { listOptions } from "@/lib/config/options-repository";
import { OPTION_KIND_LABELS, isOptionKind } from "@/lib/config/options";
import { normalizeForMatch } from "./br-format";
import type {
  ColumnDef,
  ColumnListSource,
  EntityAdapter,
  InstructionBlock,
  MappedRow,
} from "./types";

const HEADER_FILL = "FF1E3A5F";
const HEADER_FONT = "FFFFFFFF";
const REQUIRED_FILL = "FFFCE8E6";
const TITLE_FILL = "FF0F2942";
const EXAMPLE_FONT = "FF9CA3AF";
const DROPDOWN_ROWS = 1000; // linhas com dropdown/validação além dos dados, para colar mais depois

function columnLetter(n: number): string {
  let s = "";
  let num = n;
  while (num > 0) {
    const rem = (num - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    num = Math.floor((num - 1) / 26);
  }
  return s;
}

function newWorkbook(): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator =
    "Sistema Karine Paulino — Importação e exportação de dados";
  workbook.created = new Date();
  return workbook;
}

export async function workbookToBuffer(
  workbook: ExcelJS.Workbook,
): Promise<Buffer> {
  const data = await workbook.xlsx.writeBuffer();
  return Buffer.from(data as unknown as Uint8Array);
}

/* --------------------------- Listas auxiliares --------------------------- */

export interface AuxList {
  key: string;
  title: string;
  options: { value: string; label: string }[];
}

function listSourceKey(source: ColumnListSource): string {
  switch (source.kind) {
    case "systemOption":
      return `option:${source.optionKind}`;
    case "enum":
      return `enum:${source.values.join("|")}`;
    case "userLookup":
      return "users";
    case "none":
      return "none";
  }
}

/** Resolve, para o conjunto de colunas dado, cada lista auxiliar referenciada (sem repetir). */
export async function buildAuxiliaryLists(
  allColumns: ColumnDef[],
): Promise<AuxList[]> {
  const seen = new Map<string, AuxList>();

  for (const col of allColumns) {
    const source = col.listSource;
    if (!source || source.kind === "none") continue;
    const key = listSourceKey(source);
    if (seen.has(key)) continue;

    if (source.kind === "systemOption") {
      const rows = await listOptions(source.optionKind, { activeOnly: true });
      const options =
        rows.length > 0
          ? rows.map((r) => ({ value: r.value, label: r.label }))
          : (source.fallback ?? []);
      const title = isOptionKind(source.optionKind)
        ? OPTION_KIND_LABELS[source.optionKind]
        : col.header;
      seen.set(key, { key, title, options });
    } else if (source.kind === "enum") {
      const options = source.values.map((v) => ({
        value: v,
        label: source.labels?.[v] ?? v,
      }));
      seen.set(key, { key, title: col.header, options });
    } else if (source.kind === "userLookup") {
      const users = await prisma.user.findMany({
        where: { active: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      });
      const options = users.map((u) => ({
        value: String(u.id),
        label: u.name,
      }));
      seen.set(key, { key, title: "Responsáveis (usuários ativos)", options });
    }
  }

  return Array.from(seen.values());
}

export interface AuxRange {
  formula: string;
}

/** Escreve a aba "Listas auxiliares" e devolve, por lista, a referência de intervalo para os dropdowns. */
export function writeAuxiliarySheet(
  workbook: ExcelJS.Workbook,
  lists: AuxList[],
): Map<string, AuxRange> {
  const sheet = workbook.addWorksheet("Listas auxiliares");
  const ranges = new Map<string, AuxRange>();
  if (lists.length === 0) return ranges;

  lists.forEach((list, index) => {
    const col = index + 1;
    const letter = columnLetter(col);
    const header = sheet.getCell(1, col);
    header.value = list.title;
    header.font = { bold: true, color: { argb: HEADER_FONT } };
    header.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL },
    };

    list.options.forEach((opt, rowIdx) => {
      sheet.getCell(rowIdx + 2, col).value = opt.label;
    });

    sheet.getColumn(col).width = Math.min(
      42,
      Math.max(20, list.title.length + 4),
    );
    const lastRow = Math.max(2, list.options.length + 1);
    ranges.set(list.key, {
      formula: `'Listas auxiliares'!$${letter}$2:$${letter}$${lastRow}`,
    });
  });

  sheet.views = [{ state: "frozen", ySplit: 1 }];
  return ranges;
}

/* ------------------------------ Instruções ------------------------------- */

function columnRequiredText(col: ColumnDef): string {
  if (col.requiredNote) return col.requiredNote;
  return col.required ? "Obrigatório" : "Opcional";
}

const VALUE_TYPE_LABELS: Record<ColumnDef["valueType"], string> = {
  string: "Texto",
  int: "Número inteiro",
  money: "Valor em reais (ex.: 1.234,56)",
  date: "Data (dd/mm/aaaa)",
  boolean: "Sim/Não",
  enum: "Selecione da lista",
};

export function writeInstructionsSheet(
  workbook: ExcelJS.Workbook,
  adapters: EntityAdapter[],
): void {
  const sheet = workbook.addWorksheet("Instruções", {
    properties: { tabColor: { argb: HEADER_FILL } },
  });
  sheet.getColumn(1).width = 26;
  sheet.getColumn(2).width = 90;

  let row = 1;
  const title = (text: string) => {
    const cell = sheet.getCell(row, 1);
    sheet.mergeCells(row, 1, row, 2);
    cell.value = text;
    cell.font = { bold: true, size: 13, color: { argb: HEADER_FONT } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: TITLE_FILL },
    };
    cell.alignment = { vertical: "middle" };
    sheet.getRow(row).height = 22;
    row += 1;
  };
  const subtitle = (text: string) => {
    const cell = sheet.getCell(row, 1);
    sheet.mergeCells(row, 1, row, 2);
    cell.value = text;
    cell.font = { bold: true, size: 11 };
    row += 2;
  };
  const line = (text: string) => {
    const cell = sheet.getCell(row, 1);
    sheet.mergeCells(row, 1, row, 2);
    cell.value = `•  ${text}`;
    cell.alignment = { wrapText: true, vertical: "top" };
    row += 1;
  };
  const blank = () => {
    row += 1;
  };

  title("Importação e exportação de dados — Instruções");
  line(
    "Este arquivo segue o modelo oficial do sistema. Preencha as planilhas de dados " +
      'abaixo; a aba "Listas auxiliares" traz os valores aceitos pelas colunas com ' +
      "dropdown (não edite essa aba).",
  );
  line(
    "Formatos aceitos: datas em dd/mm/aaaa (ex.: 05/08/2026), valores em reais com " +
      "vírgula decimal (ex.: 1.234,56), CPF/CNPJ com ou sem pontuação.",
  );
  line(
    'Para ATUALIZAR um registro existente, preencha a coluna "ID do sistema" ' +
      "(veja como exportar e reimportar mais abaixo) ou um identificador seguro " +
      "(Código externo, CPF/CNPJ, número do processo/acordo). Nunca altere o ID.",
  );
  line(
    "Células em branco NÃO apagam dados existentes por padrão. Para limpar um campo " +
      'de propósito, é preciso marcar a opção "Limpar campos vazios" no assistente ' +
      "de importação, que pede uma confirmação extra antes de aplicar.",
  );
  line(
    "Campos obrigatórios nunca são apagados, mesmo com a opção de limpeza marcada.",
  );
  blank();

  for (const adapter of adapters) {
    subtitle(`Planilha "${adapter.sheetName}"`);
    for (const block of adapter.instructions ?? []) {
      line(`${block.title}: ${block.lines.join(" ")}`);
    }
    blank();

    const headerRow = row;
    sheet.getCell(headerRow, 1).value = "Coluna";
    sheet.getCell(headerRow, 2).value = "O que é / valores aceitos";
    sheet.getRow(headerRow).font = { bold: true, color: { argb: HEADER_FONT } };
    sheet.getRow(headerRow).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL },
    };
    row += 1;

    for (const col of adapter.columns) {
      const typeText = VALUE_TYPE_LABELS[col.valueType];
      const readOnlyText = col.readOnly
        ? " — só para conferência na exportação; reimportar não altera este campo."
        : "";
      const createOnlyText = col.createOnly
        ? " — usado só ao cadastrar um novo registro."
        : "";
      sheet.getCell(row, 1).value = col.header;
      sheet.getCell(row, 2).value =
        `${columnRequiredText(col)}. ${typeText}. ${col.description}${createOnlyText}${readOnlyText}` +
        (col.example ? ` Exemplo: ${col.example}.` : "");
      sheet.getCell(row, 2).alignment = { wrapText: true, vertical: "top" };
      if (col.required) {
        sheet.getCell(row, 1).fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: REQUIRED_FILL },
        };
      }
      row += 1;
    }
    blank();
  }

  extraInstructionBlocks().forEach((block) => {
    subtitle(block.title);
    block.lines.forEach(line);
    blank();
  });
}

function extraInstructionBlocks(): InstructionBlock[] {
  return [
    {
      title: "Como relacionar Processos e Acordos a um Cliente",
      lines: [
        'Use, nessa ordem de prioridade: "ID do sistema" do cliente > "Código ' +
          'externo" do cliente > CPF/CNPJ do cliente. Nunca relacione só pelo nome — ' +
          "nomes podem se repetir.",
        "Ao usar a Importação completa (Clientes + Processos + Acordos no mesmo " +
          "arquivo), um Processo pode referenciar um Cliente que está sendo criado " +
          "nesta mesma planilha — desde que a referência seja por Código externo ou " +
          "CPF/CNPJ (o ID ainda não existe nesse momento).",
      ],
    },
    {
      title: "Duplicidade",
      lines: [
        "Se mais de um registro no sistema corresponder ao mesmo identificador " +
          "(ex.: dois clientes com o mesmo CPF), a linha é marcada como erro — o " +
          "sistema nunca escolhe um registro sozinho nesse caso.",
      ],
    },
  ];
}

/* -------------------------------- Planilha de dados -------------------------------- */

export interface WriteEntitySheetOptions {
  rows?: Record<string, unknown>[];
  includeExampleRow?: boolean;
  auxRanges: Map<string, AuxRange>;
}

export function writeEntitySheet(
  workbook: ExcelJS.Workbook,
  adapter: Pick<EntityAdapter, "sheetName" | "columns">,
  options: WriteEntitySheetOptions,
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(adapter.sheetName, {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = adapter.columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width ?? Math.min(38, Math.max(14, col.header.length + 4)),
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: HEADER_FONT } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: HEADER_FILL },
  };
  headerRow.alignment = { vertical: "middle" };
  adapter.columns.forEach((col, index) => {
    if (col.required) {
      headerRow.getCell(index + 1).note = "Obrigatório";
    }
  });

  let nextRow = 2;
  if (options.includeExampleRow) {
    const example: Record<string, unknown> = {};
    adapter.columns.forEach((col) => {
      if (col.example) example[col.key] = col.example;
    });
    const row = sheet.addRow(example);
    row.font = { italic: true, color: { argb: EXAMPLE_FONT } };
    nextRow += 1;
  }

  for (const data of options.rows ?? []) {
    sheet.addRow(data);
    nextRow += 1;
  }

  const lastDataRow = Math.max(nextRow - 1, 2);
  const validationLastRow = Math.max(lastDataRow, DROPDOWN_ROWS);

  adapter.columns.forEach((col, index) => {
    if (!col.listSource || col.listSource.kind === "none") return;
    const range = options.auxRanges.get(listSourceKey(col.listSource));
    if (!range) return;
    const colNumber = index + 1;
    for (let r = 2; r <= validationLastRow; r += 1) {
      sheet.getCell(r, colNumber).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [range.formula],
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: "Valor fora da lista",
        error: "Escolha um valor da lista auxiliar (ou deixe em branco).",
      };
    }
  });

  return sheet;
}

/* --------------------------------- Templates --------------------------------- */

export async function buildTemplateWorkbook(
  adapter: EntityAdapter,
): Promise<ExcelJS.Workbook> {
  const workbook = newWorkbook();
  writeInstructionsSheet(workbook, [adapter]);
  const auxLists = await buildAuxiliaryLists(adapter.columns);
  const auxRanges = writeAuxiliarySheet(workbook, auxLists);
  writeEntitySheet(workbook, adapter, { includeExampleRow: true, auxRanges });
  return workbook;
}

export async function buildFullTemplateWorkbook(
  adapters: EntityAdapter[],
): Promise<ExcelJS.Workbook> {
  const workbook = newWorkbook();
  writeInstructionsSheet(workbook, adapters);
  const allColumns = adapters.flatMap((a) => a.columns);
  const auxLists = await buildAuxiliaryLists(allColumns);
  const auxRanges = writeAuxiliarySheet(workbook, auxLists);
  for (const adapter of adapters) {
    writeEntitySheet(workbook, adapter, { includeExampleRow: true, auxRanges });
  }
  return workbook;
}

/* --------------------------------- Exportação --------------------------------- */

export async function buildExportWorkbook(
  adapter: EntityAdapter,
  rows: Record<string, unknown>[],
): Promise<ExcelJS.Workbook> {
  const workbook = newWorkbook();
  writeInstructionsSheet(workbook, [adapter]);
  const auxLists = await buildAuxiliaryLists(adapter.columns);
  const auxRanges = writeAuxiliarySheet(workbook, auxLists);
  writeEntitySheet(workbook, adapter, { rows, auxRanges });
  return workbook;
}

export async function buildFullExportWorkbook(
  entries: { adapter: EntityAdapter; rows: Record<string, unknown>[] }[],
): Promise<ExcelJS.Workbook> {
  const workbook = newWorkbook();
  writeInstructionsSheet(
    workbook,
    entries.map((e) => e.adapter),
  );
  const allColumns = entries.flatMap((e) => e.adapter.columns);
  const auxLists = await buildAuxiliaryLists(allColumns);
  const auxRanges = writeAuxiliarySheet(workbook, auxLists);
  for (const { adapter, rows } of entries) {
    writeEntitySheet(workbook, adapter, { rows, auxRanges });
  }
  return workbook;
}

/* ---------------------------------- Leitura ---------------------------------- */

export async function loadWorkbookFromBuffer(
  buffer: Buffer,
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  // O tipo `Buffer` do exceljs (bundlado com o pacote) não bate 1:1 com a
  // versão de @types/node deste projeto (campos novos como `resizable`) —
  // são compatíveis em runtime, só o structural typing diverge.
  await workbook.xlsx.load(buffer as never);
  return workbook;
}

function normalizeCellValue(raw: ExcelJS.CellValue): unknown {
  if (raw == null) return null;
  if (raw instanceof Date) return raw;
  if (typeof raw === "object") {
    const withExtras = raw as {
      result?: unknown;
      text?: unknown;
      richText?: { text: string }[];
    };
    if (Array.isArray(withExtras.richText)) {
      return withExtras.richText.map((t) => t.text).join("");
    }
    if ("result" in withExtras) return withExtras.result ?? null;
    if ("text" in withExtras) return withExtras.text ?? null;
    return null;
  }
  return raw;
}

export interface ParsedRow {
  rowNumber: number;
  cells: Record<string, unknown>;
}

export interface ParsedSheet {
  sheetName: string;
  headers: string[];
  rows: ParsedRow[];
}

export function parseSheet(sheet: ExcelJS.Worksheet): ParsedSheet {
  const headerRow = sheet.getRow(1);
  const headersByCol = new Map<number, string>();
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const text = String(cell.value ?? "").trim();
    if (text) headersByCol.set(colNumber, text);
  });

  const rows: ParsedRow[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const cells: Record<string, unknown> = {};
    let hasAny = false;
    for (const [colNumber, header] of headersByCol) {
      const value = normalizeCellValue(row.getCell(colNumber).value);
      if (value !== null && value !== undefined && value !== "") hasAny = true;
      cells[header] = value;
    }
    if (hasAny) rows.push({ rowNumber, cells });
  });

  return {
    sheetName: sheet.name,
    headers: Array.from(headersByCol.values()),
    rows,
  };
}

export function findSheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
): ExcelJS.Worksheet | null {
  return (
    workbook.worksheets.find(
      (s) => normalizeForMatch(s.name) === normalizeForMatch(sheetName),
    ) ?? null
  );
}

/** Cabeçalho do Excel -> chave do sistema (ou `null` quando não bate com nenhuma coluna do modelo). */
export function autoMapHeaders(
  headers: string[],
  columns: ColumnDef[],
): Record<string, string | null> {
  const byHeader = new Map(
    columns.map((c) => [normalizeForMatch(c.header), c.key]),
  );
  const result: Record<string, string | null> = {};
  for (const header of headers) {
    result[header] = byHeader.get(normalizeForMatch(header)) ?? null;
  }
  return result;
}

/** Aplica o mapeamento cabeçalho->chave a uma linha lida, produzindo um MappedRow. */
export function mapParsedRow(
  cells: Record<string, unknown>,
  mapping: Record<string, string | null>,
): MappedRow {
  const mapped: MappedRow = {};
  for (const [header, value] of Object.entries(cells)) {
    const key = mapping[header];
    if (key) mapped[key] = value;
  }
  return mapped;
}
