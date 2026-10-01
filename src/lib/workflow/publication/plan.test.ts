import type { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { compileWorkflowDefinition } from "../definition/compile";
import { computeDefinitionChecksum } from "../definition/versioning";
import { TRABALHISTA_BUNDLE } from "../templates/trabalhista";
import { WorkflowPublishError } from "./errors";
import {
  bundleStateError,
  classifyBundleState,
  prepareBundlePublication,
  type BundlePublication,
  type ExpectedDefinition,
  type StoredDefinition,
} from "./plan";
import { publishWorkflowBundle } from "./publish";
import { TRABALHISTA_PUBLICATION } from "./trabalhista";

/**
 * Parte pura da publicação (Rodada 3D): validação antes do banco, checksum
 * oficial e classificação do estado encontrado. Os cenários contra
 * PostgreSQL real estão em publish.integration.test.ts.
 */

const EXPECTED = prepareBundlePublication(TRABALHISTA_PUBLICATION);
const NOW = new Date("2026-09-29T12:00:00.000Z");
const KEYS = ["trabalhista", "pericia", "recurso", "audiencia"];

/** Checksums da v1 como publicada. Mudou? A v1 é imutável: crie a v2. */
const V1_CHECKSUMS = {
  trabalhista:
    "sha256:382e77ee2ac69f8176798ba7c4adaf5f2416827b8e8f8f8704d807b920c3340d",
  pericia:
    "sha256:ae690f19545adfbf1cd1abd944d91a060cb6dfe0c549468d5c8e9933262ae934",
  recurso:
    "sha256:8877a42c40fc237b83cf398f288cf3794fd73a7c8dc8d3cd4d217c257616a78d",
  audiencia:
    "sha256:215d8633c3095ce2cdceac0b5a1bd1f354f6f9b56aa204f958ce41c54bc1a796",
};

type Status = "DRAFT" | "PUBLISHED" | "RETIRED";

function row(
  exp: ExpectedDefinition,
  status: Status,
  overrides: Partial<StoredDefinition> = {},
): StoredDefinition {
  const published = status !== "DRAFT";
  return {
    id: KEYS.indexOf(exp.key) + 1,
    key: exp.key,
    version: exp.version,
    area: exp.area,
    name: exp.name,
    status,
    engineVersion: exp.engineVersion,
    definition: structuredClone(exp.definition) as Prisma.JsonValue,
    checksum: published ? exp.checksum : null,
    publishedAt: published ? NOW : null,
    publishedById: null,
    ...overrides,
  };
}

const all = (status: Status) => EXPECTED.map((exp) => row(exp, status));
const expectedOf = (key: string) => EXPECTED.find((exp) => exp.key === key)!;

/** Cópia do JSON com o label do primeiro nó alterado. */
function editedDefinition(key: string): Prisma.JsonValue {
  const json = structuredClone(expectedOf(key).definition) as {
    nodes: { label: string }[];
  };
  json.nodes[0].label += " (alterado)";
  return json as unknown as Prisma.JsonValue;
}

describe("prepareBundlePublication — antes de qualquer banco", () => {
  it("uma linha por definition, na ordem do bundle, com a identidade do código", () => {
    expect(EXPECTED.map((exp) => exp.key)).toEqual(KEYS);
    for (const exp of EXPECTED) {
      expect(exp.version).toBe(1);
      expect(exp.engineVersion).toBe(1);
      expect(exp.area).toBe("trabalhista");
      expect(exp.name.length).toBeGreaterThan(0);
      const def = TRABALHISTA_BUNDLE.definitions.find((d) => d.key === exp.key);
      expect(exp.definition).toBe(def!.definition);
    }
  });

  it("checksum é o oficial (computeDefinitionChecksum) e o compile do runtime o aceita", () => {
    for (const exp of EXPECTED) {
      expect(exp.checksum).toBe(computeDefinitionChecksum(exp.definition));
      expect(() =>
        compileWorkflowDefinition({
          key: exp.key,
          version: exp.version,
          engineVersion: exp.engineVersion,
          definition: exp.definition,
          checksum: exp.checksum,
        }),
      ).not.toThrow();
    }
  });

  it("congela a v1: checksums publicados não mudam", () => {
    expect(
      Object.fromEntries(EXPECTED.map((exp) => [exp.key, exp.checksum])),
    ).toEqual(V1_CHECKSUMS);
  });

  it("congela a v1: area/name do manifesto (identidade comparada após PUBLISHED)", () => {
    expect(
      EXPECTED.map((exp) => ({ key: exp.key, area: exp.area, name: exp.name })),
    ).toEqual([
      { key: "trabalhista", area: "trabalhista", name: "Caso Trabalhista" },
      { key: "pericia", area: "trabalhista", name: "Perícia Trabalhista" },
      { key: "recurso", area: "trabalhista", name: "Recurso Trabalhista" },
      { key: "audiencia", area: "trabalhista", name: "Audiência Trabalhista" },
    ]);
  });

  it("checksum não depende de id, status, publishedAt nem publishedById", () => {
    const stored = row(EXPECTED[0], "PUBLISHED", {
      id: 999,
      publishedAt: new Date(0),
      publishedById: 7,
    });
    expect(computeDefinitionChecksum(stored.definition)).toBe(
      EXPECTED[0].checksum,
    );
  });

  it("bundle inválido ⇒ BUNDLE_VALIDATION_ERROR sem tocar no banco", async () => {
    const broken: BundlePublication = {
      ...TRABALHISTA_PUBLICATION,
      bundle: {
        ...TRABALHISTA_BUNDLE,
        definitions: TRABALHISTA_BUNDLE.definitions.map((def) =>
          def.key === "recurso" ? { ...def, version: 2 } : def,
        ),
      },
    };
    let touched = 0;
    const poisonDb = new Proxy(
      {},
      {
        get: () => {
          touched++;
          throw new Error("o banco não deveria ser acessado");
        },
        has: () => {
          touched++;
          return true;
        },
      },
    ) as Parameters<typeof publishWorkflowBundle>[0];

    const error = await publishWorkflowBundle(poisonDb, broken).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(WorkflowPublishError);
    expect((error as WorkflowPublishError).code).toBe(
      "BUNDLE_VALIDATION_ERROR",
    );
    expect((error as WorkflowPublishError).status).toBe(422);
    expect(
      (error as WorkflowPublishError).details?.issues as { code: string }[],
    ).toContainEqual(expect.objectContaining({ code: "VERSION_MISMATCH" }));
    expect(touched).toBe(0);
  });

  it("grafo inválido também é recusado pelo validator (compile)", () => {
    const broken: BundlePublication = {
      ...TRABALHISTA_PUBLICATION,
      bundle: {
        ...TRABALHISTA_BUNDLE,
        definitions: TRABALHISTA_BUNDLE.definitions.map((def) =>
          def.key === "pericia"
            ? {
                ...def,
                definition: {
                  ...(def.definition as object),
                  initialNode: "NAO_EXISTE",
                },
              }
            : def,
        ),
      },
    };
    expect(() => prepareBundlePublication(broken)).toThrow(
      expect.objectContaining({ code: "BUNDLE_VALIDATION_ERROR" }),
    );
  });

  it("area/name ausente ou de key fora do bundle ⇒ BUNDLE_VALIDATION_ERROR", () => {
    const { audiencia: _omit, ...withoutAudiencia } =
      TRABALHISTA_PUBLICATION.rows;
    const codes = (publication: BundlePublication) => {
      try {
        prepareBundlePublication(publication);
      } catch (error) {
        return (
          (error as WorkflowPublishError).details?.issues as { code: string }[]
        ).map((issue) => issue.code);
      }
      return [];
    };
    expect(
      codes({ ...TRABALHISTA_PUBLICATION, rows: withoutAudiencia }),
    ).toEqual(["ROW_IDENTITY_MISSING"]);
    expect(
      codes({
        ...TRABALHISTA_PUBLICATION,
        rows: {
          ...TRABALHISTA_PUBLICATION.rows,
          extra: { area: "trabalhista", name: "Extra" },
        },
      }),
    ).toEqual(["ROW_IDENTITY_UNKNOWN"]);
  });
});

describe("classifyBundleState — decisão antes de escrever", () => {
  it("nenhuma linha ⇒ EMPTY (publicar)", () => {
    expect(classifyBundleState(EXPECTED, [])).toEqual({ kind: "EMPTY" });
  });

  it("as quatro PUBLISHED idênticas ⇒ ALL_PUBLISHED, na ordem do bundle", () => {
    const state = classifyBundleState(
      EXPECTED,
      [...all("PUBLISHED")].reverse(),
    );
    expect(state.kind).toBe("ALL_PUBLISHED");
    expect(
      state.kind === "ALL_PUBLISHED" && state.rows.map((r) => r.key),
    ).toEqual(KEYS);
  });

  it("as quatro DRAFT idênticas (checksum ainda nulo) ⇒ ALL_DRAFT", () => {
    expect(classifyBundleState(EXPECTED, all("DRAFT")).kind).toBe("ALL_DRAFT");
  });

  it("DRAFT com checksum antigo gravado mas conteúdo idêntico ⇒ ALL_DRAFT (vale o do conteúdo)", () => {
    const rows = all("DRAFT").map((r) => ({ ...r, checksum: "sha256:velho" }));
    expect(classifyBundleState(EXPECTED, rows).kind).toBe("ALL_DRAFT");
  });

  it("só parte existe ⇒ PARTIAL com o que falta", () => {
    const state = classifyBundleState(EXPECTED, [
      row(expectedOf("trabalhista"), "PUBLISHED"),
    ]);
    expect(state).toEqual({
      kind: "PARTIAL",
      present: [{ id: 1, key: "trabalhista", status: "PUBLISHED" }],
      missing: ["pericia", "recurso", "audiencia"],
    });
  });

  it("mistura PUBLISHED/DRAFT ⇒ PARTIAL (nada é consertado)", () => {
    const rows = EXPECTED.map((exp, i) =>
      row(exp, i < 2 ? "PUBLISHED" : "DRAFT"),
    );
    const state = classifyBundleState(EXPECTED, rows);
    expect(state.kind).toBe("PARTIAL");
    expect(state.kind === "PARTIAL" && state.missing).toEqual([]);
  });

  it("DRAFT divergente ⇒ VERSION_CONFLICT (definition)", () => {
    const rows = all("DRAFT").map((r) =>
      r.key === "audiencia"
        ? { ...r, definition: editedDefinition("audiencia") }
        : r,
    );
    expect(classifyBundleState(EXPECTED, rows)).toEqual({
      kind: "VERSION_CONFLICT",
      divergences: [
        { id: 4, key: "audiencia", status: "DRAFT", fields: ["definition"] },
      ],
    });
  });

  it("PUBLISHED com checksum gravado divergente ⇒ VERSION_CONFLICT (checksum)", () => {
    const rows = all("PUBLISHED").map((r) =>
      r.key === "recurso" ? { ...r, checksum: "sha256:outro" } : r,
    );
    const state = classifyBundleState(EXPECTED, rows);
    expect(state.kind === "VERSION_CONFLICT" && state.divergences).toEqual([
      { id: 3, key: "recurso", status: "PUBLISHED", fields: ["checksum"] },
    ]);
  });

  it("area, name ou engineVersion diferentes também são conflito", () => {
    const rows = all("PUBLISHED").map((r) =>
      r.key === "pericia"
        ? { ...r, area: "civil", name: "Outro nome", engineVersion: 2 }
        : r,
    );
    const state = classifyBundleState(EXPECTED, rows);
    expect(state.kind === "VERSION_CONFLICT" && state.divergences).toEqual([
      {
        id: 2,
        key: "pericia",
        status: "PUBLISHED",
        fields: ["engineVersion", "area", "name"],
      },
    ]);
  });

  it("conflito tem precedência sobre parcial (o conteúdo nunca é sobrescrito)", () => {
    const state = classifyBundleState(EXPECTED, [
      row(expectedOf("recurso"), "PUBLISHED", {
        definition: editedDefinition("recurso"),
      }),
    ]);
    expect(state.kind).toBe("VERSION_CONFLICT");
  });

  it("alguma RETIRED ⇒ RETIRED (nunca reativada), mesmo misturada com DRAFT", () => {
    const withRetired = all("PUBLISHED").map((r) =>
      r.key === "pericia" ? { ...r, status: "RETIRED" } : r,
    );
    expect(classifyBundleState(EXPECTED, withRetired)).toMatchObject({
      kind: "RETIRED",
      retired: ["pericia"],
    });
    const retiredAndDraft = all("DRAFT").map((r) =>
      r.key === "recurso"
        ? { ...r, status: "RETIRED", checksum: expectedOf("recurso").checksum }
        : r,
    );
    expect(classifyBundleState(EXPECTED, retiredAndDraft).kind).toBe("RETIRED");
  });
});

describe("bundleStateError — erro explícito, nunca boolean", () => {
  const bundle = { name: "trabalhista", version: 1 };

  it.each([
    [
      { kind: "PARTIAL", present: [], missing: ["pericia"] } as const,
      "BUNDLE_PARTIAL_STATE",
    ],
    [
      {
        kind: "VERSION_CONFLICT",
        divergences: [
          {
            id: 1,
            key: "trabalhista",
            status: "PUBLISHED",
            fields: ["definition"],
          },
        ],
      } as const,
      "BUNDLE_VERSION_CONFLICT",
    ],
    [
      { kind: "RETIRED", present: [], retired: ["pericia"] } as const,
      "BUNDLE_RETIRED",
    ],
  ])("%o ⇒ %s (409, com detalhes)", (state, code) => {
    const error = bundleStateError(bundle, state);
    expect(error).toBeInstanceOf(WorkflowPublishError);
    expect(error.code).toBe(code);
    expect(error.status).toBe(409);
    expect(error.details).toMatchObject({ bundle: "trabalhista", version: 1 });
  });
});
