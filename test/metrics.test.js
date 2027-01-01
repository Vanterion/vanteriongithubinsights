import test from "node:test";
import assert from "node:assert/strict";
import { isValidGitHubUsername, summarizeRepositories } from "../src/metrics.js";

test("accepts valid GitHub usernames", () => {
  assert.equal(isValidGitHubUsername("Vanterion"), true);
  assert.equal(isValidGitHubUsername("octo-cat"), true);
  assert.equal(isValidGitHubUsername("a"), true);
  assert.equal(isValidGitHubUsername("a".repeat(39)), true);
});

test("rejects invalid GitHub usernames", () => {
  for (const value of ["", "-octocat", "octocat-", "two words", "a".repeat(40), "octo_cat", null, 12]) {
    assert.equal(isValidGitHubUsername(value), false);
  }
});

test("summarizes repository stars, forks and count", () => {
  assert.deepEqual(summarizeRepositories([
    { stargazers_count: 4, forks_count: 2 },
    { stargazers_count: 6, forks_count: 3 },
    { stargazers_count: 0, forks_count: 1 }
  ]), { stars: 10, forks: 6, count: 3 });
});

test("treats missing and invalid repository counters as zero", () => {
  assert.deepEqual(summarizeRepositories([
    {},
    { stargazers_count: null, forks_count: "not-a-number" },
    { stargazers_count: -4, forks_count: -2 }
  ]), { stars: 0, forks: 0, count: 3 });
});

test("rejects a non-array repository value", () => {
  assert.throws(() => summarizeRepositories(null), {
    name: "TypeError",
    message: "Repositories must be an array."
  });
});
