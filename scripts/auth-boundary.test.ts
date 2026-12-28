import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/index.js";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");

function databaseUrl(path: string): string {
  return `file:${path.replaceAll("\\", "/")}`;
}

test("Better Auth creates only same-school sessions", async () => {
  const directory = mkdtempSync(join(tmpdir(), "education-auth-boundary-"));
  const path = join(directory, "auth.db");
  const originalEnvironment = {
    DATABASE_URL: process.env.DATABASE_URL,
    CORE_SCHOOL_ID: process.env.CORE_SCHOOL_ID,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    NODE_ENV: process.env.NODE_ENV,
  };

  process.env.DATABASE_URL = databaseUrl(path);
  process.env.CORE_SCHOOL_ID = "school-a";
  process.env.BETTER_AUTH_SECRET = "integration-test-secret-that-is-at-least-32-bytes";
  process.env.BETTER_AUTH_URL = "http://school-a.example.test";
  Object.assign(process.env, { NODE_ENV: "production" });

  let fixturePrisma: PrismaClient | undefined;
  let appPrisma: PrismaClient | undefined;
  try {
    const push = spawnSync(
      process.execPath,
      [
        prismaCli,
        "db",
        "push",
        "--schema",
        join(projectRoot, "prisma", "schema.prisma"),
        "--skip-generate",
      ],
      { cwd: projectRoot, env: process.env, encoding: "utf8" },
    );
    assert.equal(push.status, 0, push.stderr || push.stdout);

    fixturePrisma = new PrismaClient();
    await fixturePrisma.school.createMany({
      data: [
        { id: "school-a", name: "School A" },
        { id: "school-b", name: "School B" },
      ],
    });
    for (const [id, email, schoolId] of [
      ["user-a", "user-a@example.test", "school-a"],
      ["user-b", "user-b@example.test", "school-b"],
    ] as const) {
      await fixturePrisma.user.create({
        data: { id, email, name: id, emailVerified: true, schoolId },
      });
      await fixturePrisma.account.create({
        data: {
          id: `account-${id}`,
          accountId: id,
          providerId: "credential",
          userId: id,
          password: await hashPassword("Password123!"),
        },
      });
    }

    const [{ auth }, prismaModule] = await Promise.all([
      import("../src/lib/auth.js"),
      import("../src/lib/prisma.js"),
    ]);
    appPrisma = prismaModule.prisma;
    const headers = new Headers({ origin: "http://school-a.example.test" });

    const accepted = await auth.api.signInEmail({
      body: { email: "user-a@example.test", password: "Password123!" },
      headers,
    });
    assert.equal(accepted.user.schoolId, "school-a");
    assert.ok(accepted.token);

    const originalConsoleError = console.error;
    try {
      // Better Auth logs the expected hook cancellation before throwing it.
      // The assertions below verify the structured failure, so keep TAP clean.
      console.error = () => undefined;
      await assert.rejects(
        () =>
          auth.api.signInEmail({
            body: { email: "user-b@example.test", password: "Password123!" },
            headers,
          }),
        (error: unknown) => {
          const authError = error as {
            status?: string;
            body?: { code?: string; message?: string };
          };
          assert.equal(authError.status, "UNAUTHORIZED");
          assert.equal(authError.body?.code, "FAILED_TO_CREATE_SESSION");
          return true;
        },
      );
    } finally {
      console.error = originalConsoleError;
    }

    assert.deepEqual(
      await fixturePrisma.session.findMany({ select: { userId: true } }),
      [{ userId: "user-a" }],
    );
  } finally {
    await appPrisma?.$disconnect();
    await fixturePrisma?.$disconnect();
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(directory, { recursive: true, force: true });
  }
});
