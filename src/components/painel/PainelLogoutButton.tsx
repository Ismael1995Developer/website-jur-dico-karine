"use client";

import { signOut } from "next-auth/react";

export default function PainelLogoutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/login" })}
      className="w-full rounded-lg bg-gray-100 border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-200 transition-colors"
    >
      Sair
    </button>
  );
}
