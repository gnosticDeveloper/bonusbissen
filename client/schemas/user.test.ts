import assert from "node:assert/strict";
import { test } from "node:test";
import { checkPassword, PASSWORD_PATTERN } from "./user";

const samples = [
  "",
  "abc",
  "abcdefgh",
  "ABCDEFGH",
  "Abcdefgh",
  "Abcdefg1",
  "Abcdef1!",
  "abcdef1!",
  "ABCDEF1!",
  "Abcdefg!",
  "Ab1!",
  "Contraseña1",
  "Pass word1",
  `Aa1!${"x".repeat(68)}`,
  `Aa1!${"x".repeat(69)}`,
];

test("meeting every live requirement is exactly matching PASSWORD_PATTERN", () => {
  for (const sample of samples) {
    const allMet = checkPassword(sample).every((check) => check.met);
    assert.equal(allMet, PASSWORD_PATTERN.test(sample), `mismatch for ${JSON.stringify(sample)}`);
  }
});

test("each unmet requirement is reported on its own", () => {
  const unmet = checkPassword("abcdefgh")
    .filter((check) => !check.met)
    .map((check) => check.id);
  assert.deepEqual(unmet, ["uppercase", "digit", "symbol"]);
});
