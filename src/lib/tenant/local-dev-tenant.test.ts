import { describe, expect, it } from "vitest";
import {
  LEGACY_TENANT_MODELS,
  LocalDevGuardError,
  assertLocalDevDatabaseUrl,
} from "../../../prisma/local-dev-tenant";

/**
 * Compatibilidade legada LOCAL do tenant "karine" (prisma/local-dev-tenant.ts):
 * a trava precisa recusar qualquer coisa que não seja o banco local de
 * desenvolvimento ANTES de a rotina abrir conexão.
 */

const LOCAL_DEV =
  "postgresql://karine:karine_dev_pw@localhost:5433/karine_dev?schema=public";

function guard(env: { NODE_ENV?: string; DATABASE_URL?: string }) {
  return () => assertLocalDevDatabaseUrl(env);
}

describe("assertLocalDevDatabaseUrl — trava contra produção", () => {
  it("aceita o banco do docker-compose.dev.yml e devolve a URL validada", () => {
    expect(
      assertLocalDevDatabaseUrl({
        NODE_ENV: "development",
        DATABASE_URL: LOCAL_DEV,
      }),
    ).toBe(LOCAL_DEV);
  });

  it("aceita banco descartável de teste local (*_test)", () => {
    expect(
      guard({
        DATABASE_URL:
          "postgresql://karine:x@127.0.0.1:5433/karine_setup_test?schema=public",
      }),
    ).not.toThrow();
  });

  it("recusa NODE_ENV=production mesmo com URL local", () => {
    expect(guard({ NODE_ENV: "production", DATABASE_URL: LOCAL_DEV })).toThrow(
      /NODE_ENV=production/,
    );
  });

  it("recusa o host de produção do docker-compose (serviço `postgres`)", () => {
    expect(
      guard({
        DATABASE_URL:
          "postgresql://karine:segredo@postgres:5432/karine_dev?schema=public",
      }),
    ).toThrow(/não é um host local/);
  });

  it("recusa host remoto", () => {
    expect(
      guard({
        DATABASE_URL: "postgresql://u:p@db.exemplo.com.br:5432/karine_dev",
      }),
    ).toThrow(/não é um host local/);
  });

  it("recusa localhost com banco que não é de desenvolvimento (ex.: túnel SSH para produção)", () => {
    expect(
      guard({ DATABASE_URL: "postgresql://u:p@localhost:5432/karine" }),
    ).toThrow(/não parece de desenvolvimento/);
    expect(
      guard({ DATABASE_URL: "postgresql://u:p@localhost:5432/karine_prod" }),
    ).toThrow(/não parece de desenvolvimento/);
  });

  it("recusa DATABASE_URL ausente, inválida ou de outro banco de dados", () => {
    expect(guard({})).toThrow(LocalDevGuardError);
    expect(guard({ DATABASE_URL: "nao-e-url" })).toThrow(/ausente ou inválida/);
    expect(
      guard({ DATABASE_URL: "mysql://u:p@localhost:3306/karine_dev" }),
    ).toThrow(/não é PostgreSQL/);
  });
});

describe("LEGACY_TENANT_MODELS — derivado do schema", () => {
  it("são os 25 models legados com tenantId opcional; nenhum model do workflow nem as tabelas de tenant", () => {
    expect(LEGACY_TENANT_MODELS).toHaveLength(25);
    expect(LEGACY_TENANT_MODELS).toEqual(
      expect.arrayContaining([
        "Client",
        "Process",
        "Attendance",
        "FinancialEntry",
        "LegalActionStage",
        "Role",
      ]),
    );
    for (const model of [
      "WorkflowDefinition",
      "WorkflowInstance",
      "CaseAssignment",
      "JudicialEvent",
      "TenantUnit",
      "TenantMembership",
      "User",
    ]) {
      expect(LEGACY_TENANT_MODELS).not.toContain(model);
    }
  });
});
