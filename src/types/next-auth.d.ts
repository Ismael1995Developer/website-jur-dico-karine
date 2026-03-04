import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id: string;
      role: "admin" | "staff";
      status: "pending" | "approved" | "rejected";
    };
  }

  interface User {
    id: string | number;
    role?: "admin" | "staff";
    status?: "pending" | "approved" | "rejected";
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: number;
    userRole?: "admin" | "staff";
    userStatus?: "pending" | "approved" | "rejected";
  }
}
