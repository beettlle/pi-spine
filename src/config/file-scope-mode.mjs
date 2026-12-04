/**
 * Shared File Scope mode resolver (SP-906 / partial #399).
 *
 * `lanes.fileScopeMode` selects how File Scope violations are treated:
 * - `"strict"` (default) — current behavior; out-of-scope edits fail closed.
 * - `"advisory"` — later packets (SP-907/908/909) surface violations without
 *   blocking. This module only centralizes the valid values, the default, and
 *   the fail-closed resolution; it changes no engine/parser/prompt behavior.
 *
 * Consumers: SP-907 (analyzer), SP-908 (engine enforcement), SP-909 (prompts/docs).
 */

/**
 * A valid `lanes.fileScopeMode` value.
 *
 * @typedef {"strict" | "advisory"} FileScopeMode
 */

/**
 * The accepted `lanes.fileScopeMode` values. Exact, case-sensitive match —
 * anything else (including differently-cased variants) fails closed.
 *
 * @type {ReadonlyArray<FileScopeMode>}
 */
export const FILE_SCOPE_MODES = Object.freeze(["strict", "advisory"]);

/**
 * Runtime type guard for {@link FileScopeMode}. Must stay in sync with
 * {@link FILE_SCOPE_MODES}; `tests/config/file-scope-mode.test.mjs` locks both.
 *
 * @param {unknown} value
 * @returns {value is FileScopeMode}
 */
function isFileScopeMode(value) {
	return value === "strict" || value === "advisory";
}

/**
 * Resolve `lanes.fileScopeMode` from a loaded spine config.
 *
 * - Absent (undefined or null) resolves to `"strict"` — the historical default,
 *   so existing configs are behavior-identical.
 * - `"strict"` / `"advisory"` resolve to themselves.
 * - Any other value throws: File Scope enforcement must never silently fall
 *   back on a typo or mistyped value (#399 fail-closed acceptance criteria).
 *
 * @param {Record<string, any> | null | undefined} config A loaded spine-config object.
 * @returns {FileScopeMode}
 * @throws {Error} When `lanes.fileScopeMode` is set to anything other than a listed mode.
 */
export function resolveFileScopeMode(config) {
	const raw = config?.lanes?.fileScopeMode;
	if (raw == null) {
		return "strict";
	}
	if (isFileScopeMode(raw)) {
		return raw;
	}
	throw new Error(
		`lanes.fileScopeMode must be one of ${FILE_SCOPE_MODES.map((m) => JSON.stringify(m)).join(" | ")} (got ${JSON.stringify(raw)})`,
	);
}
