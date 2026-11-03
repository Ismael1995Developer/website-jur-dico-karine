"use client";

import { useMemo, type ComponentType, type SVGProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  PlusCircle,
  Users,
  CalendarDays,
  Flame,
  ExternalLink,
  UserSquare2,
  Scale,
  Wallet,
  CalendarClock,
  FileSignature,
  LayoutDashboard,
  ClipboardList,
  MessageCircle,
  Settings,
  Handshake,
  KanbanSquare,
  ShieldCheck,
  Building2,
} from "lucide-react";
import {
  permissionKey,
  type PermissionAction,
} from "@/lib/permissions/catalog";

// Tipo local do ícone — evita importar `LucideIcon` (um tipo) do pacote, o que
// quebra com o optimizePackageImports do Next (ele tenta resolver como ícone).
type IconType = ComponentType<SVGProps<SVGSVGElement>>;

interface PanelNavProps {
  /** Legado (ADMIN | LAWYER | AUTHOR) — só usado para o atalho "ADMIN vê
   * tudo", espelhando o mesmo bypass que `requirePermission()` já faz no
   * backend (auth.ts). A visibilidade real vem de `permissions`. */
  role: string;
  /** Chaves `resource:action` concedidas ao usuário (template do cargo +
   * overrides) — decide o que aparece no menu, item a item. */
  permissions: string[];
  /** Chamado ao clicar em um link — usado para fechar o menu no mobile. */
  onNavigate?: () => void;
  /** Recolhe rótulos apenas no desktop; o drawer mobile permanece completo. */
  collapsed?: boolean;
}

interface NavItem {
  name: string;
  href: string;
  icon: IconType;
  exact?: boolean;
  external?: boolean;
  soon?: boolean;
  /** Permissão necessária pra ver o item. Ausente = visível a qualquer
   * usuário autenticado (ex.: nada hoje — mesmo "Artigos" já exige
   * articles:VIEW, já que nem todo cargo novo inclui o blog no template). */
  permission?: { resource: string; action: PermissionAction };
}

interface NavSection {
  label: string;
  items: NavItem[];
}

const sections: NavSection[] = [
  {
    label: "Gestão",
    items: [
      {
        name: "Dashboard",
        href: "/painel/dashboard",
        icon: LayoutDashboard,
        permission: { resource: "dashboard", action: "VIEW" },
      },
      {
        name: "Atendimentos",
        href: "/painel/atendimentos",
        icon: ClipboardList,
        permission: { resource: "attendances", action: "VIEW" },
      },
      {
        name: "Chat",
        href: "/painel/chat",
        icon: MessageCircle,
        permission: { resource: "chat", action: "VIEW" },
      },
      {
        name: "Clientes",
        href: "/painel/clientes",
        icon: UserSquare2,
        permission: { resource: "clients", action: "VIEW" },
      },
      {
        name: "Processos",
        href: "/painel/processos",
        icon: Scale,
        permission: { resource: "processes", action: "VIEW" },
      },
      {
        name: "Ações",
        href: "/painel/acoes",
        icon: KanbanSquare,
        permission: { resource: "actions", action: "VIEW" },
      },
      {
        name: "Acordos",
        href: "/painel/acordos",
        icon: Handshake,
        permission: { resource: "agreements", action: "VIEW" },
      },
      {
        name: "Financeiro",
        href: "/painel/financeiro",
        icon: Wallet,
        permission: { resource: "finance", action: "VIEW" },
      },
      {
        name: "Documentos",
        href: "/painel/documentos",
        icon: FileSignature,
        permission: { resource: "documents", action: "VIEW" },
      },
      {
        name: "Agenda",
        href: "/painel/agenda",
        icon: CalendarClock,
        permission: { resource: "agenda", action: "VIEW" },
      },
    ],
  },
  {
    label: "Relacionamento",
    items: [
      {
        name: "CRM · Leads",
        href: "/painel/crm",
        icon: Flame,
        permission: { resource: "crm", action: "VIEW" },
      },
      {
        name: "Agendamentos",
        href: "/painel/agendamentos",
        icon: CalendarDays,
        permission: { resource: "appointments", action: "VIEW" },
      },
    ],
  },
  {
    label: "Conteúdo",
    items: [
      {
        name: "Artigos",
        href: "/painel",
        icon: FileText,
        exact: true,
        permission: { resource: "articles", action: "VIEW" },
      },
      {
        name: "Novo artigo",
        href: "/painel/posts/novo",
        icon: PlusCircle,
        permission: { resource: "articles", action: "CREATE" },
      },
    ],
  },
  {
    label: "Administração",
    items: [
      {
        name: "Usuários",
        href: "/painel/usuarios",
        icon: Users,
        permission: { resource: "users", action: "VIEW" },
      },
      {
        name: "Cargos",
        href: "/painel/cargos",
        icon: ShieldCheck,
        permission: { resource: "roles", action: "VIEW" },
      },
      {
        name: "Departamentos",
        href: "/painel/departamentos",
        icon: Building2,
        permission: { resource: "departments", action: "VIEW" },
      },
      {
        name: "Configurações",
        href: "/painel/configuracoes",
        icon: Settings,
        permission: { resource: "settings", action: "VIEW" },
      },
    ],
  },
];

const linkBase =
  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors";

export default function PanelNav({
  role,
  permissions,
  onNavigate,
  collapsed = false,
}: PanelNavProps) {
  const pathname = usePathname();
  const isAdmin = role === "ADMIN";
  const permissionSet = useMemo(() => new Set(permissions), [permissions]);

  const isVisible = (item: NavItem) =>
    !item.permission ||
    isAdmin ||
    permissionSet.has(
      permissionKey(item.permission.resource, item.permission.action),
    );

  const isActive = (href: string, exact = false) =>
    exact ? pathname === href : (pathname?.startsWith(href) ?? false);

  return (
    <nav className="space-y-6" aria-label="Módulos do sistema">
      {sections.map((section) => {
        const items = section.items.filter(isVisible);
        if (items.length === 0) return null;

        return (
          <div key={section.label}>
            <p
              className={`px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400 ${
                collapsed ? "lg:sr-only" : ""
              }`}
            >
              {section.label}
            </p>
            <div className="space-y-1">
              {items.map((item) => {
                const Icon = item.icon;

                if (item.soon) {
                  return (
                    <span
                      key={item.name}
                      className={`${linkBase} text-gray-400 cursor-not-allowed select-none ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
                      title="Em breve"
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <span className={collapsed ? "lg:sr-only" : "flex-1"}>
                        {item.name}
                      </span>
                      <span
                        className={`text-[10px] font-semibold uppercase bg-gray-100 text-gray-400 px-1.5 py-0.5 rounded ${collapsed ? "lg:hidden" : ""}`}
                      >
                        em breve
                      </span>
                    </span>
                  );
                }

                if (item.external) {
                  return (
                    <a
                      key={item.name}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={onNavigate}
                      aria-label={item.name}
                      title={collapsed ? item.name : undefined}
                      className={`${linkBase} text-gray-700 hover:bg-gray-100 ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <span className={collapsed ? "lg:sr-only" : ""}>
                        {item.name}
                      </span>
                    </a>
                  );
                }

                const active = isActive(item.href, item.exact);
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    aria-label={item.name}
                    title={collapsed ? item.name : undefined}
                    className={`${linkBase} ${
                      active
                        ? "bg-primary text-white"
                        : "text-gray-700 hover:bg-gray-100"
                    } ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className={collapsed ? "lg:sr-only" : ""}>
                      {item.name}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="pt-2 border-t border-gray-100">
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={onNavigate}
          aria-label="Ver site público"
          title={collapsed ? "Ver site" : undefined}
          className={`${linkBase} text-gray-700 hover:bg-gray-100 ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
        >
          <ExternalLink className="w-5 h-5 shrink-0" />
          <span className={collapsed ? "lg:sr-only" : ""}>Ver site</span>
        </a>
      </div>
    </nav>
  );
}
