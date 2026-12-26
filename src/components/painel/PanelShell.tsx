"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import PanelNav from "./PanelNav";
import UserMenu from "./UserMenu";

const SIDEBAR_STORAGE_KEY = "karine-panel-sidebar-collapsed";

interface PanelShellProps {
  user: { name: string; email: string; role: string; avatar?: string | null };
  /** Chaves `resource:action` concedidas ao usuário (template do cargo +
   * overrides), usadas por `PanelNav` para decidir o que mostrar. */
  permissions: string[];
  initialSidebarCollapsed?: boolean;
  children: React.ReactNode;
}

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link
      href="/painel"
      aria-label="Ir para o início do Sistema Karine Paulino"
      className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary-dark">
        <span className="text-sm font-bold text-white">KP</span>
      </span>
      <span className={collapsed ? "lg:hidden" : "min-w-0 leading-tight"}>
        <span className="block text-base font-bold text-primary-dark">
          Sistema
        </span>
        <span className="block truncate text-xs text-gray-500">
          Karine Paulino
        </span>
      </span>
    </Link>
  );
}

export default function PanelShell({
  user,
  permissions,
  initialSidebarCollapsed = false,
  children,
}: PanelShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initialSidebarCollapsed);

  useEffect(() => {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (stored === "true" || stored === "false") {
      setCollapsed(stored === "true");
    }
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileOpen]);

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      document.cookie = `panel_sidebar_collapsed=${next}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-gray-50">
      <aside
        id="panel-sidebar"
        aria-label="Menu principal"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-gray-200 bg-white transition-[width,transform] duration-200 ease-out lg:translate-x-0 ${
          collapsed ? "lg:w-20" : "lg:w-64"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div
          className={`flex h-16 shrink-0 items-center border-b border-gray-200 px-4 ${
            collapsed ? "lg:justify-center lg:px-2" : "justify-between"
          }`}
        >
          <Brand collapsed={collapsed} />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(false)}
            className="ml-auto lg:hidden"
            aria-label="Fechar menu lateral"
          >
            <X className="h-5 w-5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleCollapsed}
            className="hidden lg:inline-flex"
            aria-label={
              collapsed ? "Expandir menu lateral" : "Recolher menu lateral"
            }
            aria-expanded={!collapsed}
            aria-controls="panel-sidebar"
            title={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            {collapsed ? (
              <ChevronRight className="h-5 w-5" />
            ) : (
              <ChevronLeft className="h-5 w-5" />
            )}
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-5">
          <PanelNav
            role={user.role}
            permissions={permissions}
            collapsed={collapsed}
            onNavigate={() => setMobileOpen(false)}
          />
        </div>
      </aside>

      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/45 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Fechar menu lateral"
        />
      )}

      <div
        className={`min-w-0 transition-[padding] duration-200 ease-out ${
          collapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        <header
          data-panel-header
          className="sticky top-0 z-30 flex h-16 items-center border-b border-gray-200 bg-white px-4 sm:px-6 lg:px-8"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(true)}
            className="mr-2 lg:hidden"
            aria-label="Abrir menu lateral"
            aria-expanded={mobileOpen}
            aria-controls="panel-sidebar"
          >
            <Menu className="h-6 w-6" />
          </Button>
          <div className="min-w-0 lg:hidden">
            <Brand collapsed={false} />
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <UserMenu
              name={user.name}
              email={user.email}
              role={user.role}
              avatar={user.avatar ?? null}
            />
          </div>
        </header>

        <main className="min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
