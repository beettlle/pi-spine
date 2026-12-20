import fs from "node:fs";
import path from "node:path";
import { parseEvidenceCommandChain } from "../batch/evidence-command.mjs";

/**
 * Greenfield init testing-command detection (#445).
 *
 * Reads project marker files only — no command execution — and maps the
 * detected ecosystem to `testing.*` commands. Every emitted command is
 * validated through {@link parseEvidenceCommandChain}: a command the gate
 * evidence layer would reject (executable not in its allowlist) is dropped
 * to empty and surfaced as a `spine settings set testing.* "<cmd>"` hint
 * instead of writing a config that fails every integrate gate.
 *
 * @typedef {"npm"|"flutter"|"python"|"go"|"rust"|"swift"|"unknown"} ProjectKind
 */

/**
 * @typedef {Object} DetectedTestingCommands
 * @property {string} build
 * @property {string} test
 * @property {string} testWithCoverage
 */

/**
 * @typedef {Object} DetectProjectResult
 * @property {ProjectKind} kind
 * @property {DetectedTestingCommands} testing
 * @property {string[]} hints
 */

/** Ordered ecosystem probes: first marker file that exists wins. */
const MARKER_PROBES = [
	{ kind: /** @type {ProjectKind} */ ("flutter"), marker: "pubspec.yaml" },
	{ kind: /** @type {ProjectKind} */ ("swift"), marker: "Package.swift" },
	{ kind: /** @type {ProjectKind} */ ("rust"), marker: "Cargo.toml" },
	{ kind: /** @type {ProjectKind} */ ("go"), marker: "go.mod" },
	{ kind: /** @type {ProjectKind} */ ("python"), marker: "pyproject.toml" },
];

/**
 * Per-ecosystem candidate commands (init defaults for that ecosystem).
 * Candidates are validated through parseEvidenceCommandChain before being
 * emitted, so entries whose executable is outside the gate evidence
 * allowlist degrade to empty + hint (see module doc).
 * @param {ProjectKind} kind
 * @param {{ scripts: Record<string, any> }} [npm]
 * @returns {DetectedTestingCommands}
 */
function candidateCommands(kind, npm) {
	switch (kind) {
		case "flutter":
			return { build: "flutter analyze", test: "flutter test", testWithCoverage: "" };
		case "swift":
			return { build: "swift build", test: "swift test", testWithCoverage: "" };
		case "rust":
			return { build: "cargo check", test: "cargo test", testWithCoverage: "" };
		case "go":
			return { build: "go vet ./...", test: "go test ./...", testWithCoverage: "" };
		case "python":
			return { build: "", test: "pytest", testWithCoverage: "" };
		case "npm": {
			const scripts = /** @type {Record<string, any>} */ (npm?.scripts ?? {});
			const has = /** @param {string} name */ (name) =>
				typeof scripts[name] === "string" && scripts[name].trim() !== "";
			return {
				build: has("typecheck") ? "npm run typecheck" : has("build") ? "npm run build" : "",
				test: has("test") ? "npm test" : "",
				testWithCoverage: has("coverage:check")
					? "npm run coverage:check"
					: has("test:coverage")
						? "npm run test:coverage"
						: "",
			};
		}
		default:
			return { build: "", test: "", testWithCoverage: "" };
	}
}

/** @param {string} command @returns {boolean} */
function passesEvidenceCommandChain(command) {
	if (typeof command !== "string" || command.trim() === "") return false;
	try {
		parseEvidenceCommandChain(command);
		return true;
	} catch {
		return false;
	}
}

/**
 * @param {string} field
 * @param {string} command
 * @returns {string}
 */
function settingsHint(field, command) {
	return `Testing command not auto-configured — run: spine settings set testing.${field} "${command}"`;
}

/**
 * Detect the project ecosystem at `projectRoot` from marker files and map it
 * to gate-safe `testing.*` commands plus configuration hints.
 *
 * @param {string} projectRoot
 * @returns {DetectProjectResult}
 */
export function detectProject(projectRoot) {
	/** @type {string[]} */
	const hints = [];
	/** @type {ProjectKind} */
	let kind = "unknown";
	/** @type {DetectedTestingCommands} */
	let candidates = { build: "", test: "", testWithCoverage: "" };

	const marker = MARKER_PROBES.find(({ marker: file }) => fs.existsSync(path.join(projectRoot, file)));
	const packageJsonPath = path.join(projectRoot, "package.json");

	if (marker) {
		kind = marker.kind;
		candidates = candidateCommands(marker.kind);
	} else if (fs.existsSync(packageJsonPath)) {
		kind = "npm";
		/** @type {Record<string, any>} */
		let scripts = {};
		try {
			const parsed = JSON.parse(fs.readFileSync(packageJsonPath, "utf-8"));
			if (parsed && typeof parsed === "object" && parsed.scripts && typeof parsed.scripts === "object") {
				scripts = parsed.scripts;
			}
		} catch {
			// Malformed package.json: fall back to unknown with a hint (#445).
			kind = "unknown";
		}
		if (kind === "npm") {
			candidates = candidateCommands("npm", { scripts });
		}
	}

	/** @type {DetectedTestingCommands} */
	const testing = { build: "", test: "", testWithCoverage: "" };
	for (const field of /** @type {const} */ (["build", "test", "testWithCoverage"])) {
		const command = candidates[field];
		if (passesEvidenceCommandChain(command)) {
			testing[field] = command;
		} else if (command) {
			hints.push(settingsHint(field, command));
		}
	}

	if (kind === "unknown") {
		hints.push(
			`No testing commands detected for this project — run: spine settings set testing.test "<command>"`,
		);
	} else if (kind === "npm" && (!testing.build || !testing.test || !testing.testWithCoverage)) {
		hints.push(
			`Not all testing commands matched package.json scripts — run: spine settings set testing.test "<command>"`,
		);
	}

	return { kind, testing, hints };
}
