/**
 * Seed do sistema de RBAC (Administração → Usuários).
 *
 * Idempotente — seguro rodar de novo. Faz 4 coisas (ver `seed-rbac-core.ts`
 * para a implementação — este arquivo é só o ponto de entrada de CLI):
 *  1. Semeia o catálogo de permissões (RESOURCE:ACTION) a partir de
 *     `src/lib/permissions/catalog.ts` — upsert (permissão não muda depois
 *     de criada, só resource+action, então reaplicar é sempre seguro).
 *  2. Semeia os 9 cargos do sistema (8 presets + "Editor do Blog", a ponte
 *     de compatibilidade do antigo AUTHOR) e seus templates de permissão —
 *     CRIAÇÃO APENAS (Épico 12): se o cargo já existe (nome já usado), o
 *     seed não toca nele nem nas permissões — preserva qualquer edição feita
 *     pelo administrador via UI de Cargos. Só cargos NOVOS (ex.: rodar o
 *     seed depois de adicionar um preset em `role-templates.ts`) recebem as
 *     permissões do template. Efeito colateral aceito: mudar
 *     `role-templates.ts` não propaga para cargos já semeados — é
 *     necessário editar pela UI (ou, em ambiente de dev sem dado real, apagar
 *     a linha do cargo e rodar o seed de novo).
 *  3. Semeia os 5 departamentos iniciais (Épico 14) — upsert por `code`.
 *  4. Faz backfill de `User.roleId`/`status` para os usuários EXISTENTES, a
 *     partir do `role`/`active` legados — nunca muda o comportamento deles,
 *     só preenche o novo sistema em paralelo (Épico 59).
 *
 * Executado por: `npm run db:seed-rbac`. Rodar uma vez após a migration
 * `add_rbac_roles_departments` — inclusive em staging/produção.
 */
import { createPrismaClient } from "../src/lib/prisma-client";
import { seedRbac } from "./seed-rbac-core";

const prisma = createPrismaClient();

seedRbac(prisma)
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
