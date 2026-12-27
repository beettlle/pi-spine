/**
 * External-gates loader for plan-time consumers (SP-987 / partial #469).
 *
 * Reads operator holds (SP-985, `.spine/task-holds.json`) and builds the
 * tracker issue-state resolver (SP-995, memoized `gh` lookups) so plan and
 * dispatch entry points can hand a ready-made `externalGates` object to
 * `buildPlan`. This module owns the only I/O in the gates path; `buildPlan`
 * itself stays pure over its inputs.
 *
 * Fail closed: an unreadable or malformed holds file becomes `holdsError`,
 * which `resolveHeldTasks` (SP-986) turns into a hold on every task — local
 * state being unreadable never releases a task. An empty holds file is the
 * normal `{ ok: true, holds: [] }` case and holds nothing.
 */

import { readTaskHolds } from '../tasks/holds.mjs';
import { createIssueStateResolver } from '../integrations/issues/issue-state.mjs';

/**
 * @typedef {Object} ExternalGates
 * @property {Array<{ taskId: string, reason: string, heldAt?: string }>} holds Operator holds (`readTaskHolds` shape); `[]` when the store is absent.
 * @property {string} [holdsError] Set only when the holds file was unreadable/malformed (fail closed).
 * @property {(ref: { provider: string | null, number: number }) => { state: 'open' | 'closed' | 'unknown', error?: string }} resolveIssueState Memoized tracker issue-state resolver (SP-995).
 */

/**
 * Load the `externalGates` input for `buildPlan`: holds read from
 * `.spine/task-holds.json` plus an issue-state resolver bound to
 * `projectRoot`/`config`.
 *
 * @param {object} params
 * @param {string} params.projectRoot Repo root; holds file location and `gh` cwd.
 * @param {Record<string, any> | null | undefined} params.config Effective spine config (`integrations.issues.provider` selects the default tracker).
 * @returns {ExternalGates}
 */
export function loadExternalGates({ projectRoot, config }) {
	const holdsResult = readTaskHolds(projectRoot);

	/** @type {string | undefined} */
	let holdsError;
	/** @type {Array<{ taskId: string, reason: string, heldAt?: string }>} */
	let holds = [];
	if (holdsResult.ok) {
		holds = Array.isArray(holdsResult.holds) ? holdsResult.holds : [];
	} else {
		holdsError = holdsResult.error ?? 'Cannot read task holds';
	}

	const resolveIssueState = createIssueStateResolver({ projectRoot, config });

	return { holds, holdsError, resolveIssueState };
}
