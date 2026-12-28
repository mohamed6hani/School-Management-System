import test from "node:test";
import assert from "node:assert/strict";
import {
  ROLES,
  ROLE_ORDER,
  STAFF_ROLES,
  assignableRoles,
  can,
  isGuardian,
  isStaff,
  outranks,
  toRole,
} from "./rbac";

test("unknown or corrupt roles degrade to STUDENT, never upward", () => {
  assert.equal(toRole("SUPERUSER"), "STUDENT");
  assert.equal(toRole(undefined), "STUDENT");
  assert.equal(toRole(null), "STUDENT");
  assert.equal(toRole(42), "STUDENT");
  assert.equal(can("SUPERUSER", "grade:write"), false);
  assert.equal(can("__proto__", "user:manage"), false);
});

test("rank and grants are independent axes", () => {
  // Seniority never implies a teaching duty: nobody above faculty can
  // enter first-hand grades, even though they outrank every teacher.
  assert.equal(outranks("DIRECTOR", "TEACHER"), true);
  assert.equal(can("DIRECTOR", "grade:write"), false);
  assert.equal(can("PRINCIPAL", "grade:write"), false);
  assert.equal(can("ADMIN", "grade:write"), false);
  // The override path exists, is separate, and is held only at the top.
  assert.equal(can("PRINCIPAL", "grade:override"), true);
  assert.equal(can("TEACHER", "grade:override"), false);
  // Only faculty write grades.
  assert.equal(can("TEACHER", "grade:write"), true);
  assert.equal(can("PROFESSOR", "grade:write"), true);
});

test("outranks is strict — peers can never act on each other", () => {
  for (const role of ROLE_ORDER) {
    assert.equal(outranks(role, role), false, `${role} must not outrank itself`);
  }
  assert.equal(outranks("TEACHER", "PRINCIPAL"), false);
});

test("assignableRoles: only role:assign holders, only strictly below own rank", () => {
  assert.deepEqual(assignableRoles("TEACHER"), []);
  assert.deepEqual(assignableRoles("ADMIN"), []);
  assert.deepEqual(assignableRoles("PRINCIPAL"), [
    "ADMIN",
    "PROFESSOR",
    "TEACHER",
    "PARENT",
    "STUDENT",
  ]);
  const directorCanAssign = assignableRoles("DIRECTOR");
  assert.equal(directorCanAssign.includes("DIRECTOR"), false);
  assert.equal(directorCanAssign.includes("PRINCIPAL"), true);
});

test("parents and students are not staff", () => {
  assert.equal(isStaff("PARENT"), false);
  assert.equal(isStaff("STUDENT"), false);
  assert.equal(isStaff("TEACHER"), true);
  assert.equal(isStaff("DIRECTOR"), true);
  assert.equal(STAFF_ROLES.includes("PARENT"), false);
  assert.equal(STAFF_ROLES.includes("STUDENT"), false);
});

test("parent scope is a mirror of the child, never a superset", () => {
  assert.equal(can("PARENT", "grade:read:children"), true);
  assert.equal(can("PARENT", "grade:read:any"), false);
  assert.equal(can("PARENT", "user:read"), false);
  assert.equal(can("PARENT", "guardian:read"), false);
  assert.equal(can("PARENT", "grade:write"), false);
  assert.equal(isGuardian("PARENT"), true);
  assert.equal(isGuardian("TEACHER"), false);
});

test("role ladder is strictly ordered with unique levels", () => {
  const levels = ROLE_ORDER.map((role) => ROLES[role].level);
  for (let i = 1; i < levels.length; i++) {
    assert.ok(levels[i - 1] > levels[i], "levels must strictly descend");
  }
});
