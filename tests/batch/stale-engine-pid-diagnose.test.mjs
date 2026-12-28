import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";
import {
	appendStateWriteRefusalBackground,
	applyStaleEnginePidDiagnoseSignals,
	latestStaleEnginePidRefusal,
} from "../../src/batch/reconcile-stale-engine-pid.mjs";

const REFUSAL_TIMESTAMP = "2026-12-27T00:00:00.000Z";
const BEFORE_REFUSAL = Date.parse(REFUSAL_TIMESTAMP) - 1_000;
const AFTER_REFUSAL = Date.parse(REFUSAL_TIMESTAMP) + 1_000;

function staleRefusal(ownerPid, timestamp = REFUSAL_TIMESTAMP) {
	return {
		type: "batch.state_write_rejected",
		timestamp,
		payload: {
			reason: "stale_engine_pid",
			incomingPhase: "running",
			ownerPid,
			rejectedCount: 1,
		},
	};
}

test("historical refusal followed by a successful state write has no diagnose summary", () => {
	const events = [staleRefusal(4242)];
	const raw = {
		phase: "completed",
		updatedAt: AFTER_REFUSAL,
	};
	const signals = {};
	const { stateWriteRefusal } = applyStaleEnginePidDiagnoseSignals({
		projectRoot: "/unused",
		batchId: "20261227T000000",
		journalFile: "/unused/events.jsonl",
		journalEvents: events,
		raw,
		signals,
		readJournalEvents: () => events,
		extractJournalDiagnosisHints: () => null,
	});

	assert.equal(stateWriteRefusal, null);
	assert.equal(signals.stateWriteRefusal, undefined);
	const output = appendStateWriteRefusalBackground({ background: [] }, stateWriteRefusal);
	assert.doesNotMatch(JSON.stringify(output), /stale_engine_pid/);
});

test("healthy running or completed batch diagnosed by its authoritative engine stays quiet", async (t) => {
	for (const phase of ["running", "completed"]) {
		await t.test(phase, () => {
			const raw = {
				phase,
				updatedAt: BEFORE_REFUSAL,
				resilience: { enginePid: process.pid },
			};
			assert.equal(latestStaleEnginePidRefusal([staleRefusal(process.pid)], raw), null);
		});
	}
});

test("live stale writer still reports the refusal", () => {
	const owner = spawn(process.execPath, ["-e", "setInterval(() => {}, 60_000)"], {
		stdio: "ignore",
	});
	try {
		assert.ok(owner.pid);
		const raw = {
			phase: "running",
			updatedAt: BEFORE_REFUSAL,
			resilience: { enginePid: owner.pid },
		};
		const refusal = latestStaleEnginePidRefusal([staleRefusal(owner.pid)], raw);
		assert.ok(refusal);
		assert.equal(refusal.reason, "stale_engine_pid");
		assert.equal(refusal.authoritativePid, owner.pid);
		assert.match(refusal.summary, /State write refused \(stale_engine_pid\)/);
	} finally {
		owner.kill("SIGKILL");
	}
});
