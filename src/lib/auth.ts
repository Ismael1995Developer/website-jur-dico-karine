import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getJwtSecret } from "@/lib/jwt-secret";
import { isRateLimited } from "@/lib/rate-limit";
import {
  API_KEY_RATE_LIMIT,
  resolveApiKey,
  touchApiKeyLastUsed,
} from "@/lib/api-keys/resolve";
import { logApiKeyAccess } from "@/lib/api-keys/access-log";
import {
  REQUEST_METHOD_HEADER,
  REQUEST_PATH_HEADER,
} from "@/lib/api-keys/request-headers";
import {
  getEffectivePermissions,
  countActiveUsersManagers,
} from "@/lib/permissions/repository";
import { can, hasAnyPermissionExcept } from "@/lib/permissions/engine";
import {
  isAiBlockedResource,
  type PermissionAction,
  type PermissionScope,
} from "@/lib/permissions/catalog";

const COOKIE_NAME = "blog_session";
const TOKEN_MAX_AGE = 60 * 60 * 24 * 7; // 7 dias

export interface JWTPayload {
  userId: number;
  email: string;
  role: string;
  /** Claims padrão do JWT — presentes no token decodificado mesmo sem
   * declarados aqui; nomeados explicitamente só para o check de "revogar
   * sessões" (sessionsInvalidatedAt vs. iat) em getCurrentUser. */
  iat?: number;
  exp?: number;
}

/* ---------- Senhas ---------- */

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/* ---------- Tokens ---------- */

export function signToken(payload: JWTPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: TOKEN_MAX_AGE });
}

export function verifyToken(token: string): JWTPayload | null {
  // Fora do try: JWT_SECRET ausente deve estourar alto (erro 500 logado),
  // não ser confundido com "token inválido" (401 silencioso) — BUG-002.
  const secret = getJwtSecret();
  try {
    return jwt.verify(token, secret) as JWTPayload;
  } catch {
    return null;
  }
}

/* ---------- Cookie de sessão (httpOnly) ---------- */

export async function setSessionCookie(payload: JWTPayload): Promise<void> {
  const token = signToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TOKEN_MAX_AGE,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSession(): Promise<JWTPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

/* ---------- Usuário atual + guards (server) ---------- */

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  /** LEGADO (ADMIN|AUTHOR|LAWYER) — ver comentário no schema/User. */
  role: string;
  bio: string | null;
  avatar: string | null;
  /** LEGADO — espelha `status === "ACTIVE"`. */
  active: boolean;
  status: string;
  roleId: number | null;
  jobRoleName: string | null;
  primaryDepartmentId: number | null;
  primaryDepartmentName: string | null;
  managerId: number | null;
  mustChangePassword: boolean;
  /** HUMAN | AI — ver `User.kind`. */
  kind: "HUMAN" | "AI";
  /** Como esta requisição se autenticou: login (cookie) ou chave de API. */
  via: "session" | "api-key";
  /** Tenant da chave (só `via === "api-key"`): a chamada por chave opera
   * SEMPRE nele — nunca no cookie de tenant ativo (ver tenant/context.ts). */
  apiKeyTenantId: string | null;
}

async function loadUserRow(userId: number) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      bio: true,
      avatar: true,
      active: true,
      status: true,
      kind: true,
      roleId: true,
      managerId: true,
      primaryDepartmentId: true,
      mustChangePassword: true,
      sessionsInvalidatedAt: true,
      jobRole: { select: { name: true, isActive: true } },
      primaryDepartment: { select: { name: true } },
    },
  });
}

type UserRow = NonNullable<Awaited<ReturnType<typeof loadUserRow>>>;

/** Um header da requisição; fora de uma requisição (script, teste), nenhum. */
async function readRequestHeader(name: string): Promise<string | null> {
  try {
    return (await headers()).get(name);
  } catch {
    return null;
  }
}

/**
 * Usuário autenticado por SESSÃO de login + status. Bloqueia
 * INACTIVE/SUSPENDED (Épico 04) e sessões revogadas
 * (`sessionsInvalidatedAt` > `iat` do token — Épico 32). INVITED passa
 * (precisa poder logar para trocar a senha inicial — Épico 36). Sempre busca
 * fresco no banco — nenhum cache (Épico 62/63).
 *
 * Só sessão: as páginas do painel e as rotas da própria conta usam isto, e
 * agente de IA não entra nelas. A chave de API é aceita em `requireAuth()`.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getSession();
  if (!session) return null;

  const user = await loadUserRow(session.userId);
  if (!user) return null;
  if (user.status === "INACTIVE" || user.status === "SUSPENDED") return null;
  // Agente de IA nunca tem sessão (o login recusa) — token assim não vale.
  if (user.kind === "AI") return null;
  if (
    user.sessionsInvalidatedAt &&
    session.iat &&
    user.sessionsInvalidatedAt.getTime() > session.iat * 1000
  ) {
    return null;
  }

  return toCurrentUser(user, "session", null);
}

/**
 * Agente de IA autenticado por CHAVE (`Authorization: Bearer lpk_…`) —
 * decisão do proprietário, 2026-10-07; ver docs/agentes-ia-api.md. Chave
 * inválida, revogada, expirada ou de agente desativado é "ninguém" (401 em
 * `requireAuth`), sem dizer o motivo.
 */
async function getApiKeyUser(): Promise<CurrentUser | null> {
  const authorization = await readRequestHeader("authorization");
  const principal = await resolveApiKey(authorization);
  const request = {
    method: await readRequestHeader(REQUEST_METHOD_HEADER),
    path: await readRequestHeader(REQUEST_PATH_HEADER),
  };
  if (!principal) {
    if (/^Bearer\s+lpk_/i.test(authorization?.trim() ?? "")) {
      logApiKeyAccess("API_KEY_REJECTED", request);
    }
    return null;
  }
  const who = {
    keyId: principal.keyId,
    userId: principal.userId,
    tenantId: principal.tenantId,
    ...request,
  };

  if (
    isRateLimited(
      `api-key:${principal.keyId}`,
      API_KEY_RATE_LIMIT.windowMs,
      API_KEY_RATE_LIMIT.max,
    )
  ) {
    logApiKeyAccess("API_KEY_RATE_LIMITED", who);
    throw new AuthError(
      "Limite de requisições desta chave atingido. Tente novamente em instantes.",
      429,
    );
  }

  const user = await loadUserRow(principal.userId);
  if (!user || user.kind !== "AI" || user.status !== "ACTIVE") {
    logApiKeyAccess("API_KEY_REJECTED", request);
    return null;
  }

  logApiKeyAccess("API_KEY_ACCESS", who);
  await touchApiKeyLastUsed(principal.keyId);
  return toCurrentUser(user, "api-key", principal.tenantId);
}

function toCurrentUser(
  user: UserRow,
  via: CurrentUser["via"],
  apiKeyTenantId: string | null,
): CurrentUser {
  const isAi = user.kind === "AI";
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    // Agente de IA é sempre AUTHOR legado (nunca ADMIN, mesmo que o banco
    // diga outra coisa): `requireAdmin` e o bypass de `requirePermission`
    // leem este campo. O acesso dele vem só do cargo/overrides.
    role: isAi ? "AUTHOR" : user.role,
    bio: user.bio,
    avatar: user.avatar,
    active: user.status === "ACTIVE",
    status: user.status,
    roleId: user.roleId,
    // BUG-010: cargo desativado (Role.isActive=false) some do motor de
    // permissões (permissions/repository.ts já filtra isso), mas antes
    // continuava contando aqui como "tem cargo" — deixando passar em
    // requireStaff() mesmo sem nenhuma permissão granular de verdade. Trata
    // como se não tivesse cargo nenhum.
    jobRoleName: user.jobRole?.isActive ? user.jobRole.name : null,
    primaryDepartmentId: user.primaryDepartmentId,
    primaryDepartmentName: user.primaryDepartment?.name ?? null,
    managerId: user.managerId,
    mustChangePassword: user.mustChangePassword,
    kind: isAi ? "AI" : "HUMAN",
    via,
    apiKeyTenantId,
  };
}

/** Lança se não autenticado. Use em route handlers. Aceita sessão de login
 * ou, sem sessão, a chave de API de um agente de IA — a sessão vence: com
 * cookie válido, o header nem é lido. */
export async function requireAuth() {
  const user = (await getCurrentUser()) ?? (await getApiKeyUser());
  if (!user) {
    throw new AuthError("Não autenticado", 401);
  }
  return user;
}

/** Só sessão de login — rotas da PRÓPRIA conta (perfil, senha, troca de
 * tenant), onde chave de API nunca passa. */
export async function requireSessionAuth() {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("Não autenticado", 401);
  }
  return user;
}

/** Lança se não for ADMIN. Agente de IA nunca passa (decisão do
 * proprietário, 2026-10-07: IA não administra o sistema). */
export async function requireAdmin() {
  const user = await requireAuth();
  if (user.role !== "ADMIN" || user.kind === "AI") {
    throw new AuthError("Acesso restrito a administradores", 403);
  }
  return user;
}

/**
 * BUG-009 (continuação): `mustChangePassword` só bloqueava a NAVEGAÇÃO por
 * página (gate no layout do painel) — uma chamada direta à API (curl/
 * Postman/token roubado com senha temporária) continuava funcionando
 * normalmente. Fecha esse buraco nos dois guards "de negócio"
 * (`requireStaff`/`requirePermission`), não em `requireAuth()` puro: assim,
 * a própria rota de troca de senha (`/api/painel/perfil/senha`, que só usa
 * `requireAuth()`) continua acessível para o usuário conseguir sair dessa
 * condição — sem precisar de uma allowlist de rotas exceptuadas espalhada
 * pelo código. Rotas que hoje só chamam `requireAuth()` diretamente (perfil,
 * dashboard, catálogos de leitura) não são afetadas por esta mudança —
 * registrado como lacuna residual menor em docs/FASE_2_CORRECOES.md, já que
 * fechar 100% exigiria decidir uma allowlist explícita para TODA rota do
 * painel, uma decisão de produto maior do que o necessário para esta rodada.
 */
function requireNoPendingPasswordChange(user: CurrentUser): void {
  if (user.mustChangePassword) {
    throw new AuthError(
      "Troque sua senha antes de continuar usando o sistema.",
      403,
    );
  }
}

/** Cargos cujo template não representa equipe operacional interna — não
 * passam em `requireStaff()` mesmo com um cargo atribuído. */
const NON_STAFF_JOB_ROLES = new Set(["Cliente", "Editor do Blog"]);

/**
 * Restringe módulos operacionais/financeiros à equipe interna. Historicamente
 * só ADMIN/LAWYER passavam — ampliado (Épico 09-12) para qualquer cargo
 * novo que não seja explicitamente externo (Cliente) ou só-blog (Editor do
 * Blog), sem precisar editar cada uma das dezenas de rotas que já chamam
 * esta função: Secretaria/Assistente/Comercial/Estagiário agora passam aqui
 * também. A granularidade real (o que cada um pode EDITAR dentro do módulo)
 * continua vindo de `requirePermission`/`hasPermission` nas rotas que já
 * foram migradas para o sistema novo.
 */
export async function requireStaff() {
  const user = await requireAuth();
  requireNoPendingPasswordChange(user);
  const legacyStaff = user.role === "ADMIN" || user.role === "LAWYER";
  const newSystemStaff =
    Boolean(user.jobRoleName) && !NON_STAFF_JOB_ROLES.has(user.jobRoleName!);
  if (!legacyStaff && !newSystemStaff) {
    throw new AuthError("Acesso restrito à equipe interna", 403);
  }
  return user;
}

/* ---------- Sistema de permissões granulares (RBAC) ---------- */

/** Checagem não-lançante — útil para decidir filtro de escopo em vez de
 * bloquear a rota inteira. */
export async function hasPermission(
  userId: number,
  resource: string,
  action: PermissionAction,
): Promise<{ allowed: boolean; scope: string | null }> {
  const permissions = await getEffectivePermissions(userId);
  const grant = can(permissions, resource, action);
  return { allowed: Boolean(grant), scope: grant?.scope ?? null };
}

/**
 * Guard granular (Épico 40) — equivalente ao `@RequirePermission(...)` do
 * NestJS que o prompt sugere, adaptado a Route Handlers: chamar no topo do
 * handler, igual a `requireAdmin()`/`requireStaff()`. Retorna também o
 * escopo efetivo, para quem chamou aplicar o filtro de dados certo (Épico
 * 41 — nunca busca tudo pra esconder depois no frontend).
 */
export async function requirePermission(
  resource: string,
  action: PermissionAction,
): Promise<{ user: CurrentUser; scope: PermissionScope }> {
  const user = await requireAuth();
  requireNoPendingPasswordChange(user);
  if (user.role === "ADMIN") return { user, scope: "ALL" };
  // `getEffectivePermissions` já tira esses recursos do agente de IA; aqui é
  // a trava explícita (e a mensagem clara) no ponto de entrada das rotas.
  if (user.kind === "AI" && isAiBlockedResource(resource)) {
    throw new AuthError(
      "Agente de IA não tem acesso à administração do sistema.",
      403,
    );
  }

  const permissions = await getEffectivePermissions(user.id);
  const grant = can(permissions, resource, action);
  if (!grant) {
    throw new AuthError(
      `Acesso negado: sem permissão para ${resource}:${action.toLowerCase()}`,
      403,
    );
  }
  // Chave de agente: VIEW lê o tenant inteiro (acordos de outro responsável
  // inclusive). CREATE/EDIT/DELETE continuam no escopo gravado no cargo.
  // Sem a permissão, o 403 acima permanece — não abre recurso que a chave
  // não tem. Humano e ADMIN não passam por aqui (ADMIN já saiu com ALL).
  if (user.kind === "AI" && action === "VIEW") {
    return { user, scope: "ALL" };
  }
  return { user, scope: grant.scope };
}

/**
 * Rotas de apoio (seletores e buscas auxiliares) abertas a qualquer pessoa
 * autenticada. Agente de IA só passa com ao menos uma das permissões
 * indicadas na matriz dele: uma chave liberada só para o Financeiro não lê
 * partes contrárias, publicações ou a lista de usuários.
 */
export async function requireAuthOrAgentPermission(
  ...grants: Array<[resource: string, action: PermissionAction]>
): Promise<CurrentUser> {
  const user = await requireAuth();
  if (user.kind !== "AI") return user;
  const permissions = await getEffectivePermissions(user.id);
  if (grants.some(([resource, action]) => can(permissions, resource, action)))
    return user;
  throw new AuthError(
    `Acesso negado: sem permissão para ${grants
      .map(([resource, action]) => `${resource}:${action.toLowerCase()}`)
      .join(" ou ")}`,
    403,
  );
}

/**
 * Segurança contra escalada de privilégio (Épico 50): um usuário só pode
 * conceder a outro uma permissão que ELE MESMO possui (ou ser ADMIN). Usar
 * antes de salvar overrides/atribuir cargo na tela de edição de usuário.
 */
export async function assertCanGrant(
  granterId: number,
  granterRole: string,
  resource: string,
  action: PermissionAction,
): Promise<void> {
  if (granterRole === "ADMIN") return;
  const { allowed } = await hasPermission(granterId, resource, action);
  if (!allowed) {
    throw new AuthError(
      `Você não pode conceder ${resource}:${action.toLowerCase()} sem possuir essa permissão.`,
      403,
    );
  }
}

/**
 * Mesma checagem de `assertCanGrant`, mas para VÁRIAS permissões de uma vez
 * — busca o conjunto efetivo do granter UMA ÚNICA VEZ (não uma ida ao banco
 * por item do array). `assertCanGrant` chamado num loop, um grant por vez,
 * refazia `getEffectivePermissions()` (2 queries) a cada iteração — inofensivo
 * com poucas permissões, mas o botão "selecionar todas" do
 * `PermissionMatrix` manda ~100 grants de uma vez, virando até ~200 idas
 * sequenciais ao banco na MESMA requisição (lento o bastante pra parecer que
 * salvar "trava"/não responde). Usar nos 4 route handlers que salvam
 * permissões de Cargo/Usuário (POST/PUT de `cargos` e `usuarios`) no lugar
 * do loop com `assertCanGrant`.
 */
export async function assertCanGrantAll(
  granterId: number,
  granterRole: string,
  grants: Array<{ resource: string; action: PermissionAction }>,
): Promise<void> {
  if (granterRole === "ADMIN" || grants.length === 0) return;
  const permissions = await getEffectivePermissions(granterId);
  for (const grant of grants) {
    if (!can(permissions, grant.resource, grant.action)) {
      throw new AuthError(
        `Você não pode conceder ${grant.resource}:${grant.action.toLowerCase()} sem possuir essa permissão.`,
        403,
      );
    }
  }
}

/** Impede o sistema de ficar sem ninguém que gerencie usuários/permissões
 * (Épico 07/51 — generalizado de "último ADMIN" para "último com
 * users:manage", correto também com cargos customizados). */
export async function assertNotLastUsersManager(
  targetUserId: number,
): Promise<void> {
  const remaining = await countActiveUsersManagers(targetUserId);
  if (remaining < 1) {
    throw new AuthError(
      "Não é possível remover o último usuário com permissão de gerenciar usuários.",
      400,
    );
  }
}

export { hasAnyPermissionExcept };

/**
 * Importação em massa (Configurações — Importação e exportação de dados):
 * restrita a ADMIN, como o resto da página de Configurações. Isolada numa
 * função nomeada (em vez de `requirePermission("data_import_export",
 * "IMPORT")` direto nas rotas) para manter o mesmo padrão de
 * `requireProfitabilityAccess` — trocar a regra aqui afeta todo mundo de uma
 * vez, sem editar rota por rota.
 */
export async function requireImportAccess() {
  return requireAdmin();
}

/** Exportação: mesmo grupo que já acessa Clientes/Processos/Acordos
 * (equipe interna via `requireStaff`, ampliado — ver acima). Agente de IA
 * fica de fora: exportação/importação em massa é administração (decisão do
 * proprietário, 2026-10-07) — ele lê os dados pelas rotas de cada módulo. */
export async function requireExportAccess() {
  const user = await requireStaff();
  if (user.kind === "AI") {
    throw new AuthError(
      "Exportação em massa é restrita às pessoas da equipe.",
      403,
    );
  }
  return user;
}

/**
 * Rentabilidade (lucro, margem, CAC, LTV, investimento em marketing): mais
 * sensível que o operacional de Financeiro. Historicamente restrita a ADMIN;
 * afrouxada no Épico 12 para também aceitar `profitability:VIEW` do RBAC —
 * hoje só os templates de Advogado e Financeiro concedem essa permissão (nem
 * Secretaria nem Estagiário), então a mudança prática é pontual, não uma
 * abertura geral para toda a equipe. ADMIN sempre passa, independente do
 * template do cargo.
 */
export async function requireProfitabilityAccess() {
  const user = await requireAuth();
  if (user.role === "ADMIN") return user;
  const { allowed } = await hasPermission(user.id, "profitability", "VIEW");
  if (!allowed) {
    throw new AuthError(
      "Acesso restrito a administradores ou a quem tenha a permissão de Rentabilidade",
      403,
    );
  }
  return user;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

/* ---------- Compat: autenticação via header Bearer (API legada) ---------- */

export function getTokenFromRequest(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  return authHeader.substring(7);
}

export function authenticateRequest(request: NextRequest): JWTPayload | null {
  const token = getTokenFromRequest(request);
  if (!token) return null;
  return verifyToken(token);
}
