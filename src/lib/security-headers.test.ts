import assert from "node:assert/strict";
import test from "node:test";
import { buildContentSecurityPolicy, SECURITY_HEADERS } from "./security-headers";

test("production CSP nonces scripts and blocks framing/plugins", () => {
  const policy = buildContentSecurityPolicy("test-nonce", false);
  assert.match(policy, /script-src 'self' 'nonce-test-nonce' 'strict-dynamic'/);
  assert.doesNotMatch(policy, /script-src[^;]*'unsafe-inline'/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.doesNotMatch(policy, /unsafe-eval/);
});

test("development CSP permits only the eval capability needed by Next HMR", () => {
  assert.match(buildContentSecurityPolicy("dev", true), /'unsafe-eval'/);
});

test("baseline response headers disable sniffing and browser capabilities", () => {
  assert.equal(SECURITY_HEADERS["X-Content-Type-Options"], "nosniff");
  assert.equal(SECURITY_HEADERS["X-Frame-Options"], "DENY");
  assert.match(SECURITY_HEADERS["Permissions-Policy"], /camera=\(\)/);
});

