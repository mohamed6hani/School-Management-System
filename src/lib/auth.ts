import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "./prisma";
import { DEPLOYMENT_SCHOOL_ID } from "./deployment";

if (!process.env.BETTER_AUTH_SECRET) {
  throw new Error("BETTER_AUTH_SECRET is not set. Copy .env.example to .env.");
}

const isProduction = process.env.NODE_ENV === "production";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "sqlite" }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3400",

  /**
   * better-auth rejects any request whose `Origin` header does not match
   * `baseURL` (CSRF protection), and the origin this app is reached on is not
   * fixed in development: the port can change between runs,
   * and a browser may address it as either `localhost` or `127.0.0.1` — which
   * are *different origins* to the check. A single BETTER_AUTH_URL cannot
   * cover all of those, so every dev login failed with 403 INVALID_ORIGIN.
   *
   * These entries are appended to the baseURL origin, never replacing it. The
   * `*` only widens the port: `http://localhost.evil.com` does NOT match,
   * because the pattern is anchored on the full origin.
   *
   * Production trusts baseURL alone — no loopback, no wildcards.
   */
  trustedOrigins: isProduction
    ? []
    : ["http://localhost:*", "http://127.0.0.1:*"],

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // Self-signup is off: a school issues accounts, it does not accept walk-ins.
    // Staff create users through the admin console, which enforces rank checks.
    disableSignUp: true,
  },

  rateLimit: {
    // better-auth only turns this on in production by default; enabled here so
    // dev behaves like prod and the cap is exercised before any deploy. The
    // seed writes through Prisma directly, so it is unaffected.
    enabled: true,
    window: 60,
    max: 120,
    customRules: {
      // Credential guessing is the attack that matters: 5 tries/min/IP.
      "/sign-in/email": { window: 60, max: 5 },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },

  databaseHooks: {
    session: {
      create: {
        // Enforce the deployment boundary before a credential becomes an
        // authenticated session. Page-level getActor checks remain a second
        // layer, but a user from another school must never sign in here.
        before: async (session) => {
          const user = await prisma.user.findFirst({
            where: { id: session.userId, schoolId: DEPLOYMENT_SCHOOL_ID },
            select: { id: true },
          });
          return user !== null;
        },
      },
    },
  },

  user: {
    additionalFields: {
      // `input: false` is the important bit — it strips these from any
      // client-supplied payload, so nobody can POST themselves a DIRECTOR role.
      role: { type: "string", required: false, defaultValue: "STUDENT", input: false },
      // A browser can never choose its tenant. The deployment/database owns
      // exactly one school and stamps every issued account with that scope.
      schoolId: {
        type: "string",
        required: true,
        defaultValue: DEPLOYMENT_SCHOOL_ID,
        input: false,
      },
      title: { type: "string", required: false, input: false },
      bio: { type: "string", required: false, input: false },
      departmentId: { type: "string", required: false, input: false },
    },
  },

  plugins: [nextCookies()],
});

export type Auth = typeof auth;
