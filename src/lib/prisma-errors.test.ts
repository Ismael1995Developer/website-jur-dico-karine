import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { isUniqueViolationOn } from "./prisma-errors";

const p2002 = (meta: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError("unique", {
    code: "P2002",
    clientVersion: "test",
    meta,
  });

describe("isUniqueViolationOn", () => {
  it("reconhece meta.target (client sem driver adapter)", () => {
    expect(
      isUniqueViolationOn(p2002({ target: ["requestKey"] }), "requestKey"),
    ).toBe(true);
  });

  it("reconhece o índice do driver adapter (Prisma 7 + adapter-pg)", () => {
    const error = p2002({
      driverAdapterError: {
        cause: {
          constraint: { index: "Agreement_tenantId_agreementNumber_key" },
        },
      },
    });
    expect(isUniqueViolationOn(error, "agreementNumber")).toBe(true);
    expect(isUniqueViolationOn(error, "number")).toBe(false);
  });

  it("reconhece a lista de campos do driver adapter", () => {
    const error = p2002({
      driverAdapterError: { cause: { constraint: { fields: ["requestKey"] } } },
    });
    expect(isUniqueViolationOn(error, "requestKey")).toBe(true);
  });

  it("ignora outro campo, outro código e erro que não é do Prisma", () => {
    expect(
      isUniqueViolationOn(p2002({ target: ["email"] }), "requestKey"),
    ).toBe(false);
    const p2003 = new Prisma.PrismaClientKnownRequestError("fk", {
      code: "P2003",
      clientVersion: "test",
      meta: { target: ["requestKey"] },
    });
    expect(isUniqueViolationOn(p2003, "requestKey")).toBe(false);
    expect(isUniqueViolationOn(new Error("x"), "requestKey")).toBe(false);
  });
});
