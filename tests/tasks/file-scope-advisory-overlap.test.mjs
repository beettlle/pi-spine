import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { runSpineTasksAnalyze } from '../../bin/spine-tasks.mjs';
import { collectParallelFileScopeOverlapFindings } from '../../src/tasks/analyze/index.mjs';
import { destroyGitRepo, initGitRepo } from '../helpers/git-fixture.mjs';

const VALID_CONTRACT_SECTION = `## Contract

| Field | Value |
|-------|-------|
| testCommand | \`npm test\` |
| fileScopeMustChange | \`src/example.mjs\` |
`;

/**
 * @param {string} taskId
 * @param {{ title?: string, fileScope?: string }} [options]
 */
function validPromptMarkdown(
	taskId,
	{ title = 'Advisory overlap fixture', fileScope = 'src/shared.mjs' } = {},
) {
	return `# Task: ${taskId} — ${title}

**Created:** 2026-12-04
**Size:** S

## Mission
Advisory overlap analyze task.

## Dependencies
- **None**

## File Scope
- \`${fileScope}\`

${VALID_CONTRACT_SECTION}
## Steps
### Step 0: Work
- [ ] one

### Step 1: Testing & Verification
- [ ] run tests

## Completion Criteria
- [ ] done

## Do NOT
- touch unrelated files
`;
}

/**
 * @param {string} projectRoot
 * @param {string} folderName
 * @param {string} taskId
 * @param {string} promptMarkdown
 */
function writeTask(projectRoot, folderName, taskId, promptMarkdown) {
	const folder = path.join(projectRoot, 'spine-tasks', folderName);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(path.join(folder, 'PROMPT.md'), promptMarkdown, 'utf-8');
}

/**
 * @param {string} projectRoot
 * @param {Record<string, string[]>} tasks
 */
function writeDependenciesJson(projectRoot, tasks) {
	fs.writeFileSync(
		path.join(projectRoot, 'spine-tasks', 'dependencies.json'),
		JSON.stringify({ version: 1, tasks }, null, 2),
		'utf-8',
	);
}

/**
 * Flip `lanes.fileScopeMode` in the fixture's spine config (SP-908).
 *
 * @param {string} projectRoot
 * @param {'strict' | 'advisory'} mode
 */
function writeFileScopeMode(projectRoot, mode) {
	const configPath = path.join(projectRoot, '.spine', 'spine-config.json');
	const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
	config.lanes = { ...config.lanes, fileScopeMode: mode };
	fs.writeFileSync(configPath, JSON.stringify(config, null, '\t'), 'utf-8');
}

/**
 * Two parallel-eligible tasks sharing one File Scope path.
 *
 * @param {string[][]} waves
 * @param {Record<string, { fileScope?: string[] }>} tasksById
 */
function overlapWavesAndTasksById() {
	return {
		waves: [['AD-001', 'AD-002']],
		tasksById: {
			'AD-001': { fileScope: ['src/shared.mjs'] },
			'AD-002': { fileScope: ['src/shared.mjs'] },
		},
	};
}

test('collectParallelFileScopeOverlapFindings defaults to strict blocking', () => {
	const { waves, tasksById } = overlapWavesAndTasksById();

	const findings = collectParallelFileScopeOverlapFindings(waves, tasksById);
	assert.equal(findings.length, 1);
	assert.equal(findings[0].severity, 'blocking');
	assert.equal(findings[0].code, 'parallel_file_scope_overlap');
});

test('strict mode output is identical to the historical blocking finding', () => {
	const { waves, tasksById } = overlapWavesAndTasksById();

	const findings = collectParallelFileScopeOverlapFindings(waves, tasksById, {
		fileScopeMode: 'strict',
	});
	assert.equal(findings.length, 1);
	assert.equal(findings[0].severity, 'blocking');
	assert.equal(findings[0].code, 'parallel_file_scope_overlap');
	assert.equal(
		findings[0].message,
		'Parallel-eligible tasks AD-001 and AD-002 overlap in ## File Scope (wave 0)',
	);
	assert.deepEqual(findings[0].taskIds, ['AD-001', 'AD-002']);
	assert.deepEqual(findings[0].paths, ['src/shared.mjs']);
});

test('advisory mode downgrades severity to warning, keeping code and paths', () => {
	const { waves, tasksById } = overlapWavesAndTasksById();

	const strict = collectParallelFileScopeOverlapFindings(waves, tasksById, {
		fileScopeMode: 'strict',
	});
	const advisory = collectParallelFileScopeOverlapFindings(waves, tasksById, {
		fileScopeMode: 'advisory',
	});

	assert.equal(advisory.length, 1);
	assert.equal(advisory[0].severity, 'warning');
	assert.equal(advisory[0].code, strict[0].code);
	assert.equal(advisory[0].message, strict[0].message);
	assert.deepEqual(advisory[0].taskIds, strict[0].taskIds);
	assert.deepEqual(advisory[0].paths, strict[0].paths);
});

test('advisory mode emits no overlap finding when scopes are disjoint', () => {
	const waves = [['AD-011', 'AD-012']];
	const tasksById = {
		'AD-011': { fileScope: ['src/a.mjs'] },
		'AD-012': { fileScope: ['src/b.mjs'] },
	};

	const findings = collectParallelFileScopeOverlapFindings(waves, tasksById, {
		fileScopeMode: 'advisory',
	});
	assert.deepEqual(findings, []);
});

test('runSpineTasksAnalyze reports advisory overlap as a non-blocking warning', async () => {
	const projectRoot = await initGitRepo('spine-analyze-advisory-');
	try {
		writeTask(
			projectRoot,
			'AD-101-a',
			'AD-101',
			validPromptMarkdown('AD-101', { fileScope: 'src/shared.mjs' }),
		);
		writeTask(
			projectRoot,
			'AD-102-b',
			'AD-102',
			validPromptMarkdown('AD-102', { fileScope: 'src/shared.mjs' }),
		);
		writeDependenciesJson(projectRoot, { 'AD-101': [], 'AD-102': [] });
		writeFileScopeMode(projectRoot, 'advisory');

		const result = await runSpineTasksAnalyze({ projectRoot, scope: 'AD-101 AD-102' });
		const overlap = result.result.findings.find(
			(finding) => finding.code === 'parallel_file_scope_overlap',
		);

		assert.ok(overlap, 'expected a parallel_file_scope_overlap finding');
		assert.equal(overlap.severity, 'warning');
		assert.equal(result.exitCode, 0);
		assert.equal(result.result.ok, true);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('runSpineTasksAnalyze keeps strict overlap blocking after SP-908', async () => {
	const projectRoot = await initGitRepo('spine-analyze-strict-regress-');
	try {
		writeTask(
			projectRoot,
			'AD-201-a',
			'AD-201',
			validPromptMarkdown('AD-201', { fileScope: 'src/shared.mjs' }),
		);
		writeTask(
			projectRoot,
			'AD-202-b',
			'AD-202',
			validPromptMarkdown('AD-202', { fileScope: 'src/shared.mjs' }),
		);
		writeDependenciesJson(projectRoot, { 'AD-201': [], 'AD-202': [] });
		writeFileScopeMode(projectRoot, 'strict');

		const result = await runSpineTasksAnalyze({ projectRoot, scope: 'AD-201 AD-202' });
		const overlap = result.result.findings.find(
			(finding) => finding.code === 'parallel_file_scope_overlap',
		);

		assert.ok(overlap, 'expected a parallel_file_scope_overlap finding');
		assert.equal(overlap.severity, 'blocking');
		assert.equal(result.exitCode, 1);
		assert.equal(result.result.ok, false);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('runSpineTasksAnalyze exits 0 for advisory scope without overlap', async () => {
	const projectRoot = await initGitRepo('spine-analyze-advisory-clean-');
	try {
		writeTask(
			projectRoot,
			'AD-301-a',
			'AD-301',
			validPromptMarkdown('AD-301', { fileScope: 'src/a.mjs' }),
		);
		writeTask(
			projectRoot,
			'AD-302-b',
			'AD-302',
			validPromptMarkdown('AD-302', { fileScope: 'src/b.mjs' }),
		);
		writeDependenciesJson(projectRoot, { 'AD-301': [], 'AD-302': [] });
		writeFileScopeMode(projectRoot, 'advisory');

		const result = await runSpineTasksAnalyze({ projectRoot, scope: 'AD-301 AD-302' });
		assert.equal(result.exitCode, 0);
		assert.equal(result.result.ok, true);
		assert.ok(
			!result.result.findings.some(
				(finding) => finding.code === 'parallel_file_scope_overlap',
			),
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
