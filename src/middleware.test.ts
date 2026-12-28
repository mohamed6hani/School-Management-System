import assert from "node:assert/strict";
import test from "node:test";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { config, middleware } from "./middleware";

test("middleware matcher covers Better Auth while excluding static assets", () => {
  assert.equal(
    unstable_doesMiddlewareMatch({
      config,
      nextConfig: {},
      url: "https://school.example.test/api/auth/get-session",
    }),
    true,
  );
  assert.equal(
    unstable_doesMiddlewareMatch({
      config,
      nextConfig: {},
      url: "https://school.example.test/_next/static/chunks/app.js",
    }),
    false,
  );
});

test("middleware applies CSP and baseline headers to Better Auth responses", () => {
  const response = middleware(
    new NextRequest("https://school.example.test/api/auth/get-session"),
  );
  assert.match(response.headers.get("Content-Security-Policy") ?? "", /'nonce-[^']+'/);
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
});
