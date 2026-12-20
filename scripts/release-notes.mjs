/**
 * Generate grouped GitHub release notes from conventional commits between v* tags.
 *
 * Closes #444: pi-spine lands work on `main` through spine integrate (no PRs), so
 * `gh release create --generate-notes` — which lists merged PRs — produced releases
 * containing only a "Full Changelog" link. This script groups conventional commits
 * in the `<previous v* tag>..<tag>` range into Features (`feat`), Fixes (`fix`), and
 * Docs (`docs`) sections, collapses entries per task ID (`SP-###`), skips bookkeeping
 * commits (merge, `.DONE`, STATUS, remediation cycles), and lists `Closes #N` issue
 * links found in commit bodies. `release.yml` writes the output to a file and passes
 * it to `gh release create --notes-file` alongside `--generate-notes`.
 *
 * Usage: node scripts/release-notes.mjs <tag>
 *
 * All git invocations use `execFileSync` with an argv array (no shell), so tag names
 * with shell metacharacters cannot be injected.
 */

import { execFileSync } from "node:child_process";
import process from "node:process";
import { pathToFileURL } from "node:url";

const FIELD_SEP = "\u001f";
const RECORD_SEP = "\u001e";
const LOG_FORMAT_ARG = `--format=%H${FIELD_SEP}%s${FIELD_SEP}%b${RECORD_SEP}`;
const MAX_GIT_BUFFER = 64 * 1024 * 1024;

/** Conventional-commit types that get a section; every other type is skipped. */
const SECTION_TITLES = { feat: "Features", fix: "Fixes", docs: "Docs" };
const SECTION_ORDER = /** @type {Array<keyof typeof SECTION_TITLES>} */ ([
	"feat",
	"fix",
	"docs",
]);

const CONVENTIONAL_RE = /^([a-zA-Z]+)(?:\([^)]*\))?!?:\s*/;
const TASK_ID_RE = /\bSP-\d+\b/;
const CLOSES_RE = /\b[Cc]loses\s+#(\d+)\b/g;

/**
 * Classify a commit for inclusion, or return null when it must be skipped.
 * Skips: merge commits, `.DONE` / STATUS bookkeeping, remediation cycles, and
 * subjects that are not conventional commits with a feat/fix/docs type.
 * @param {{ subject: string }} commit
 * @returns {{ type: keyof typeof SECTION_TITLES, description: string } | null}
 */
function classifyCommit(commit) {
	const subject = commit.subject;
	if (/^merge\b/i.test(subject)) return null;
	if (/\.DONE\b/.test(subject)) return null;
	if (/\bSTATUS\b/.test(subject)) return null;
	if (/remediation/i.test(subject)) return null;

	const match = subject.match(CONVENTIONAL_RE);
	if (!match) return null;
	const type = /** @type {keyof typeof SECTION_TITLES} */ (match[1].toLowerCase());
	if (!(type in SECTION_TITLES)) return null;
	return { type, description: subject.slice(match[0].length).trim() };
}

/**
 * Group included commits per section, collapsing entries that share a task ID.
 * The first subject for a task ID (in the order given — `git log` order, newest
 * first) wins; commits without a task ID are listed individually.
 * @param {Array<{subject: string, body?: string}>} commits
 * @returns {{ closesIssues: number[], sections: Record<string, Array<{taskId: string | null, description: string}>> }}
 */
function groupCommits(commits) {
	const sections = {};
	const firstByTask = {};
	for (const type of SECTION_ORDER) {
		sections[type] = [];
		firstByTask[type] = new Map();
	}

	const closesIssues = new Set();
	for (const commit of commits) {
		const classified = classifyCommit(commit);
		if (!classified) continue;

		const body = commit.body ?? "";
		for (const match of body.matchAll(CLOSES_RE)) {
			closesIssues.add(Number.parseInt(match[1], 10));
		}

		const taskIdMatch = commit.subject.match(TASK_ID_RE);
		const taskId = taskIdMatch ? taskIdMatch[0] : null;
		const entry = { taskId, description: classified.description };
		if (taskId !== null) {
			const seen = firstByTask[classified.type];
			if (seen.has(taskId)) continue;
			seen.set(taskId, entry);
		}
		sections[classified.type].push(entry);
	}

	return { closesIssues: [...closesIssues].sort((a, b) => a - b), sections };
}

/**
 * Render one section's entries as markdown bullets.
 * @param {Array<{taskId: string | null, description: string}>} entries
 * @returns {string[]}
 */
function renderSectionBullets(entries) {
	return entries.map((entry) =>
		entry.taskId !== null
			? `- **${entry.taskId}**: ${entry.description}`
			: `- ${entry.description}`,
	);
}

/**
 * Build grouped markdown release notes from parsed commits.
 * Pure function: no git, no filesystem. Empty sections are omitted.
 * @param {Array<{hash?: string, subject: string, body?: string}>} commits
 *   Commits in `git log` order (newest first).
 * @param {{ tag: string, previousTag?: string | null }} options
 * @returns {string} Markdown notes ending in a single trailing newline.
 */
export function buildReleaseNotes(commits, { tag, previousTag = null } = {}) {
	if (typeof tag !== "string" || tag.length === 0) {
		throw new Error("buildReleaseNotes requires a non-empty tag");
	}

	const lines = [`## pi-spine ${tag}`, ""];
	if (previousTag) {
		lines.push(`**Changes since ${previousTag}.**`, "");
	}

	const { closesIssues, sections } = groupCommits(commits);
	for (const type of SECTION_ORDER) {
		const bullets = renderSectionBullets(sections[type]);
		if (bullets.length === 0) continue;
		lines.push(`### ${SECTION_TITLES[type]}`, "", ...bullets, "");
	}
	if (closesIssues.length > 0) {
		lines.push("### Closes", "", ...closesIssues.map((n) => `- #${n}`), "");
	}

	while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
	return `${lines.join("\n")}\n`;
}

/**
 * Parse `git log --format=%H%x1f%s%x1f%b%x1e` output into commit objects.
 * @param {string} raw Raw git log output.
 * @returns {Array<{hash: string, subject: string, body: string}>}
 */
export function parseCommits(raw) {
	return raw
		.split(RECORD_SEP)
		.map((record) => record.replace(/^\n/, "").split(FIELD_SEP))
		.filter((fields) => fields.length >= 2 && fields[1].trim().length > 0)
		.map(([hash, subject, ...rest]) => ({
			hash: (hash ?? "").trim(),
			subject: (subject ?? "").trim(),
			body: rest.join(FIELD_SEP),
		}));
}

/**
 * Run git with an argv array (never a shell) and return stdout.
 * @param {string[]} args
 * @returns {string | null} stdout, or null when git fails (callers decide).
 */
function git(args) {
	try {
		return execFileSync("git", args, {
			encoding: "utf8",
			maxBuffer: MAX_GIT_BUFFER,
		});
	} catch {
		return null;
	}
}

/**
 * Check whether a tag ref exists. git's non-zero exit is the signal, so the
 * catch here is existence control flow, not a swallowed failure.
 * @param {string} tag
 * @returns {boolean}
 */
function tagExists(tag) {
	try {
		execFileSync("git", ["rev-parse", "--verify", "--quiet", `refs/tags/${tag}`], {
			stdio: "ignore",
		});
		return true;
	} catch {
		return false;
	}
}

/**
 * Parse a `v<major>.<minor>.<patch>` tag into comparable numbers.
 * @param {string} name
 * @returns {number[] | null}
 */
function parseVersion(name) {
	const match = name.match(/^v(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);
	if (!match) return null;
	return match.slice(1).map((part) => Number.parseInt(part, 10));
}

/**
 * Find the greatest `v*` tag strictly older than `tag`, or null when none exists.
 * @param {string} tag
 * @returns {string | null}
 */
function findPreviousTag(tag) {
	const current = parseVersion(tag);
	if (!current) return null;
	const output = git(["tag", "--list", "v*", "--sort=-v:refname"]);
	if (output === null) return null;
	for (const name of output.split("\n").map((line) => line.trim())) {
		if (!name || name === tag) continue;
		const candidate = parseVersion(name);
		if (!candidate) continue;
		const byMajor = candidate[0] - current[0];
		const byMinor = candidate[1] - current[1];
		const byPatch = candidate[2] - current[2];
		if (byMajor < 0 || (byMajor === 0 && byMinor < 0) || (byMajor === 0 && byMinor === 0 && byPatch < 0)) {
			return name;
		}
	}
	return null;
}

/**
 * CLI entry point. Returns a process exit code.
 * @param {string[]} argv process.argv
 * @returns {number}
 */
export function runCli(argv) {
	const tag = argv[2];
	if (!tag) {
		process.stderr.write("usage: node scripts/release-notes.mjs <tag>\n");
		return 1;
	}
	if (!tagExists(tag)) {
		process.stderr.write(
			`release-notes: tag "${tag}" does not exist in this repository (fetch tags with fetch-depth: 0)\n`,
		);
		return 1;
	}

	const previousTag = findPreviousTag(tag);
	const range = previousTag ? `${previousTag}..${tag}` : tag;
	const raw = git(["log", LOG_FORMAT_ARG, range]);
	if (raw === null) {
		process.stderr.write(`release-notes: git log ${range} failed\n`);
		return 1;
	}

	process.stdout.write(buildReleaseNotes(parseCommits(raw), { tag, previousTag }));
	return 0;
}

const isMain =
	process.argv[1] !== undefined &&
	import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
	process.exitCode = runCli(process.argv);
}
