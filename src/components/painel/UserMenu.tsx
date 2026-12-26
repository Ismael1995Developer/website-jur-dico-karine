"use client";

import { useEffect, useRef, useState } from "react";
import { ADMIN_LOGIN_PATH } from "@/config/painel";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LogOut, Settings, User, UserCog } from "lucide-react";
import { Button } from "@/components/ui/button";

interface UserMenuProps {
  name: string;
  email: string;
  role: string;
  avatar?: string | null;
}

function roleLabel(role: string): string {
  switch (role) {
    case "ADMIN":
      return "Administrador";
    case "AUTHOR":
      return "Autor";
    case "LAWYER":
      return "Advogado(a)";
    default:
      return role;
  }
}

function Avatar({
  name,
  avatar,
  size,
}: {
  name: string;
  avatar?: string | null;
  size: number;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  if (avatar && !imageFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatar}
        alt=""
        onError={() => setImageFailed(true)}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {initials ? (
        <span className="text-sm font-bold">{initials}</span>
      ) : (
        <User className="h-5 w-5" />
      )}
    </span>
  );
}

export default function UserMenu({ name, email, role, avatar }: UserMenuProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  };

  useEffect(() => {
    if (!open) return;
    const handleClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        close();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    });
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([aria-disabled="true"])',
      ),
    );
    if (items.length === 0) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Home") items[0]?.focus();
    else if (event.key === "End") items.at(-1)?.focus();
    else {
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const next = (current + direction + items.length) % items.length;
      items[next]?.focus();
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("logout failed");
      router.replace(ADMIN_LOGIN_PATH);
      router.refresh();
    } catch {
      setLogoutError("Não foi possível sair. Tente novamente.");
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="relative" ref={menuRef}>
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen((current) => !current)}
        aria-label={`Abrir menu de ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="rounded-full p-0"
      >
        <Avatar name={name} avatar={avatar} size={38} />
      </Button>

      {open && (
        <div
          role="menu"
          aria-label="Menu do usuário"
          onKeyDown={handleMenuKeyDown}
          className="absolute right-0 z-50 mt-2 max-h-[calc(100vh-5rem)] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-gray-200 bg-white py-2 shadow-xl"
        >
          <div className="border-b border-gray-100 px-4 py-3">
            <div className="flex items-center gap-3">
              <Avatar name={name} avatar={avatar} size={44} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-900">
                  {name}
                </p>
                <p className="truncate text-xs text-gray-500">{email}</p>
              </div>
            </div>
            <span className="mt-2 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
              {roleLabel(role)}
            </span>
          </div>

          <Link
            href="/painel/perfil"
            role="menuitem"
            onClick={() => close()}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-100 focus:bg-gray-100 focus:outline-none"
          >
            <UserCog className="h-4 w-4" />
            Minha conta
          </Link>

          {role === "ADMIN" && (
            <Link
              href="/painel/configuracoes"
              role="menuitem"
              onClick={() => close()}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-100 focus:bg-gray-100 focus:outline-none"
            >
              <Settings className="h-4 w-4" />
              Configurações
            </Link>
          )}

          {logoutError && (
            <p role="alert" className="px-4 py-2 text-xs text-red-700">
              {logoutError}
            </p>
          )}

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            role="menuitem"
            aria-disabled={loggingOut}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-red-50 hover:text-red-700 focus:bg-red-50 focus:text-red-700 focus:outline-none disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" />
            {loggingOut ? "Saindo..." : "Sair"}
          </button>
        </div>
      )}
    </div>
  );
}
