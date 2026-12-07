import { db, schema } from "@repo/db";
import { marketplace } from "@repo/config";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { queues } from "./lib/queues";

const webUrl = process.env.WEB_URL ?? "http://localhost:3000";

export const auth = betterAuth({
  appName: marketplace.name,
  // Browser traffic reaches the API through the Next.js rewrite on the web
  // origin, so cookies are first-party and the auth URL is the web URL.
  baseURL: process.env.BETTER_AUTH_URL ?? webUrl,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [webUrl],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
    // Shoppers can browse right away; checkout asks for a verified email (see orders.ts)
    requireEmailVerification: false,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await queues.emails.add("reset-password", { type: "reset-password", to: user.email, name: user.name, url });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      await queues.emails.add("verify-email", { type: "verify-email", to: user.email, name: user.name, url });
    },
  },
  socialProviders:
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          },
        }
      : undefined,
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "customer", input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  databaseHooks: {
    // Suspended accounts cannot start a new session (email, Google or after a password reset)
    session: {
      create: {
        before: async (s) => {
          const [u] = await db.select({ bannedAt: schema.user.bannedAt }).from(schema.user).where(eq(schema.user.id, s.userId));
          if (u?.bannedAt) throw new APIError("FORBIDDEN", { message: "บัญชีนี้ถูกระงับการใช้งาน", code: "ACCOUNT_SUSPENDED" });
        },
      },
    },
    user: {
      create: {
        after: async (u) => {
          await queues.emails.add("welcome", { type: "welcome", to: u.email, name: u.name });
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
