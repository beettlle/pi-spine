import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { collectReadySetCapacityFindings } from '../../src/tasks/analyze/index.mjs';
import { destroyGitRepo, initGitRepo } from '../helpers/git-fixture.mjs';

const SPINE_BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'bin', 'spine.mjs');

/** @param {string} taskId */
function validPromptMarkdown(taskId) {
	const fileScope = `src/ready-set/${taskId}.mjs`;
	return `# Task: ${taskId} — Ready-set analyze fixture

**Created:** 2026-12-09
**Size:** S

## Mission
Exercise ready-set capacity findings.

## Dependencies
- **None**

## File Scope
- \`${fileScope}\`

## Contract

| Field | Value |
|-------|-------|
| testCommand | \`true\` |
| fileScopeMustChange | \`${fileScope}\` |

## Steps
### Step 0: Work
- [ ] one

### Step 1: Testing & Verification
- [ ] run tests

## Completion Criteria
- [ ] done
`;
}

/**
 * @param {string} projectRoot
 * @param {number} count
 */
function writeIndependentTasks(projectRoot, count) {
	const tasks = {};
	for (let index = 1; index <= count; index++) {
		const taskId = `RS-${String(index).padStart(3, '0')}`;
		const folder = path.join(projectRoot, 'spine-tasks', `${taskId}-ready-set`);
		fs.mkdirSync(folder, { recursive: true });
		fs.writeFileSync(path.join(folder, 'PROMPT.md'), validPromptMarkdown(taskId), 'utf8');
		tasks[taskId] = [];
	}
	fs.writeFileSync(
		path.join(projectRoot, 'spine-tasks', 'dependencies.json'),
		JSON.stringify({ version: 1, tasks }, null, 2),
		'utf8',
	);
}

/**
 * @param {string} projectRoot
 * @param {{ maxTasks: number, mode: 'warn' | 'split' | 'fail' }} waves
 */
function configureWaves(projectRoot, waves) {
	const configPath = path.join(projectRoot, '.spine', 'spine-config.json');
	const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
	config.waves = { ...config.waves, ...waves };
	fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
}

test('collectReadySetCapacityFindings ignores ready-sets at or below the cap', () => {
	const findings = collectReadySetCapacityFindings(
		[['RS-001', 'RS-002'], ['RS-003']],
		{ maxTasks: 2, mode: 'split' },
	);
	assert.deepEqual(findings, []);
});

test('collectReadySetCapacityFindings reports split as an automatic planner rewrite', () => {
	const findings = collectReadySetCapacityFindings(
		[['RS-001', 'RS-002', 'RS-003']],
		{ maxTasks: 2, mode: 'split' },
	);

	assert.equal(findings.length, 1);
	assert.equal(findings[0].code, 'ready_set_capacity');
	assert.equal(findings[0].severity, 'warning');
	assert.deepEqual(findings[0].taskIds, ['RS-001', 'RS-002', 'RS-003']);
	assert.match(findings[0].message, /3 tasks \(> waves\.maxTasks=2\)/);
	assert.match(findings[0].message, /"split" would rewrite this ready-set into smaller ordered waves/);
	assert.doesNotMatch(findings[0].message, /operator action required/);
});

test('collectReadySetCapacityFindings leaves operator action explicit for warn and fail', () => {
	const waves = [['RS-001', 'RS-002', 'RS-003']];
	const warn = collectReadySetCapacityFindings(waves, { maxTasks: 2, mode: 'warn' });
	const fail = collectReadySetCapacityFindings(waves, { maxTasks: 2, mode: 'fail' });

	assert.match(warn[0].message, /"warn" preserves this oversized ready-set/);
	assert.match(warn[0].message, /operator action required/);
	assert.match(fail[0].message, /"fail" rejects this oversized ready-set/);
	assert.match(fail[0].message, /operator action required/);
});

test('spine tasks analyze CLI reports configured ready-set capacity and exits 0 for the warning', async () => {
	const projectRoot = await initGitRepo('spine-analyze-ready-set-');
	try {
		writeIndependentTasks(projectRoot, 3);
		configureWaves(projectRoot, { maxTasks: 2, mode: 'split' });

		const result = spawnSync(
			process.execPath,
			[SPINE_BIN, 'tasks', 'analyze', 'RS-001 RS-002 RS-003'],
			{ cwd: projectRoot, encoding: 'utf8' },
		);

		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /warning: Ready-set wave 0 has 3 tasks \(> waves\.maxTasks=2\)/);
		assert.match(result.stdout, /"split" would rewrite this ready-set/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
