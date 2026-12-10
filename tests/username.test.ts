import assert from "node:assert/strict";
import test from "node:test";
import { normalizeUsername, USERNAME_PATTERN } from "../lib/username";

test("normalizeUsername trims and lowercases, and tolerates empty input", () => {
  assert.equal(normalizeUsername("  Budi.Santoso "), "budi.santoso");
  assert.equal(normalizeUsername(undefined), "");
  assert.equal(normalizeUsername(null), "");
});

test("username pattern accepts simple handles only", () => {
  for (const valid of ["budi", "budi_s", "budi-s", "budi.s", "abc123"]) {
    assert.ok(USERNAME_PATTERN.test(valid), valid);
  }
  for (const invalid of ["ab", "budi santoso", "budi@mail.com", "budi!", "x".repeat(33)]) {
    assert.ok(!USERNAME_PATTERN.test(invalid), invalid);
  }
});
