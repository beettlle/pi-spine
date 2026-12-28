/**
 * Arch guard for SP-1015 / #323: the real-pi workflow must either execute the
 * real batch or skip explicitly, without hiding failures. CI coverage must not
 * silently disappear if its package script is renamed or removed.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const realPi = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/real-pi.yml"), "utf8");
const ci = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/ci.yml"), "utf8");

test("real-pi exposes the npm-installed pi binary and runs the real batch", () => {
	assert.ok(
		realPi.includes('run: echo "$GITHUB_WORKSPACE/node_modules/.bin" >> "$GITHUB_PATH"'),
		"npm ci local binaries must be added to PATH before checking for pi",
	);
	assert.match(realPi, /\.\/scripts\/real-pi-adoption-e2e\.sh --batch/);
});

test("real-pi missing-pi branch is an explicit summarized skip", () => {
	assert.match(realPi, /if ! command -v pi >\/dev\/null 2>&1; then/);
	assert.match(realPi, /::notice::pi not on PATH after npm ci .*skipping real-pi adoption E2E/);
	assert.ok(realPi.includes('} >> "$GITHUB_STEP_SUMMARY"'), "skip must write the GitHub job summary");
	assert.match(realPi, /\*\*Skipped:\*\*/);
	assert.match(realPi, /^\s+exit 0$/m);

	const scriptInvocations = realPi.match(/\.\/scripts\/real-pi-adoption-e2e\.sh(?: --batch)?/g) ?? [];
	assert.deepEqual(
		scriptInvocations,
		["./scripts/real-pi-adoption-e2e.sh --batch"],
		"the missing-pi branch must not invoke the fail-fast dry-run script",
	);
});

test("real-pi failures are visible", () => {
	assert.doesNotMatch(realPi, /^\s*continue-on-error\s*:/m);
});

test("CI coverage check cannot silently skip", () => {
	assert.match(ci, /^\s*run: npm run coverage:check$/m);
	assert.doesNotMatch(ci, /coverage:check\s+--if-present/);
});
