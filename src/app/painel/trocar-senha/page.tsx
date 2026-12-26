import { redirect } from "next/navigation";
import { ADMIN_LOGIN_PATH } from "@/config/painel";
import { getCurrentUser } from "@/lib/auth";
import TrocarSenhaForm from "./TrocarSenhaForm";

// Rota IRMÃ de `(protected)`, de propósito — não fica dentro do grupo
// protegido, senão o redirect de `(protected)/layout.tsx` (BUG-009: enquanto
// `mustChangePassword` for true, todo acesso ao painel cai aqui) criaria um
// loop infinito de redirecionamento para esta própria página.
export const dynamic = "force-dynamic";

export default async function TrocarSenhaPage() {
  const user = await getCurrentUser();
  if (!user) redirect(ADMIN_LOGIN_PATH);

  return (
    <div className="flex items-center justify-center bg-gradient-to-br from-primary-dark via-primary to-primary-light px-4 py-16 md:py-24 min-h-[70vh]">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <div className="text-center mb-8">
            <div className="mx-auto w-14 h-14 bg-primary rounded-full flex items-center justify-center mb-4">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-7 h-7 text-white"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900">
              Troque sua senha
            </h1>
            <p className="text-gray-500 text-sm mt-1">
              {user.mustChangePassword
                ? "Por segurança, defina uma nova senha antes de continuar."
                : "Defina uma nova senha para sua conta."}
            </p>
          </div>
          <TrocarSenhaForm />
        </div>
      </div>
    </div>
  );
}
