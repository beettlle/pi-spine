import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
	runSpineDepsInit,
	runSpineDepsRepair,
} from '../../bin/spine-deps.mjs';
import { checkDependenciesJson } from '../../src/config/preflight/discovery.mjs';
import { initGitRepo, destroyGitRepo } from '../helpers/git-fixture.mjs';

const SPINE_BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'bin', 'spine.mjs');

/**
 * Minimal discoverable task packet under `{tasksRoot}/{taskId}-test/`.
 *
 * @param {string} projectRoot
 * @param {string} taskId
 * @param {string[]} [deps] PROMPT dependency IDs
 */
function writeTask(projectRoot, taskId, deps = []) {
	const folder = path.join(projectRoot, 'spine-tasks', `${taskId}-test`);
	fs.mkdirSync(folder, { recursive: true });

	const depLines =
		deps.length === 0
			? '- **None**'
			: deps.map((dep) => `- **${dep}**`).join('\n');

	fs.writeFileSync(
		path.join(folder, 'PROMPT.md'),
		`# Task: ${taskId} — Deps CLI test

## Mission
Test deps CLI.

## Dependencies
${depLines}

## File Scope
- \`README.md\`

## Steps
### Step 0: Work
- [ ] a

## Completion Criteria
- [ ] done
`,
		'utf-8',
	);
}

function depsJsonPath(projectRoot) {
	return path.join(projectRoot, 'spine-tasks', 'dependencies.json');
}

function readDepsJson(projectRoot) {
	return fs.readFileSync(depsJsonPath(projectRoot), 'utf-8');
}

/**
 * Git fixture without `dependencies.json`. `spine init` scaffolds the file
 * (SP-958), so the missing-file cases must remove it first.
 *
 * @param {string} prefix
 */
async function initGitRepoWithoutDepsJson(prefix) {
	const projectRoot = await initGitRepo(prefix);
	fs.rmSync(depsJsonPath(projectRoot), { force: true });
	return projectRoot;
}

test('spine deps init creates an empty dependencies.json when absent', async () => {
	const projectRoot = await initGitRepoWithoutDepsJson('spine-deps-init-');
	try {
		writeTask(projectRoot, 'TP-801');
		assert.equal(fs.existsSync(depsJsonPath(projectRoot)), false);

		const result = await runSpineDepsInit({ projectRoot });

		assert.equal(result.exitCode, 0);
		assert.equal(result.result.created, true);
		assert.match(result.output, /Created spine-tasks\/dependencies\.json/);
		const raw = readDepsJson(projectRoot);
		assert.match(raw, /\n$/);
		assert.deepEqual(JSON.parse(raw), { version: 1, tasks: {} });
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('spine deps init refuses to overwrite an existing dependencies.json', async () => {
	const projectRoot = await initGitRepo('spine-deps-init-refuses-');
	try {
		writeTask(projectRoot, 'TP-801');
		const existing = '{\n  "version": 1,\n  "tasks": {}\n}\n';
		fs.writeFileSync(depsJsonPath(projectRoot), existing, 'utf-8');

		await assert.rejects(
			() => runSpineDepsInit({ projectRoot }),
			(err) => {
				assert.match(err.message, /already exists/);
				assert.match(err.message, /never overwrites/);
				assert.equal(err.suggestedCommand, 'spine deps repair --write');
				return true;
			},
		);
		// Byte-identical: init must not touch the existing file.
		assert.equal(readDepsJson(projectRoot), existing);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('spine deps repair without --write previews and leaves the file byte-identical', async () => {
	const projectRoot = await initGitRepo('spine-deps-repair-preview-');
	try {
		writeTask(projectRoot, 'TP-841');
		writeTask(projectRoot, 'TP-842', ['TP-841']);
		const edgesFile = '{ "edges": [ { "from": "TP-842", "to": "TP-841" } ] }';
		fs.writeFileSync(depsJsonPath(projectRoot), edgesFile, 'utf-8');

		const result = await runSpineDepsRepair({ projectRoot });

		assert.equal(result.exitCode, 0);
		assert.equal(result.result.applied, false);
		assert.equal(result.result.changed, true);
		assert.match(result.output, /Spine dependencies repair \(preview\)/);
		assert.match(result.output, /converted-edges/);
		assert.match(result.output, /Dry run/);
		// Byte-identical: preview must not write.
		assert.equal(readDepsJson(projectRoot), edgesFile);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('spine deps repair --write on an edges file produces a file that passes checkDependenciesJson', async () => {
	const projectRoot = await initGitRepo('spine-deps-repair-write-');
	try {
		writeTask(projectRoot, 'TP-851');
		writeTask(projectRoot, 'TP-852', ['TP-851']);
		fs.writeFileSync(
			depsJsonPath(projectRoot),
			'{ "edges": [ { "from": "TP-852", "to": "TP-851" } ] }',
			'utf-8',
		);

		const result = await runSpineDepsRepair({ projectRoot, write: true });

		assert.equal(result.exitCode, 0);
		assert.equal(result.result.applied, true);
		assert.match(result.output, /Spine dependencies repair \(applied\)/);

		const repaired = JSON.parse(readDepsJson(projectRoot));
		assert.equal(repaired.version, 1);
		assert.deepEqual(repaired.tasks, { 'TP-851': [], 'TP-852': ['TP-851'] });

		const check = checkDependenciesJson({ projectRoot });
		assert.equal(check.ok, true, check.message);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('spine deps repair on a valid file reports no changes and exits 0', async () => {
	const projectRoot = await initGitRepo('spine-deps-repair-noop-');
	try {
		writeTask(projectRoot, 'TP-861');
		writeTask(projectRoot, 'TP-862', ['TP-861']);
		const valid = JSON.stringify(
			{ version: 1, tasks: { 'TP-861': [], 'TP-862': ['TP-861'] } },
			null,
			2,
		) + '\n';
		fs.writeFileSync(depsJsonPath(projectRoot), valid, 'utf-8');

		const result = await runSpineDepsRepair({ projectRoot, write: true, json: true });

		assert.equal(result.exitCode, 0);
		const payload = JSON.parse(result.output);
		assert.equal(payload.changed, false);
		assert.deepEqual(payload.changes, []);
		assert.equal(payload.applied, false);
		// Nothing to do → --write must not rewrite the file either.
		assert.equal(readDepsJson(projectRoot), valid);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('spine deps repair on malformed JSON rebuilds into a valid v1 file', async () => {
	const projectRoot = await initGitRepo('spine-deps-repair-malformed-');
	try {
		writeTask(projectRoot, 'TP-871');
		writeTask(projectRoot, 'TP-872', ['TP-871']);
		fs.writeFileSync(depsJsonPath(projectRoot), '{ not json at all', 'utf-8');

		const result = await runSpineDepsRepair({ projectRoot, write: true });

		assert.equal(result.exitCode, 0);
		assert.equal(result.result.applied, true);
		assert.match(result.output, /could not be parsed/);
		assert.equal(result.result.parseProblem !== null, true);
		assert.deepEqual(result.result.next.tasks, { 'TP-871': [], 'TP-872': ['TP-871'] });

		const check = checkDependenciesJson({ projectRoot });
		assert.equal(check.ok, true, check.message);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('spine deps repair suggests init when dependencies.json is missing', async () => {
	const projectRoot = await initGitRepoWithoutDepsJson('spine-deps-repair-missing-');
	try {
		writeTask(projectRoot, 'TP-881');

		await assert.rejects(
			() => runSpineDepsRepair({ projectRoot }),
			(err) => {
				assert.match(err.message, /missing/);
				assert.equal(err.suggestedCommand, 'spine deps init');
				return true;
			},
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('spine deps CLI routes init through bin/spine.mjs', async () => {
	const projectRoot = await initGitRepoWithoutDepsJson('spine-deps-route-init-');
	try {
		writeTask(projectRoot, 'TP-891');
		const result = spawnSync(process.execPath, [SPINE_BIN, 'deps', 'init'], {
			cwd: projectRoot,
			encoding: 'utf-8',
		});

		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /Created spine-tasks\/dependencies\.json/);
		assert.deepEqual(JSON.parse(readDepsJson(projectRoot)), { version: 1, tasks: {} });

		// Second run refuses with exit 1.
		const again = spawnSync(process.execPath, [SPINE_BIN, 'deps', 'init'], {
			cwd: projectRoot,
			encoding: 'utf-8',
		});
		assert.equal(again.status, 1);
		assert.match(again.stderr, /already exists/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('spine deps CLI routes repair --write through bin/spine.mjs', async () => {
	const projectRoot = await initGitRepo('spine-deps-route-repair-');
	try {
		writeTask(projectRoot, 'TP-901');
		writeTask(projectRoot, 'TP-902', ['TP-901']);
		fs.writeFileSync(
			depsJsonPath(projectRoot),
			'{ "edges": [ { "from": "TP-902", "to": "TP-901" } ] }',
			'utf-8',
		);

		const result = spawnSync(process.execPath, [SPINE_BIN, 'deps', 'repair', '--write'], {
			cwd: projectRoot,
			encoding: 'utf-8',
		});

		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /Written\./);
		assert.equal(checkDependenciesJson({ projectRoot }).ok, true);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('spine help lists deps init and deps repair', () => {
	const result = spawnSync(process.execPath, [SPINE_BIN, 'help'], { encoding: 'utf-8' });
	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /deps init/);
	assert.match(result.stdout, /deps repair/);
	assert.match(result.stdout, /deps repair --write --json/);
});
