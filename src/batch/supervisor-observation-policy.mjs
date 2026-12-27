/**
 * SP-1006 (partial #312) — supervisor observation emission policy.
 * The monitor loop journals `supervisor.observation` only when the observed
 * picture changes (diagnosis, phase, running/pending task counts) plus a
 * periodic heartbeat, so idle batches stop appending an fsync-backed event
 * every poll tick while an idle-but-alive supervisor stays visible.
 * Kept dependency-free and pure so the loop and tests share one decision path.
 */

/** Default heartbeat interval in ticks (20 × 30s default poll ≈ one event per 10 min when idle). */
export const DEFAULT_SUPERVISOR_HEARTBEAT_TICKS = 20;

/**
 * @param {Record<string, any>} [config]
 * @returns {number}
 */
export function resolveSupervisorHeartbeatTicks(config = {}) {
	const raw = Number(config.agents?.supervisor?.heartbeatTicks);
	if (Number.isInteger(raw) && raw >= 1) {
		return raw;
	}
	return DEFAULT_SUPERVISOR_HEARTBEAT_TICKS;
}

/**
 * Signature of the observation fields that warrant a journal event when they
 * change: diagnosis, phase, and running/pending task counts. Fields omitted
 * from the signature (e.g. suggestedCommand, macroPhaseLabel) can drift
 * between ticks without generating a new event.
 *
 * @param {Record<string, any>} payload supervisor observation payload
 * @returns {string}
 */
export function buildSupervisorObservationSignature(payload) {
	return JSON.stringify([
		payload.diagnosis ?? null,
		payload.phase ?? null,
		payload.runningTaskCount ?? 0,
		payload.pendingTaskCount ?? 0,
	]);
}

/**
 * Decide whether this tick journals a `supervisor.observation` event.
 * Emits on the first tick, whenever the signature changes, and as a
 * heartbeat when `heartbeatTicks` ticks would otherwise pass in silence.
 *
 * @param {{ lastSignature: string|null, ticksSinceLast: number }} state
 *   Loop-carried state; `ticksSinceLast` counts unchanged ticks since the
 *   last emitted observation (0 right after an emit).
 * @param {string} signature current tick's observation signature
 * @param {number} heartbeatTicks heartbeat interval in ticks (≥ 1)
 * @returns {boolean}
 */
export function shouldEmitSupervisorObservation(state, signature, heartbeatTicks) {
	if (state.lastSignature === null) return true;
	if (signature !== state.lastSignature) return true;
	return state.ticksSinceLast + 1 >= heartbeatTicks;
}
