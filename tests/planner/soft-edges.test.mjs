import assert from 'node:assert/strict';
import test from 'node:test';

import {
	normalizeSoftEdges,
	softEdgeRank,
	reportSoftEdges,
} from '../../src/planner/soft-edges.mjs';

/**
 * A wave shaped like `buildPlan` output (`assignLanesToWaves`): `taskIds`
 * plus per-tick lanes. Extra buildPlan fields are irrelevant here.
 *
 * @param {number} index
 * @param {string[][]} lanes Lane groups for tick 0.
 * @returns {any}
 */
function makeWave(index, lanes) {
	return {
		index,
		taskIds: lanes.flat(),
		virtualLaneCount: lanes.length,
		ticks: [{ index: 0, lanes }],
	};
}

test('#470 case 1: SP-358 prefers to land after SP-341/348/350', () => {
	const selectedTaskIds = ['SP-341', 'SP-348', 'SP-350', 'SP-358'];
	const prefer = { 'SP-358': ['SP-341', 'SP-348', 'SP-350'] };

	const { edges, dropped } = normalizeSoftEdges({ prefer, selectedTaskIds, depsByTask: {} });

	assert.deepEqual(dropped, []);
	assert.deepEqual(edges, [
		{ after: 'SP-358', before: 'SP-341' },
		{ after: 'SP-358', before: 'SP-348' },
		{ after: 'SP-358', before: 'SP-350' },
	]);
});

test('#470 case 2: SP-345 prefers to land after SP-338', () => {
	const { edges, dropped } = normalizeSoftEdges({
		prefer: { 'SP-345': ['SP-338'] },
		selectedTaskIds: ['SP-338', 'SP-345'],
		depsByTask: {},
	});

	assert.deepEqual(dropped, []);
	assert.deepEqual(edges, [{ after: 'SP-345', before: 'SP-338' }]);
});

test('soft cycle is dropped deterministically without throwing', () => {
	const selectedTaskIds = ['SP-501', 'SP-502', 'SP-503'];
	// Cycle: 501 after 502, 502 after 503, 503 after 501.
	const prefer = { 'SP-501': ['SP-502'], 'SP-502': ['SP-503'], 'SP-503': ['SP-501'] };

	const first = normalizeSoftEdges({ prefer, selectedTaskIds, depsByTask: {} });
	// Reversed key order must produce the identical result.
	const reversed = normalizeSoftEdges({
		prefer: { 'SP-503': ['SP-501'], 'SP-502': ['SP-503'], 'SP-501': ['SP-502'] },
		selectedTaskIds: [...selectedTaskIds].reverse(),
		depsByTask: {},
	});

	assert.deepEqual(first, reversed);
	// The dropped edge is the (after, before) pair sorting last:
	// (501,502) < (502,503) < (503,501).
	assert.deepEqual(first.dropped, [{ after: 'SP-503', before: 'SP-501', reason: 'cycle' }]);
	assert.deepEqual(first.edges, [
		{ after: 'SP-501', before: 'SP-502' },
		{ after: 'SP-502', before: 'SP-503' },
	]);
});

test('direct hard dependency conflict is dropped', () => {
	// Hard deps already order SP-341 before SP-358; the soft edge is redundant.
	const { edges, dropped } = normalizeSoftEdges({
		prefer: { 'SP-358': ['SP-341'] },
		selectedTaskIds: ['SP-341', 'SP-358'],
		depsByTask: { 'SP-358': ['SP-341'] },
	});

	assert.deepEqual(edges, []);
	assert.deepEqual(dropped, [{ after: 'SP-358', before: 'SP-341', reason: 'hard_edge_conflict' }]);
});

test('transitive hard dependency duplicate is dropped', () => {
	const { edges, dropped } = normalizeSoftEdges({
		prefer: { 'SP-701': ['SP-703'] },
		selectedTaskIds: ['SP-701', 'SP-702', 'SP-703'],
		depsByTask: { 'SP-701': ['SP-702'], 'SP-702': ['SP-703'] },
	});

	assert.deepEqual(edges, []);
	assert.deepEqual(dropped, [{ after: 'SP-701', before: 'SP-703', reason: 'hard_edge_conflict' }]);
});

test('transitive hard dependency contradiction is dropped', () => {
	// Hard: SP-701 depends on SP-702 depends on SP-703, so SP-703 lands
	// before SP-701. Soft wants SP-703 after SP-701 — the opposite order.
	const { edges, dropped } = normalizeSoftEdges({
		prefer: { 'SP-703': ['SP-701'] },
		selectedTaskIds: ['SP-701', 'SP-702', 'SP-703'],
		depsByTask: { 'SP-701': ['SP-702'], 'SP-702': ['SP-703'] },
	});

	assert.deepEqual(edges, []);
	assert.deepEqual(dropped, [{ after: 'SP-703', before: 'SP-701', reason: 'hard_edge_conflict' }]);
});

test('edges with an unselected end are dropped as not_selected', () => {
	const selectedTaskIds = ['SP-601', 'SP-602'];
	const { edges, dropped } = normalizeSoftEdges({
		prefer: { 'SP-601': ['SP-999'], 'SP-998': ['SP-602'] },
		selectedTaskIds,
		depsByTask: {},
	});

	assert.deepEqual(edges, []);
	assert.deepEqual(dropped, [
		{ after: 'SP-601', before: 'SP-999', reason: 'not_selected' },
		{ after: 'SP-998', before: 'SP-602', reason: 'not_selected' },
	]);
});

test('reason precedence: an unselected self edge reports not_selected', () => {
	const { dropped } = normalizeSoftEdges({
		prefer: { 'SP-999': ['SP-999'] },
		selectedTaskIds: ['SP-601'],
		depsByTask: {},
	});

	assert.deepEqual(dropped, [{ after: 'SP-999', before: 'SP-999', reason: 'not_selected' }]);
});

test('self edge on a selected task is dropped as self', () => {
	const { edges, dropped } = normalizeSoftEdges({
		prefer: { 'SP-601': ['SP-601'] },
		selectedTaskIds: ['SP-601'],
		depsByTask: {},
	});

	assert.deepEqual(edges, []);
	assert.deepEqual(dropped, [{ after: 'SP-601', before: 'SP-601', reason: 'self' }]);
});

test('duplicate prefer entries and non-string entries are collapsed, not dropped', () => {
	const { edges, dropped } = normalizeSoftEdges({
		prefer: { 'SP-345': ['SP-338', 'SP-338', /** @type {any} */ (42)] },
		selectedTaskIds: ['SP-338', 'SP-345'],
		depsByTask: {},
	});

	assert.deepEqual(dropped, []);
	assert.deepEqual(edges, [{ after: 'SP-345', before: 'SP-338' }]);
});

test('empty prefer yields empty result', () => {
	assert.deepEqual(normalizeSoftEdges({ prefer: {}, selectedTaskIds: ['SP-1'], depsByTask: {} }), {
		edges: [],
		dropped: [],
	});
});

test('softEdgeRank: preferred predecessors rank lower than followers', () => {
	const { edges } = normalizeSoftEdges({
		prefer: { 'SP-602': ['SP-601'], 'SP-603': ['SP-602'] },
		selectedTaskIds: ['SP-601', 'SP-602', 'SP-603'],
		depsByTask: {},
	});

	const rank = softEdgeRank(edges);
	assert.deepEqual(rank, { 'SP-601': 0, 'SP-602': 1, 'SP-603': 2 });
	assert.ok(rank['SP-601'] < rank['SP-602']);
	assert.ok(rank['SP-602'] < rank['SP-603']);
});

test('softEdgeRank: tasks not in any edge read as 0', () => {
	const rank = softEdgeRank([{ after: 'SP-602', before: 'SP-601' }]);

	assert.equal(rank['SP-601'], 0);
	assert.equal(rank['SP-602'], 1);
	assert.equal(rank['SP-999'] ?? 0, 0);
});

test('softEdgeRank: diamond takes the longest chain', () => {
	const rank = softEdgeRank([
		{ after: 'SP-603', before: 'SP-601' },
		{ after: 'SP-603', before: 'SP-602' },
		{ after: 'SP-602', before: 'SP-601' },
	]);

	assert.deepEqual(rank, { 'SP-601': 0, 'SP-602': 1, 'SP-603': 2 });
});

test('softEdgeRank: cyclic input never throws and keeps rank 0 defaults', () => {
	const rank = softEdgeRank([
		{ after: 'SP-501', before: 'SP-502' },
		{ after: 'SP-502', before: 'SP-501' },
		{ after: 'SP-503', before: 'SP-504' },
	]);

	// SP-501 ↔ SP-502 cycle members stay at 0; SP-504 is SP-503's preferred
	// predecessor, so it ranks lower.
	assert.deepEqual(rank, { 'SP-501': 0, 'SP-502': 0, 'SP-503': 1, 'SP-504': 0 });
});

test('#470 case 1 report: predecessors in wave 0, SP-358 in wave 1 — all honored', () => {
	const { edges, dropped } = normalizeSoftEdges({
		prefer: { 'SP-358': ['SP-341', 'SP-348', 'SP-350'] },
		selectedTaskIds: ['SP-341', 'SP-348', 'SP-350', 'SP-358'],
		depsByTask: {},
	});

	const report = reportSoftEdges({
		edges,
		dropped,
		waves: [makeWave(0, [['SP-341', 'SP-348', 'SP-350']]), makeWave(1, [['SP-358']])],
	});

	assert.deepEqual(report.honored, edges);
	assert.deepEqual(report.unhonored, []);
});

test('#470 case 2 report: same wave, different lanes — honored', () => {
	const { edges, dropped } = normalizeSoftEdges({
		prefer: { 'SP-345': ['SP-338'] },
		selectedTaskIds: ['SP-338', 'SP-345'],
		depsByTask: {},
	});

	const report = reportSoftEdges({
		edges,
		dropped,
		waves: [makeWave(0, [['SP-338'], ['SP-345']])],
	});

	assert.deepEqual(report.honored, edges);
	assert.deepEqual(report.unhonored, []);
});

test('report: same lane, correct order — honored', () => {
	const report = reportSoftEdges({
		edges: [{ after: 'SP-345', before: 'SP-338' }],
		dropped: [],
		waves: [makeWave(0, [['SP-338', 'SP-345']])],
	});

	assert.deepEqual(report, { honored: [{ after: 'SP-345', before: 'SP-338' }], unhonored: [] });
});

test('report: after ahead of before in the same lane — lane_order', () => {
	const report = reportSoftEdges({
		edges: [{ after: 'SP-345', before: 'SP-338' }],
		dropped: [],
		waves: [makeWave(0, [['SP-345', 'SP-338']])],
	});

	assert.deepEqual(report.honored, []);
	assert.deepEqual(report.unhonored, [{ after: 'SP-345', before: 'SP-338', reason: 'lane_order' }]);
});

test('report: after lands in an earlier wave than before — earlier_wave', () => {
	const report = reportSoftEdges({
		edges: [{ after: 'SP-358', before: 'SP-341' }],
		dropped: [],
		waves: [makeWave(0, [['SP-358']]), makeWave(1, [['SP-341']])],
	});

	assert.deepEqual(report.honored, []);
	assert.deepEqual(report.unhonored, [
		{ after: 'SP-358', before: 'SP-341', reason: 'earlier_wave' },
	]);
});

test('report: dropped edges are unhonored and keep their reason', () => {
	const report = reportSoftEdges({
		edges: [{ after: 'SP-358', before: 'SP-348' }],
		dropped: [{ after: 'SP-358', before: 'SP-341', reason: 'hard_edge_conflict' }],
		waves: [makeWave(0, [['SP-341', 'SP-348', 'SP-358']])],
	});

	// SP-341 before SP-358 in the same lane would honor the preference,
	// but the edge was dropped, so it is unhonored with its drop reason.
	assert.deepEqual(report.honored, [{ after: 'SP-358', before: 'SP-348' }]);
	assert.deepEqual(report.unhonored, [
		{ after: 'SP-358', before: 'SP-341', reason: 'hard_edge_conflict' },
	]);
});

test('report: ends missing from waves count as honored', () => {
	const report = reportSoftEdges({
		edges: [{ after: 'SP-601', before: 'SP-999' }],
		dropped: [],
		waves: [makeWave(0, [['SP-601']])],
	});

	assert.deepEqual(report.honored, [{ after: 'SP-601', before: 'SP-999' }]);
	assert.deepEqual(report.unhonored, []);
});

test('report: falls back to taskIds order when a wave has no ticks', () => {
	const report = reportSoftEdges({
		edges: [
			{ after: 'SP-345', before: 'SP-338' },
			{ after: 'SP-338', before: 'SP-345' },
		],
		dropped: [],
		waves: [{ index: 0, taskIds: ['SP-338', 'SP-345'] }],
	});

	assert.deepEqual(report.honored, [{ after: 'SP-345', before: 'SP-338' }]);
	assert.deepEqual(report.unhonored, [{ after: 'SP-338', before: 'SP-345', reason: 'lane_order' }]);
});
