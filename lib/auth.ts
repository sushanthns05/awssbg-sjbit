import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { AppError } from "@/lib/errors";

export type Role = "SUPERADMIN" | "VOLUNTEER";

const DUMMY_HASH = bcrypt.hashSync("timing-equaliser", 10);

export function superadminEmails() {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** SUPERADMIN only when listed in ADMIN_EMAILS; every other active admin account is a VOLUNTEER. */
export function roleFor(email: string): Role {
  return superadminEmails().has(email.toLowerCase()) ? "SUPERADMIN" : "VOLUNTEER";
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/admin/login" },
  useSecureCookies: process.env.NODE_ENV === "production",
  providers: [
    CredentialsProvider({
      name: "Admin",
      credentials: { email: { label: "Email", type: "email" }, password: { label: "Password", type: "password" } },
      async authorize(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password ?? "";
        if (!email || !password || password.length > 200) return null;
        if (!(await rateLimit(`login:${email}`, 10, 15 * 60))) return null;
        const user = await prisma.adminUser.findUnique({ where: { email } });
        // Compare even when the user doesn't exist so timing doesn't reveal valid emails.
        const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
        if (!user || !user.active || !ok) return null;
        await prisma.adminUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user?.email) token.email = user.email;
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.email) {
        session.user.email = token.email;
        session.user.role = roleFor(token.email);
      }
      return session;
    },
  },
};

export type AdminSession = { email: string; name: string; role: Role };

/**
 * Server-side guard for every admin page, action and API. Re-reads the account on each request so a
 * deactivated admin loses access immediately, and the role always follows ADMIN_EMAILS.
 */
export async function getAdmin(): Promise<AdminSession | null> {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.toLowerCase();
  if (!email) return null;
  const user = await prisma.adminUser.findUnique({ where: { email } });
  if (!user || !user.active) return null;
  return { email, name: user.name, role: roleFor(email) };
}

/** For pages: redirects to login when signed out, and to the dashboard when the role is too low. */
export async function requireAdminPage(role: Role = "VOLUNTEER") {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  if (role === "SUPERADMIN" && admin.role !== "SUPERADMIN") redirect("/admin?denied=1");
  return admin;
}

/** For server actions and route handlers: throws instead of redirecting. */
export async function requireAdmin(role: Role = "VOLUNTEER") {
  const admin = await getAdmin();
  if (!admin) throw new AppError("FORBIDDEN", "Please sign in again.");
  if (role === "SUPERADMIN" && admin.role !== "SUPERADMIN") throw new AppError("FORBIDDEN", "Only superadmins can do that.");
  return admin;
}
