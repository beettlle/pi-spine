import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";
import {
	collectFileScopePathWarnings,
	describeUnmatchedFileScopePath,
	unmatchedFileScopeMessage,
} from "../../src/tasks/packet/file-scope-path-hints.mjs";

const TRACKED = [
	"Shared/AccessibilityID.swift",
	"HarmoniAudio/Core/Search/SearchService.swift",
	"README.md",
];

test("describeUnmatchedFileScopePath returns null for a tracked path (#398)", () => {
	assert.equal(describeUnmatchedFileScopePath("Shared/AccessibilityID.swift", TRACKED), null);
});

test("describeUnmatchedFileScopePath suggests the tracked file for a wrong prefix (#398)", () => {
	const hint = describeUnmatchedFileScopePath("HarmoniAudio/Shared/AccessibilityID.swift", TRACKED, "main");
	assert.match(hint, /did you mean "Shared\/AccessibilityID\.swift"/);
	assert.match(hint, /on main/);
});

test("describeUnmatchedFileScopePath reports a missing parent directory when no basename matches", () => {
	const hint = describeUnmatchedFileScopePath("docs/new/guide.md", TRACKED, "main");
	assert.match(hint, /Parent directory "docs\/new\/" does not exist on main/);
});

test("describeUnmatchedFileScopePath returns null for a new file in an existing directory", () => {
	assert.equal(
		describeUnmatchedFileScopePath("HarmoniAudio/Core/Search/NewThing.swift", TRACKED, "main"),
		null,
	);
});

test("describeUnmatchedFileScopePath skips globs, directory patterns, and empty input", () => {
	assert.equal(describeUnmatchedFileScopePath("Shared/*.swift", TRACKED), null);
	assert.equal(describeUnmatchedFileScopePath("Shared/", TRACKED), null);
	assert.equal(describeUnmatchedFileScopePath("", TRACKED), null);
});

test("describeUnmatchedFileScopePath returns null when no tracked list is available", () => {
	assert.equal(describeUnmatchedFileScopePath("HarmoniAudio/Shared/AccessibilityID.swift", []), null);
});

test("unmatchedFileScopeMessage keeps the base failure text and appends the hint (#398)", async () => {
	const projectRoot = await initGitRepo("spine-file-scope-hint-msg-");
	try {
		fs.mkdirSync(path.join(projectRoot, "Shared"), { recursive: true });
		fs.writeFileSync(path.join(projectRoot, "Shared", "AccessibilityID.swift"), "x\n");
		execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "add shared"], { cwd: projectRoot, stdio: "ignore" });

		const message = unmatchedFileScopeMessage(projectRoot, "HarmoniAudio/Shared/AccessibilityID.swift", "main");
		assert.ok(
			message.startsWith(
				"Contract fileScopeMustChange: no matching changes for HarmoniAudio/Shared/AccessibilityID.swift",
			),
		);
		assert.match(message, /did you mean "Shared\/AccessibilityID\.swift"/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("collectFileScopePathWarnings flags only paths that name no tracked file (#398)", async () => {
	const projectRoot = await initGitRepo("spine-file-scope-hint-warn-");
	try {
		fs.mkdirSync(path.join(projectRoot, "Shared"), { recursive: true });
		fs.writeFileSync(path.join(projectRoot, "Shared", "AccessibilityID.swift"), "x\n");
		execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "add shared"], { cwd: projectRoot, stdio: "ignore" });

		const warnings = collectFileScopePathWarnings(
			projectRoot,
			["HarmoniAudio/Shared/AccessibilityID.swift", "Shared/AccessibilityID.swift"],
			"main",
		);
		assert.equal(warnings.length, 1);
		assert.match(warnings[0], /"HarmoniAudio\/Shared\/AccessibilityID\.swift" matches no tracked file/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
