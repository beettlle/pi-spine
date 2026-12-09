import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
	approveIntegrateGate,
	evidenceCompletePath,
	loadGateRecord,
	maybeAutoApproveIntegrateGate,
	saveGateRecord,
} from "../../src/batch/gate.mjs";
import { readJournalEvents } from "../../src/batch/journal.mjs";

const BATCH_ID = "20261209T120000";
const AUTO_CONFIG = {
	gates: {
		integrateCategory: "read",
		postures: {
			read: { posture: "permissive", autoApproveAfterN: 0 },
		},
	},
};

function pendingGateFixture(t) {
	const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spine-check-result-gate-"));
	t.after(() => fs.rmSync(projectRoot, { recursive: true, force: true }));
	saveGateRecord(projectRoot, {
		gateId: "gate-check-result",
		batchId: BATCH_ID,
		kind: "integrate",
		category: "read",
		status: "pending",
		evidenceRefs: ["evidence/summary.md"],
	});
	return projectRoot;
}

function throwingEvidenceIo() {
	return {
		isComplete() {
			throw new Error("EACCES: evidence completion marker is unreadable");
		},
	};
}

test("unknown required evidence blocks posture auto-approve, journals the cause, and allows manual approval", (t) => {
	const projectRoot = pendingGateFixture(t);
	const result = maybeAutoApproveIntegrateGate({
		projectRoot,
		batchId: BATCH_ID,
		config: AUTO_CONFIG,
		evidenceIo: throwingEvidenceIo(),
	});

	assert.equal(result.approved, false);
	assert.equal(result.reason, "required_check_unknown");
	assert.equal(result.evidenceCheck.status, "unknown");
	assert.equal(result.evaluation.decision, "require-manual");
	assert.equal(result.suggestedCommand, "spine gate approve");
	assert.match(result.error, /EACCES: evidence completion marker is unreadable/);
	assert.equal(loadGateRecord(projectRoot, BATCH_ID).status, "pending");

	const unknownEvent = readJournalEvents(projectRoot, BATCH_ID).find(
		(event) => event.type === "gate.check_unknown",
	);
	assert.ok(unknownEvent);
	assert.equal(unknownEvent.payload.check, "evidence_complete");
	assert.match(unknownEvent.payload.error, /EACCES: evidence completion marker is unreadable/);

	const manual = approveIntegrateGate({
		projectRoot,
		batchId: BATCH_ID,
		evidenceIo: throwingEvidenceIo(),
	});
	assert.equal(manual.ok, true);
	assert.equal(manual.decidedBy, "human");
	assert.equal(loadGateRecord(projectRoot, BATCH_ID).status, "approved");
});

test("direct auto approval also fails closed on unknown required evidence", (t) => {
	const projectRoot = pendingGateFixture(t);
	const result = approveIntegrateGate({
		projectRoot,
		batchId: BATCH_ID,
		decidedBy: "auto",
		evidenceIo: throwingEvidenceIo(),
	});

	assert.equal(result.ok, false);
	assert.equal(result.approved, false);
	assert.equal(result.reason, "required_check_unknown");
	assert.equal(result.suggestedCommand, "spine gate approve");
	assert.equal(loadGateRecord(projectRoot, BATCH_ID).status, "pending");
	assert.ok(
		readJournalEvents(projectRoot, BATCH_ID).some(
			(event) =>
				event.type === "gate.check_unknown" &&
				event.payload.error.includes("evidence completion marker is unreadable"),
		),
	);
});

test("missing evidence fails closed and a complete evidence marker permits posture auto-approve", (t) => {
	const projectRoot = pendingGateFixture(t);
	const incomplete = maybeAutoApproveIntegrateGate({
		projectRoot,
		batchId: BATCH_ID,
		config: AUTO_CONFIG,
	});

	assert.equal(incomplete.approved, false);
	assert.equal(incomplete.reason, "required_check_failed");
	assert.equal(incomplete.evidenceCheck.status, "fail");
	assert.equal(incomplete.evaluation.decision, "require-manual");
	assert.equal(loadGateRecord(projectRoot, BATCH_ID).status, "pending");

	const completePath = evidenceCompletePath(projectRoot, BATCH_ID);
	fs.mkdirSync(path.dirname(completePath), { recursive: true });
	fs.writeFileSync(completePath, "{}\n", "utf-8");
	const complete = maybeAutoApproveIntegrateGate({
		projectRoot,
		batchId: BATCH_ID,
		config: AUTO_CONFIG,
	});

	assert.equal(complete.ok, true);
	assert.equal(complete.approved, true);
	assert.equal(complete.decidedBy, "auto");
	assert.equal(loadGateRecord(projectRoot, BATCH_ID).status, "approved");
});

test("non-boolean evidence outcomes are unknown rather than passing", (t) => {
	const projectRoot = pendingGateFixture(t);
	const result = maybeAutoApproveIntegrateGate({
		projectRoot,
		batchId: BATCH_ID,
		config: AUTO_CONFIG,
		evidenceIo: { isComplete: () => undefined },
	});

	assert.equal(result.approved, false);
	assert.equal(result.reason, "required_check_unknown");
	assert.equal(result.evidenceCheck.status, "unknown");
	assert.match(result.error, /expected boolean/);
	assert.equal(loadGateRecord(projectRoot, BATCH_ID).status, "pending");
});
