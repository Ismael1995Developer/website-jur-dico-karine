import type { NextAuthOptions } from "next-auth";
import type { Account, Profile, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import AzureADProvider from "next-auth/providers/azure-ad";
import bcrypt from "bcryptjs";
import {
  createOAuthPendingUser,
  findUserByEmail,
  findUserById,
  findUserByOAuthAccount,
  linkOAuthAccount,
  updateUserLastLogin,
} from "@/lib/auth/internal-users";
import { isMySqlConfigured } from "@/lib/db/mysql";
import { buildAuthRateLimitKey, isRateLimited } from "@/lib/auth/rate-limit";

type InternalUserFields = {
  id: number;
  role: "admin" | "staff";
  status: "pending" | "approved" | "rejected";
};

function getConfiguredProviders() {
  const providers: NonNullable<NextAuthOptions["providers"]> = [
    CredentialsProvider({
      name: "Email e Senha",
      credentials: {
        email: { label: "E-mail", type: "email" },
        password: { label: "Senha", type: "password" },
      },
      async authorize(credentials, req) {
        if (!isMySqlConfigured()) {
          throw new Error("DATABASE_NOT_CONFIGURED");
        }

        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        const ip = extractIpFromAuthRequest(req?.headers);

        if (!email || !password) {
          throw new Error("INVALID_CREDENTIALS");
        }

        const credentialsRateKey = buildAuthRateLimitKey({
          scope: "credentials",
          ip,
          identifier: email,
        });

        if (
          isRateLimited(credentialsRateKey, {
            windowMs: 10 * 60 * 1000,
            maxRequests: 10,
          })
        ) {
          throw new Error("AUTH_RATE_LIMIT");
        }

        const user = await findUserByEmail(email);
        if (!user || !user.passwordHash) {
          throw new Error("INVALID_CREDENTIALS");
        }

        const isValidPassword = await bcrypt.compare(
          password,
          user.passwordHash,
        );
        if (!isValidPassword) {
          throw new Error("INVALID_CREDENTIALS");
        }

        if (user.status !== "approved") {
          throw new Error("APPROVAL_PENDING");
        }

        await updateUserLastLogin(user.id);

        return {
          id: String(user.id),
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
        } as User;
      },
    }),
  ];

  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    providers.push(
      GoogleProvider({
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      }),
    );
  }

  if (process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET) {
    providers.push(
      AzureADProvider({
        clientId: process.env.MICROSOFT_CLIENT_ID,
        clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
        tenantId: process.env.MICROSOFT_TENANT_ID || "common",
      }),
    );
  }

  return providers;
}

function readHeaderValue(
  headers: Record<string, unknown> | Headers | undefined,
  headerName: string,
): string | null {
  if (!headers) return null;

  if (typeof Headers !== "undefined" && headers instanceof Headers) {
    return headers.get(headerName);
  }

  const headerBag = headers as Record<string, unknown>;
  const fromObject =
    headerBag[headerName] || headerBag[headerName.toLowerCase()];
  if (Array.isArray(fromObject)) {
    return fromObject[0] ? String(fromObject[0]) : null;
  }

  return fromObject ? String(fromObject) : null;
}

function extractIpFromAuthRequest(
  headers: Record<string, unknown> | Headers | undefined,
) {
  const xForwardedFor = readHeaderValue(headers, "x-forwarded-for");
  if (xForwardedFor) {
    return xForwardedFor.split(",")[0]?.trim() || "unknown";
  }
  return (
    readHeaderValue(headers, "x-real-ip") ||
    readHeaderValue(headers, "cf-connecting-ip") ||
    "unknown"
  );
}

async function ensureOAuthUser(input: {
  user: User;
  account: Account;
  profile?: Profile;
}): Promise<InternalUserFields | null> {
  if (!isMySqlConfigured()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const email = input.user.email?.trim().toLowerCase();
  if (!email) return null;

  let dbUser =
    (await findUserByOAuthAccount(
      input.account.provider,
      input.account.providerAccountId,
    )) || (await findUserByEmail(email));

  if (!dbUser) {
    dbUser = await createOAuthPendingUser({
      name: input.user.name || email,
      email,
    });
  }

  await linkOAuthAccount({
    userId: dbUser.id,
    provider: input.account.provider,
    providerAccountId: input.account.providerAccountId,
    accessToken:
      typeof input.account.access_token === "string"
        ? input.account.access_token
        : null,
    refreshToken:
      typeof input.account.refresh_token === "string"
        ? input.account.refresh_token
        : null,
    expiresAt:
      typeof input.account.expires_at === "number"
        ? input.account.expires_at
        : null,
    tokenType:
      typeof input.account.token_type === "string"
        ? input.account.token_type
        : null,
    scope: typeof input.account.scope === "string" ? input.account.scope : null,
    idToken:
      typeof input.account.id_token === "string"
        ? input.account.id_token
        : null,
  });

  if (dbUser.status === "approved") {
    await updateUserLastLogin(dbUser.id);
  }

  return {
    id: dbUser.id,
    role: dbUser.role,
    status: dbUser.status,
  };
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  useSecureCookies: process.env.NODE_ENV === "production",
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7, // 7 dias
  },
  pages: {
    signIn: "/login",
  },
  providers: getConfiguredProviders(),
  callbacks: {
    async signIn({ user, account, profile }) {
      if (!account) return false;

      if (account.provider === "credentials") {
        return true;
      }

      const oauthUser = await ensureOAuthUser({
        user,
        account,
        profile: profile || undefined,
      });

      if (!oauthUser) return false;

      (user as User & InternalUserFields).id = oauthUser.id;
      (user as User & InternalUserFields).role = oauthUser.role;
      (user as User & InternalUserFields).status = oauthUser.status;

      if (oauthUser.status !== "approved") {
        return "/login?error=approval_pending";
      }

      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        const source = user as User & Partial<InternalUserFields>;
        token.userId =
          typeof source.id === "number" ? source.id : Number(source.id || 0);
        token.userRole = source.role || "staff";
        token.userStatus = source.status || "pending";
      }

      if (token.userId && (!token.userRole || !token.userStatus)) {
        const dbUser = await findUserById(Number(token.userId));
        if (dbUser) {
          token.userRole = dbUser.role;
          token.userStatus = dbUser.status;
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.userId || "");
        session.user.role = (token.userRole as "admin" | "staff") || "staff";
        session.user.status =
          (token.userStatus as "pending" | "approved" | "rejected") ||
          "pending";
      }

      return session;
    },
  },
};
