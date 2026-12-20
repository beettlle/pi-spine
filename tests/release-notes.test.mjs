import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { destroyGitRepo } from "./helpers/git-fixture.mjs";
import {
	buildReleaseNotes,
	parseCommits,
} from "../scripts/release-notes.mjs";

const SCRIPT_PATH = fileURLToPath(
	new URL("../scripts/release-notes.mjs", import.meta.url),
);

test("buildReleaseNotes groups feat/fix/docs sections and skips bookkeeping commits", () => {
	const commits = [
		{ hash: "h1", subject: "feat(SP-953): batch 20261213 worker completion", body: "" },
		{ hash: "h2", subject: "chore(SP-953): recreate .DONE — remediation complete", body: "" },
		{ hash: "h3", subject: "fix(SP-953): remediation cycle 2 — fixture teardown hardening", body: "" },
		{ hash: "h4", subject: "fix(SP-952): reconcile git probes surface CheckResult unknown", body: "" },
		{ hash: "h5", subject: "merge task/spine-lane-1 into orch/spine-lane-1", body: "" },
		{ hash: "h6", subject: "docs(SP-949): document fail-closed CheckResult unknown", body: "" },
		{ hash: "h7", subject: "2.42.0", body: "" },
		{ hash: "h8", subject: "docs(SP-952): complete Step 3 — STATUS discoveries logged", body: "" },
		{ hash: "h9", subject: "test(SP-952): add probe fixtures", body: "" },
	];

	const notes = buildReleaseNotes(commits, {
		tag: "v2.42.0",
		previousTag: "v2.41.0",
	});

	assert.match(notes, /^## pi-spine v2\.42\.0$/m);
	assert.match(notes, /\*\*Changes since v2\.41\.0\.\*\*/);
	assert.match(notes, /^### Features$/m);
	assert.match(notes, /^### Fixes$/m);
	assert.match(notes, /^### Docs$/m);
	assert.match(notes, /^- \*\*SP-953\*\*: batch 20261213 worker completion$/m);
	assert.match(notes, /^- \*\*SP-952\*\*: reconcile git probes surface CheckResult unknown$/m);
	assert.match(notes, /^- \*\*SP-949\*\*: document fail-closed CheckResult unknown$/m);
	// Skipped commits never surface, in any section.
	assert.doesNotMatch(notes, /\.DONE/);
	assert.doesNotMatch(notes, /remediation/);
	assert.doesNotMatch(notes, /merge task/);
	assert.doesNotMatch(notes, /STATUS discoveries/);
	assert.doesNotMatch(notes, /probe fixtures/);
	// The version-bump commit has no conventional type and is skipped.
	assert.ok(!notes.includes("2.42.0 worker"));
	const sectionOrder = ["### Features", "### Fixes", "### Docs"].map((heading) =>
		notes.indexOf(heading),
	);
	assert.ok(sectionOrder.every((index) => index >= 0));
	assert.ok(sectionOrder[0] < sectionOrder[1]);
	assert.ok(sectionOrder[1] < sectionOrder[2]);
});

test("buildReleaseNotes collapses entries per task ID using the first subject", () => {
	const commits = [
		{ hash: "a", subject: "feat(SP-100): batch abc worker completion", body: "" },
		{ hash: "b", subject: "feat(SP-100): complete Steps 1-2 — add the real feature", body: "" },
		{ hash: "c", subject: "feat(SP-100): complete Step 0 — preflight confirmed", body: "" },
		{ hash: "d", subject: "feat: standalone non-task change", body: "" },
	];

	const notes = buildReleaseNotes(commits, { tag: "v1.1.0", previousTag: "v1.0.0" });
	const bullets = notes.split("\n").filter((line) => line.startsWith("- "));

	assert.equal(bullets.length, 2);
	assert.equal(bullets[0], "- **SP-100**: batch abc worker completion");
	assert.equal(bullets[1], "- standalone non-task change");
});

test("buildReleaseNotes omits empty sections", () => {
	const commits = [
		{ hash: "a", subject: "fix: only a fix landed", body: "" },
	];

	const notes = buildReleaseNotes(commits, { tag: "v1.1.0", previousTag: "v1.0.0" });
	assert.match(notes, /^### Fixes$/m);
	assert.doesNotMatch(notes, /### Features/);
	assert.doesNotMatch(notes, /### Docs/);
	assert.doesNotMatch(notes, /### Closes/);
});

test("buildReleaseNotes extracts deduplicated Closes #N from commit bodies", () => {
	const commits = [
		{
			hash: "a",
			subject: "feat(SP-444): generate release notes from commit history",
			body: "Closes #444\n\nAlso closes the companion: Closes #361",
		},
		{ hash: "b", subject: "fix(SP-361): harden git probes", body: "Closes #361" },
		{
			hash: "c",
			subject: "docs: usage",
			body: "Mentions #999 without a Closes keyword.",
		},
	];

	const notes = buildReleaseNotes(commits, { tag: "v1.1.0", previousTag: "v1.0.0" });
	assert.match(notes, /^### Closes$/m);
	assert.deepEqual(
		notes.split("\n").filter((line) => line.startsWith("- #")),
		["- #361", "- #444"],
	);
	assert.doesNotMatch(notes, /#999/);
});

test("buildReleaseNotes with an empty range emits title and subtitle only", () => {
	const notes = buildReleaseNotes([], { tag: "v2.43.0", previousTag: "v2.42.0" });
	assert.equal(notes, "## pi-spine v2.43.0\n\n**Changes since v2.42.0.**\n");
});

test("parseCommits parses record/field separated git log output", () => {
	// Same format release-notes.mjs passes to git log: %H<x1f>%s<x1f>%b<x1e>.
	const raw = `h1\u001ffeat: a\u001f\u001e\nh2\u001ffix: b\u001fCloses #7\n\u001e`;
	const commits = parseCommits(raw);

	assert.equal(commits.length, 2);
	assert.deepEqual(commits[0], { hash: "h1", subject: "feat: a", body: "" });
	assert.deepEqual(commits[1], { hash: "h2", subject: "fix: b", body: "Closes #7\n" });
});

test("buildReleaseNotes rejects an empty tag", () => {
	assert.throws(() => buildReleaseNotes([], { tag: "" }), /non-empty tag/);
});

/** Create a throwaway git repo with a deterministic identity for CLI tests. */
function makeTempRepo() {
	const dir = mkdtempSync(path.join(os.tmpdir(), "spine-release-notes-"));
	const git = (...args) => execFileSync("git", args, { cwd: dir });
	git("init", "-q");
	git("config", "user.email", "test@example.com");
	git("config", "user.name", "Spine Release Notes Test");
	return { dir, git };
}

test("CLI exits 1 with a clear error when the tag does not exist", async () => {
	const { dir, git } = makeTempRepo();
	try {
		git("commit", "--allow-empty", "-m", "feat: initial");
		const result = spawnSync(process.execPath, [SCRIPT_PATH, "v9.9.9"], {
			cwd: dir,
			encoding: "utf8",
		});
		assert.equal(result.status, 1);
		assert.match(result.stderr, /tag "v9\.9\.9" does not exist/);
		assert.equal(result.stdout, "");
	} finally {
		// SP-685 pattern: retries + tolerates residual ENOTEMPTY (git-ai / scanner handles).
		await destroyGitRepo(dir);
	}
});

test("CLI exits 1 with usage when no tag argument is given", async () => {
	const { dir } = makeTempRepo();
	try {
		const result = spawnSync(process.execPath, [SCRIPT_PATH], {
			cwd: dir,
			encoding: "utf8",
		});
		assert.equal(result.status, 1);
		assert.match(result.stderr, /usage/i);
	} finally {
		await destroyGitRepo(dir);
	}
});

test("CLI renders grouped notes from git history between v tags", async () => {
	const { dir, git } = makeTempRepo();
	try {
		git("commit", "--allow-empty", "-m", "chore: seed baseline");
		git("tag", "v2.41.0");
		git("commit", "--allow-empty", "-m", "feat(SP-961): generate release notes from commit history");
		git("commit", "--allow-empty", "-m", "fix(SP-961): handle missing tags clearly");
		git("commit", "--allow-empty", "-m", "chore(SP-961): remove stray test.txt");
		git("commit", "--allow-empty", "-m", "docs: publish grouped release notes");
		git("tag", "v2.42.0");

		const result = spawnSync(process.execPath, [SCRIPT_PATH, "v2.42.0"], {
			cwd: dir,
			encoding: "utf8",
		});

		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /^## pi-spine v2\.42\.0$/m);
		assert.match(result.stdout, /\*\*Changes since v2\.41\.0\.\*\*/);
		assert.match(result.stdout, /^- \*\*SP-961\*\*: generate release notes from commit history$/m);
		assert.match(result.stdout, /^### Fixes$/m);
		assert.match(result.stdout, /^- \*\*SP-961\*\*: handle missing tags clearly$/m);
		assert.match(result.stdout, /^### Docs$/m);
		assert.match(result.stdout, /^- publish grouped release notes$/m);
		assert.doesNotMatch(result.stdout, /remove stray test\.txt/);
		assert.equal(result.stdout.endsWith("\n"), true);
	} finally {
		await destroyGitRepo(dir);
	}
});
