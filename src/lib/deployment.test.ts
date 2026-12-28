import assert from "node:assert/strict";
import test from "node:test";
import { resolveDeploymentSchoolId } from "./deployment";

test("development uses the isolated demo-school identity by default", () => {
  assert.equal(resolveDeploymentSchoolId({ NODE_ENV: "development" }), "core-academy");
});

test("production refuses to start without an explicit school identity", () => {
  assert.throws(
    () => resolveDeploymentSchoolId({ NODE_ENV: "production" }),
    /CORE_SCHOOL_ID is required in production/,
  );
});

test("configured school identities are normalized and validated", () => {
  assert.equal(
    resolveDeploymentSchoolId({ NODE_ENV: "production", CORE_SCHOOL_ID: " Nile-School " }),
    "nile-school",
  );
  assert.throws(
    () => resolveDeploymentSchoolId({ NODE_ENV: "production", CORE_SCHOOL_ID: "../school" }),
    /lowercase slug/,
  );
});

