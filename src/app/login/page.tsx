"use client";

import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { getProviders, getSession, signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";

interface RegisterResponse {
  success: boolean;
  message: string;
  error?: string;
}

type AuthMode = "login" | "register";

function mapAuthError(error: string | null): string {
  switch (error) {
    case "CredentialsSignin":
    case "INVALID_CREDENTIALS":
      return "Credenciais inválidas. Verifique seu e-mail e senha.";
    case "APPROVAL_PENDING":
    case "approval_pending":
      return "Seu acesso ainda está pendente de aprovação do administrador.";
    case "AUTH_RATE_LIMIT":
      return "Muitas tentativas de login. Aguarde alguns minutos e tente novamente.";
    case "REGISTER_RATE_LIMIT":
      return "Muitas tentativas de cadastro. Aguarde e tente novamente.";
    case "DATABASE_NOT_CONFIGURED":
      return "Ambiente de autenticação ainda não configurado no servidor.";
    default:
      return error ? "Falha ao autenticar. Tente novamente." : "";
  }
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<AuthMode>("login");
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [providers, setProviders] = useState<Record<
    string,
    { id: string }
  > | null>(null);
  const [loginData, setLoginData] = useState({
    email: "",
    password: "",
  });
  const [registerData, setRegisterData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    website: "",
  });

  const authError = useMemo(
    () => mapAuthError(searchParams.get("error")),
    [searchParams],
  );

  useEffect(() => {
    let isMounted = true;

    getSession()
      .then((session) => {
        if (isMounted && session) {
          router.replace("/painel");
        }
      })
      .catch(() => {
        // Mantém fluxo de login normal se a sessão não puder ser consultada.
      });

    return () => {
      isMounted = false;
    };
  }, [router]);

  useEffect(() => {
    getProviders()
      .then((result) => {
        if (!result) return;
        setProviders(result as Record<string, { id: string }>);
      })
      .catch(() => {
        setProviders(null);
      });
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    setIsLoading(true);

    try {
      const result = await signIn("credentials", {
        email: loginData.email.trim().toLowerCase(),
        password: loginData.password,
        redirect: false,
        callbackUrl: "/painel",
      });

      if (!result || result.error) {
        setFeedback(mapAuthError(result?.error || null));
        return;
      }

      router.replace("/painel");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");

    if (registerData.password !== registerData.confirmPassword) {
      setFeedback("A confirmação de senha não confere.");
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: registerData.name,
          email: registerData.email,
          password: registerData.password,
          website: registerData.website,
        }),
      });

      const result = (await response.json()) as RegisterResponse;
      if (!response.ok || !result.success) {
        setFeedback(result.message || "Falha ao realizar cadastro.");
        return;
      }

      setFeedback(result.message);
      setMode("login");
      setRegisterData({
        name: "",
        email: "",
        password: "",
        confirmPassword: "",
        website: "",
      });
      setLoginData((prev) => ({
        ...prev,
        email: registerData.email.trim().toLowerCase(),
      }));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-16 px-4">
      <div className="max-w-md mx-auto bg-white rounded-xl shadow-lg border border-gray-200 p-8 space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-primary-dark">
            Acesso Interno
          </h1>
          <p className="text-sm text-gray-600 mt-2">
            Entre para acessar o painel de gestão do site.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-lg bg-gray-100 p-1">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`rounded-md py-2 text-sm font-semibold transition-colors ${
              mode === "login"
                ? "bg-white text-primary-dark shadow"
                : "text-gray-600 hover:text-gray-800"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`rounded-md py-2 text-sm font-semibold transition-colors ${
              mode === "register"
                ? "bg-white text-primary-dark shadow"
                : "text-gray-600 hover:text-gray-800"
            }`}
          >
            Cadastro
          </button>
        </div>

        {mode === "login" ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="email"
              value={loginData.email}
              onChange={(event) =>
                setLoginData((prev) => ({ ...prev, email: event.target.value }))
              }
              placeholder="Seu e-mail"
              required
              className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <input
              type="password"
              value={loginData.password}
              onChange={(event) =>
                setLoginData((prev) => ({
                  ...prev,
                  password: event.target.value,
                }))
              }
              placeholder="Sua senha"
              required
              className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-lg bg-primary text-white py-3 font-semibold hover:bg-primary-dark transition-colors disabled:opacity-60"
            >
              {isLoading ? "Entrando..." : "Entrar"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <input
              type="text"
              value={registerData.name}
              onChange={(event) =>
                setRegisterData((prev) => ({
                  ...prev,
                  name: event.target.value,
                }))
              }
              placeholder="Nome completo"
              required
              minLength={2}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <input
              type="email"
              value={registerData.email}
              onChange={(event) =>
                setRegisterData((prev) => ({
                  ...prev,
                  email: event.target.value,
                }))
              }
              placeholder="E-mail"
              required
              className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <input
              type="password"
              value={registerData.password}
              onChange={(event) =>
                setRegisterData((prev) => ({
                  ...prev,
                  password: event.target.value,
                }))
              }
              placeholder="Senha (mín. 8 caracteres)"
              required
              minLength={8}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <input
              type="password"
              value={registerData.confirmPassword}
              onChange={(event) =>
                setRegisterData((prev) => ({
                  ...prev,
                  confirmPassword: event.target.value,
                }))
              }
              placeholder="Confirme sua senha"
              required
              minLength={8}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <div className="hidden" aria-hidden="true">
              <input
                type="text"
                autoComplete="off"
                tabIndex={-1}
                value={registerData.website}
                onChange={(event) =>
                  setRegisterData((prev) => ({
                    ...prev,
                    website: event.target.value,
                  }))
                }
                placeholder="Website"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-lg bg-primary text-white py-3 font-semibold hover:bg-primary-dark transition-colors disabled:opacity-60"
            >
              {isLoading ? "Cadastrando..." : "Criar conta"}
            </button>
          </form>
        )}

        <div className="space-y-2">
          {providers?.google && (
            <button
              type="button"
              onClick={() => signIn("google", { callbackUrl: "/painel" })}
              className="w-full rounded-lg border border-gray-300 py-3 text-sm font-semibold hover:bg-gray-50 transition-colors"
            >
              Entrar com Google
            </button>
          )}

          {(providers?.["azure-ad"] || providers?.microsoft) && (
            <button
              type="button"
              onClick={() => signIn("azure-ad", { callbackUrl: "/painel" })}
              className="w-full rounded-lg border border-gray-300 py-3 text-sm font-semibold hover:bg-gray-50 transition-colors"
            >
              Entrar com Microsoft
            </button>
          )}
        </div>

        {(authError || feedback) && (
          <div className="rounded-lg border border-yellow-200 bg-yellow-50 text-yellow-800 px-4 py-3 text-sm">
            {authError || feedback}
          </div>
        )}

        <div className="text-center text-sm text-gray-500">
          ERP externo continua disponível em{" "}
          <a
            href={
              process.env.NEXT_PUBLIC_ERP_FRONTEND_URL ||
              "https://admin.karinepaulinoadvocacia.com.br/login"
            }
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:text-primary-dark underline"
          >
            sistema administrativo externo
          </a>
          .
        </div>
      </div>
    </div>
  );
}

function LoginPageFallback() {
  return (
    <div className="min-h-screen bg-gray-50 py-16 px-4">
      <div className="max-w-md mx-auto bg-white rounded-xl shadow-lg border border-gray-200 p-8 space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-primary-dark">
            Acesso Interno
          </h1>
          <p className="text-sm text-gray-600 mt-2">Carregando...</p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPageFallback />}>
      <LoginPageContent />
    </Suspense>
  );
}
