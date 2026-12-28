import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";
import {
	listChangedFiles,
	matchesContractPattern,
	shouldRunContractVerify,
	verifyContract,
} from "../../src/batch/contract-verify.mjs";
import {
	parseAggregateBranchCoverage,
	parseAggregateLineCoverage,
} from "../../scripts/coverage-parse.mjs";
import { parseContract } from "../../src/tasks/packet/parse-prompt.mjs";
import { validateContract } from "../../src/tasks/packet/validate-contract.mjs";

async function withWorktree(run) {
	const worktreePath = await mkdtemp(path.join(os.tmpdir(), "spine-contract-verify-"));
	try {
		await run(worktreePath);
	} finally {
		await rm(worktreePath, { recursive: true, force: true });
	}
}

test("verifyContract passes when testCommand exits 0", async () => {
	await withWorktree(async (worktreePath) => {
		const result = await verifyContract(worktreePath, {
			testCommand: "true",
			artifactsMustExist: [],
		});

		assert.equal(result.ok, true);
		assert.equal(result.checks.length, 1);
		assert.equal(result.checks[0].field, "testCommand");
		assert.equal(result.checks[0].ok, true);
	});
});

test("verifyContract fails when testCommand exits non-zero", async () => {
	await withWorktree(async (worktreePath) => {
		const result = await verifyContract(worktreePath, {
			testCommand: "false",
			artifactsMustExist: [],
		}, { contract: { testRetries: 0 } });

		assert.equal(result.ok, false);
		assert.equal(result.checks[0].field, "testCommand");
		assert.equal(result.checks[0].ok, false);
		assert.match(result.checks[0].message, /Contract testCommand failed/);
	});
});

test("verifyContract checks artifactsMustExist paths in worktree", async () => {
	await withWorktree(async (worktreePath) => {
		const artifactRel = "artifacts/proof.txt";
		fs.mkdirSync(path.join(worktreePath, "artifacts"), { recursive: true });
		fs.writeFileSync(path.join(worktreePath, artifactRel), "ok", "utf-8");

		const result = await verifyContract(worktreePath, {
			testCommand: null,
			artifactsMustExist: [artifactRel, "missing/file.txt"],
		});

		assert.equal(result.ok, false);
		assert.equal(result.checks.length, 2);
		assert.equal(result.checks[0].ok, true);
		assert.equal(result.checks[1].ok, false);
		assert.equal(result.checks[1].message, "Contract artifactsMustExist: missing missing/file.txt");
	});
});

test("verifyContract expands glob patterns in artifactsMustExist", async () => {
	await withWorktree(async (worktreePath) => {
		const artifactDir = "docs/adoption";
		fs.mkdirSync(path.join(worktreePath, artifactDir), { recursive: true });
		fs.writeFileSync(
			path.join(worktreePath, artifactDir, "consumer-pilot-report-2026-06-12.md"),
			"# report\n",
			"utf-8",
		);

		const result = await verifyContract(worktreePath, {
			testCommand: null,
			artifactsMustExist: [`${artifactDir}/consumer-pilot-report-*.md`],
		});

		assert.equal(result.ok, true);
		assert.equal(result.checks.length, 1);
		assert.equal(result.checks[0].ok, true);
		assert.match(result.checks[0].message, /consumer-pilot-report-2026-06-12\.md/);
	});
});

test("verifyContract returns ok with empty checks when contract has no verify fields", async () => {
	await withWorktree(async (worktreePath) => {
		const result = await verifyContract(worktreePath, {
			testCommand: null,
			artifactsMustExist: [],
		});

		assert.equal(result.ok, true);
		assert.deepEqual(result.checks, []);
	});
});

test("verifyContract enforces fileScopeMustChange and fileScopeMustNotChange", async () => {
	const worktreePath = await initGitRepo("spine-contract-scope-");
	try {
		fs.mkdirSync(path.join(worktreePath, "src", "batch"), { recursive: true });
		fs.mkdirSync(path.join(worktreePath, "src", "planner"), { recursive: true });
		fs.writeFileSync(path.join(worktreePath, "src/batch/review.mjs"), "export const x = 1;\n");
		fs.writeFileSync(path.join(worktreePath, "src/planner/index.mjs"), "export const y = 1;\n");
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "init"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["checkout", "-b", "lane-1"], { cwd: worktreePath, stdio: "ignore" });
		fs.writeFileSync(path.join(worktreePath, "src/planner/index.mjs"), "export const y = 2;\n");
		execFileSync("git", ["add", "src/planner/index.mjs"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "planner change"], { cwd: worktreePath, stdio: "ignore" });

		const changed = listChangedFiles(worktreePath, "main");
		assert.ok(changed.includes("src/planner/index.mjs"));

		const result = await verifyContract(
			worktreePath,
			{
				testCommand: "true",
				fileScopeMustChange: ["src/planner/index.mjs"],
				fileScopeMustNotChange: ["src/batch/**"],
				artifactsMustExist: [],
			},
			{ baseBranch: "main" },
		);

		assert.equal(result.ok, true);

		const forbidden = await verifyContract(
			worktreePath,
			{
				testCommand: null,
				fileScopeMustChange: ["src/missing.mjs"],
				fileScopeMustNotChange: [],
				artifactsMustExist: [],
			},
			{ baseBranch: "main" },
		);
		assert.equal(forbidden.ok, false);
		const scopeCheck = forbidden.checks.find((check) => check.field === "fileScopeMustChange");
		assert.match(scopeCheck?.message ?? "", /no matching changes/);
	} finally {
		await destroyGitRepo(worktreePath);
	}
});

test("verifyContract checks minLineCoverage from command output", async () => {
	await withWorktree(async (worktreePath) => {
		const result = await verifyContract(worktreePath, {
			testCommand: "printf '%s\\n' 'all files          |    82.50 |'",
			minLineCoverage: 77,
			artifactsMustExist: [],
		});

		assert.equal(result.ok, true);
		const coverageCheck = result.checks.find((check) => check.field === "minLineCoverage");
		assert.ok(coverageCheck?.ok);
		assert.match(coverageCheck.message, /82\.50%/);
	});
});

test("shouldRunContractVerify skips legacy TP-* tasks and absent contract sections", () => {
	assert.equal(
		shouldRunContractVerify(
			"TP-012",
			{ hasSection: true, testCommand: "true", fileScopeMustChange: [], fileScopeMustNotChange: [], minLineCoverage: null, artifactsMustExist: [] },
			{ contract: { mode: "required", legacyTaskIdPrefixes: ["TP-"] } },
		),
		false,
	);
	assert.equal(
		shouldRunContractVerify(
			"SP-155",
			{ hasSection: false, testCommand: null, fileScopeMustChange: [], fileScopeMustNotChange: [], minLineCoverage: null, artifactsMustExist: [] },
			{ contract: { mode: "required" } },
		),
		false,
	);
	assert.equal(
		shouldRunContractVerify(
			"SP-155",
			{ hasSection: true, testCommand: "true", fileScopeMustChange: [], fileScopeMustNotChange: [], minLineCoverage: null, artifactsMustExist: [] },
			{ contract: { mode: "required" } },
		),
		true,
	);
});

test("matchesContractPattern supports glob paths", () => {
	assert.equal(matchesContractPattern("src/planner/index.mjs", "src/planner/**"), true);
	assert.equal(matchesContractPattern("README.md", "src/**"), false);
});

test("aggregate coverage parsers read line and branch table columns", () => {
	const output = "all files          |    83.44 |    79.50 |    92.00 |\n";
	assert.equal(parseAggregateLineCoverage(output), 83.44);
	assert.equal(parseAggregateBranchCoverage(output), 79.5);
});

const SP193_SHAPED_PROMPT = `# Task: SP-193 — Post-.DONE worker grace watchdog

## Mission
x

## Dependencies
- **None**

## File Scope
- \`src/batch/worker-host.mjs\`
- \`src/config/defaults.mjs\`
- \`tests/batch/worker-post-done-grace.test.mjs\`

## Contract

| Field | Value |
|-------|-------|
| testCommand | \`true\` |
| fileScopeMustChange | \`src/batch/worker-host.mjs\`, \`src/config/defaults.mjs\`, \`tests/batch/worker-post-done-grace.test.mjs\` |
| fileScopeMustNotChange | |
| artifactsMustExist | |

## Steps
### Step 1: Testing & Verification
- [ ] t

## Completion Criteria
- [ ] done

## Do NOT
- n
`;

const SP193_PLACEHOLDER_PROMPT = SP193_SHAPED_PROMPT.replace(
	"| fileScopeMustChange | `src/batch/worker-host.mjs`, `src/config/defaults.mjs`, `tests/batch/worker-post-done-grace.test.mjs` |",
	"| fileScopeMustChange | see File Scope |",
).replace("| fileScopeMustNotChange | |", "| fileScopeMustNotChange | — |");

test("SP-193-shaped placeholder contract fails validateContract in required mode", () => {
	const parsed = parseContract(SP193_PLACEHOLDER_PROMPT);
	const result = validateContract(parsed, { mode: "required", taskId: "SP-193" });

	assert.equal(result.ok, false);
	assert.match(result.errors.join("\n"), /em-dash placeholder/);
	assert.deepEqual(parsed.fileScopeMustChange, [
		"src/batch/worker-host.mjs",
		"src/config/defaults.mjs",
		"tests/batch/worker-post-done-grace.test.mjs",
	]);
});

test("verifyContract passes SP-193-shaped contract when scoped files changed", async () => {
	const worktreePath = await initGitRepo("spine-contract-sp193-");
	try {
		fs.mkdirSync(path.join(worktreePath, "src/batch"), { recursive: true });
		fs.mkdirSync(path.join(worktreePath, "src/config"), { recursive: true });
		fs.mkdirSync(path.join(worktreePath, "tests/batch"), { recursive: true });
		fs.writeFileSync(path.join(worktreePath, "src/batch/worker-host.mjs"), "export const v = 1;\n");
		fs.writeFileSync(path.join(worktreePath, "src/config/defaults.mjs"), "export const d = 1;\n");
		fs.writeFileSync(
			path.join(worktreePath, "tests/batch/worker-post-done-grace.test.mjs"),
			"export const t = 1;\n",
		);
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "init"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["checkout", "-b", "lane-sp193"], { cwd: worktreePath, stdio: "ignore" });

		fs.writeFileSync(path.join(worktreePath, "src/batch/worker-host.mjs"), "export const v = 2;\n");
		fs.writeFileSync(path.join(worktreePath, "src/config/defaults.mjs"), "export const d = 2;\n");
		fs.writeFileSync(path.join(worktreePath, "tests/batch/worker-post-done-grace.test.mjs"), "export const t = 2;\n");
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "sp193 scope"], { cwd: worktreePath, stdio: "ignore" });

		const parsed = parseContract(SP193_SHAPED_PROMPT);
		const validation = validateContract(parsed, { mode: "required", taskId: "SP-193" });
		assert.equal(validation.ok, true, validation.errors.join("\n"));

		const result = await verifyContract(
			worktreePath,
			{
				testCommand: parsed.testCommand,
				fileScopeMustChange: parsed.fileScopeMustChange,
				fileScopeMustNotChange: parsed.fileScopeMustNotChange,
				minLineCoverage: parsed.minLineCoverage,
				artifactsMustExist: parsed.artifactsMustExist,
			},
			{ baseBranch: "main" },
		);

		assert.equal(result.ok, true, result.checks.map((check) => check.message).join("\n"));
		const scopeChecks = result.checks.filter((check) => check.field === "fileScopeMustChange");
		assert.equal(scopeChecks.length, 3);
		assert.ok(scopeChecks.every((check) => check.ok));
	} finally {
		await destroyGitRepo(worktreePath);
	}
});

test("fileScopeMustChange trailing-slash pattern matches files under directory prefix", async () => {
	const worktreePath = await initGitRepo("spine-contract-trailing-slash-");
	try {
		fs.mkdirSync(path.join(worktreePath, "src/domain/types"), { recursive: true });
		fs.writeFileSync(path.join(worktreePath, "src/domain/types/user.ts"), "export type User = {};\n");
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "init"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["checkout", "-b", "lane-trailing"], { cwd: worktreePath, stdio: "ignore" });

		fs.writeFileSync(path.join(worktreePath, "src/domain/types/user.ts"), "export type User = { id: string };\n");
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "update types"], { cwd: worktreePath, stdio: "ignore" });

		const result = await verifyContract(
			worktreePath,
			{
				testCommand: null,
				fileScopeMustChange: ["src/domain/types/"],
				fileScopeMustNotChange: [],
				artifactsMustExist: [],
			},
			{ baseBranch: "main" },
		);

		assert.equal(result.ok, true);
		const scopeCheck = result.checks.find((c) => c.field === "fileScopeMustChange");
		assert.equal(scopeCheck.ok, true);
		assert.match(scopeCheck.message, /fileScopeMustChange matched/);
	} finally {
		await destroyGitRepo(worktreePath);
	}
});

test("fileScopeMustChange trailing-slash pattern fails when no files under prefix changed", async () => {
	const worktreePath = await initGitRepo("spine-contract-trailing-slash-neg-");
	try {
		fs.mkdirSync(path.join(worktreePath, "src/domain/types"), { recursive: true });
		fs.mkdirSync(path.join(worktreePath, "src/other"), { recursive: true });
		fs.writeFileSync(path.join(worktreePath, "src/domain/types/user.ts"), "export type User = {};\n");
		fs.writeFileSync(path.join(worktreePath, "src/other/util.ts"), "export const x = 1;\n");
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "init"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["checkout", "-b", "lane-trailing-neg"], { cwd: worktreePath, stdio: "ignore" });

		fs.writeFileSync(path.join(worktreePath, "src/other/util.ts"), "export const x = 2;\n");
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "unrelated change"], { cwd: worktreePath, stdio: "ignore" });

		const result = await verifyContract(
			worktreePath,
			{
				testCommand: null,
				fileScopeMustChange: ["src/domain/types/"],
				fileScopeMustNotChange: [],
				artifactsMustExist: [],
			},
			{ baseBranch: "main" },
		);

		assert.equal(result.ok, false);
		const scopeCheck = result.checks.find((c) => c.field === "fileScopeMustChange");
		assert.equal(scopeCheck.ok, false);
		assert.match(scopeCheck.message, /no matching changes/);
	} finally {
		await destroyGitRepo(worktreePath);
	}
});

test("fileScopeMustChange exact-path and glob behavior preserved alongside trailing-slash", async () => {
	const worktreePath = await initGitRepo("spine-contract-trailing-slash-regression-");
	try {
		fs.mkdirSync(path.join(worktreePath, "src/batch"), { recursive: true });
		fs.mkdirSync(path.join(worktreePath, "src/planner"), { recursive: true });
		fs.writeFileSync(path.join(worktreePath, "src/batch/review.mjs"), "export const x = 1;\n");
		fs.writeFileSync(path.join(worktreePath, "src/planner/index.mjs"), "export const y = 1;\n");
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "init"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["checkout", "-b", "lane-regression"], { cwd: worktreePath, stdio: "ignore" });

		fs.writeFileSync(path.join(worktreePath, "src/planner/index.mjs"), "export const y = 2;\n");
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "planner edit"], { cwd: worktreePath, stdio: "ignore" });

		const result = await verifyContract(
			worktreePath,
			{
				testCommand: null,
				fileScopeMustChange: ["src/planner/index.mjs", "src/planner/**"],
				fileScopeMustNotChange: [],
				artifactsMustExist: [],
			},
			{ baseBranch: "main" },
		);

		assert.equal(result.ok, true);
		const scopeChecks = result.checks.filter((c) => c.field === "fileScopeMustChange");
		assert.equal(scopeChecks.length, 2);
		assert.ok(scopeChecks.every((c) => c.ok));
	} finally {
		await destroyGitRepo(worktreePath);
	}
});
