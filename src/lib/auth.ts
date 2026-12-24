import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";

const credentialsSchema = z.object({ username: z.string().trim().min(1).max(100), password: z.string().min(4).max(200) });

export const authOptions: NextAuthOptions = {
    secret: process.env.NEXTAUTH_SECRET,
    session: { strategy: "jwt", maxAge: 60 * 60 * 8 },
    pages: { signIn: "/login" },
    providers: [CredentialsProvider({
        name: "Benutzername und Passwort",
        credentials: { username: { label: "Benutzername", type: "text" }, password: { label: "Passwort", type: "password" } },
        async authorize(credentials) {
            const parsed = credentialsSchema.safeParse(credentials);
            if (!parsed.success) return null;
            const user = await prisma.user.findFirst({
                where: { name: { equals: parsed.data.username, mode: "insensitive" } },
                orderBy: { createdAt: "asc" },
            });
            if (!user?.active || !(await compare(parsed.data.password, user.passwordHash))) return null;
            return { id: user.id, name: user.name, email: user.email ?? undefined, role: user.role };
        },
    })],
    callbacks: {
        async jwt({ token, user }) {
            if (user) {
                token.sub = user.id;
                token.role = user.role;
            }
            return token;
        },
        async session({ session, token }) {
            if (session.user) {
                session.user.id = token.sub ?? "";
                session.user.role = token.role ?? "STAFF";
            }
            return session;
        },
    },
};
