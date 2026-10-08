import { z } from "zod";
import {
  PERMISSION_ACTIONS,
  PERMISSION_SCOPES,
} from "@/lib/permissions/catalog";

const optStr = (max: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.string().trim().max(max).optional(),
  );

export const USER_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "INVITED",
] as const;

/** Pessoa ou agente de IA — escolhido na criação e nunca trocado depois
 * (por isso só existe no schema de criação). */
export const USER_KINDS = ["HUMAN", "AI"] as const;
export type UserKind = (typeof USER_KINDS)[number];

const desiredGrantSchema = z.object({
  resource: z.string().min(1),
  action: z.enum(PERMISSION_ACTIONS),
  granted: z.boolean(),
  scope: z.enum(PERMISSION_SCOPES).default("ALL"),
});

export const createUserSchema = z.object({
  kind: z.enum(USER_KINDS).default("HUMAN"),
  name: z.string().trim().min(2, "Informe o nome").max(120),
  email: z.string().trim().email("E-mail inválido"),
  phone: optStr(30),
  jobRoleId: z.coerce.number().int().positive().optional(),
  primaryDepartmentId: z.coerce.number().int().positive().optional(),
  additionalDepartmentIds: z
    .array(z.coerce.number().int().positive())
    .default([]),
  managerId: z.coerce.number().int().positive().optional(),
  bookable: z.coerce.boolean().optional(),
  adminNotes: optStr(2000),
  status: z.enum(USER_STATUSES).default("INVITED"),
  /** Vazio + status INVITED = senha temporária gerada pelo servidor
   * (Épico 36 — admin nunca precisa conhecer a senha real do funcionário). */
  password: optStr(200),
  permissions: z.array(desiredGrantSchema).default([]),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome").max(120),
  email: z.string().trim().email("E-mail inválido"),
  phone: optStr(30),
  jobRoleId: z.coerce.number().int().positive().nullable().optional(),
  primaryDepartmentId: z.coerce.number().int().positive().nullable().optional(),
  additionalDepartmentIds: z
    .array(z.coerce.number().int().positive())
    .default([]),
  managerId: z.coerce.number().int().positive().nullable().optional(),
  bookable: z.coerce.boolean().optional(),
  adminNotes: optStr(2000),
  status: z.enum(USER_STATUSES),
  password: optStr(200),
  permissions: z.array(desiredGrantSchema).default([]),
});

export const transferResponsibilitiesSchema = z.object({
  toUserId: z.coerce.number().int().positive(),
  items: z
    .array(
      z.enum([
        "actions",
        "processes",
        "deadlines",
        "hearings",
        "agreements",
        "attendances",
      ]),
    )
    .min(1, "Selecione ao menos um tipo de item para transferir"),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type TransferResponsibilitiesInput = z.infer<
  typeof transferResponsibilitiesSchema
>;
