import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";
import { verifyContract } from "../../src/batch/contract-verify.mjs";

const CONTRACT_BASE = {
	testCommand: null,
	reviewCommand: null,
	fileScopeMustNotChange: [],
	artifactsMustExist: [],
};

/**
 * Build a lane that changes `Shared/AccessibilityID.swift` on its own branch,
 * mirroring a worker that edited the tracked file (#398).
 *
 * @param {(worktreePath: string) => Promise<void>} run
 */
async function withLaneChangingSharedFile(run) {
	const worktreePath = await initGitRepo("spine-contract-scope-hint-");
	try {
		// The tracked file must already exist on main, as in the SP-082 packet.
		fs.mkdirSync(path.join(worktreePath, "Shared"), { recursive: true });
		fs.writeFileSync(path.join(worktreePath, "Shared", "AccessibilityID.swift"), "let id = 0\n");
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-q", "-m", "add shared file on main"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["checkout", "-q", "-b", "lane"], { cwd: worktreePath, stdio: "ignore" });
		fs.writeFileSync(path.join(worktreePath, "Shared", "AccessibilityID.swift"), "let id = 1\n");
		execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-q", "-m", "worker change"], { cwd: worktreePath, stdio: "ignore" });
		await run(worktreePath);
	} finally {
		await destroyGitRepo(worktreePath);
	}
}

test("verifyContract explains a wrong fileScopeMustChange prefix and suggests the tracked path (#398)", async () => {
	await withLaneChangingSharedFile(async (worktreePath) => {
		const result = await verifyContract(
			worktreePath,
			{ ...CONTRACT_BASE, fileScopeMustChange: ["HarmoniAudio/Shared/AccessibilityID.swift"] },
			{ baseBranch: "main" },
		);
		const scopeCheck = result.checks.find((check) => check.field === "fileScopeMustChange");
		assert.equal(result.ok, false);
		assert.equal(scopeCheck.ok, false);
		assert.match(scopeCheck.message, /no matching changes for HarmoniAudio\/Shared\/AccessibilityID\.swift/);
		assert.match(scopeCheck.message, /did you mean "Shared\/AccessibilityID\.swift"/);
	});
});

test("verifyContract passes when fileScopeMustChange names the tracked path (#398 control)", async () => {
	await withLaneChangingSharedFile(async (worktreePath) => {
		const result = await verifyContract(
			worktreePath,
			{ ...CONTRACT_BASE, fileScopeMustChange: ["Shared/AccessibilityID.swift"] },
			{ baseBranch: "main" },
		);
		const scopeCheck = result.checks.find((check) => check.field === "fileScopeMustChange");
		assert.equal(result.ok, true);
		assert.equal(scopeCheck.ok, true);
	});
});
