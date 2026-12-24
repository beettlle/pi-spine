import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildPlan } from '../../src/planner/index.mjs';
import { buildHeavyVerifyMatcher, resolveTaskWeight } from '../../src/planner/waves.mjs';
import { validateWavesConfig } from '../../src/config/spine-config-schema.mjs';
import { minimalValidPromptMarkdown } from '../helpers/smoke-task-prompt.mjs';

/**
 * @param {string} tasksRoot
 * @param {string} taskId
 * @param {string} testCommand
 */
function writeContractTask(tasksRoot, taskId, testCommand) {
	const folder = path.join(tasksRoot, `${taskId}-heavy-verify-patterns`);
	fs.mkdirSync(folder, { recursive: true });
	const prompt = minimalValidPromptMarkdown(taskId, { title: `Heavy verify ${taskId}` }).replace(
		'## Steps',
		`## Contract\n| Field | Value |\n|-------|-------|\n| testCommand | \`${testCommand}\` |\n\n## Steps`,
	);
	fs.writeFileSync(path.join(folder, 'PROMPT.md'), prompt);
	fs.writeFileSync(path.join(folder, 'STATUS.md'), `# Status: ${taskId}\n`);
}

/**
 * @param {Record<string, string>} testCommandByTaskId
 * @param {{ heavyVerifyPatterns?: string[] }} [waves]
 */
async function planHeavyVerifyTasks(testCommandByTaskId, waves = {}) {
	const tasksRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spine-heavy-verify-'));
	try {
		const taskIds = Object.keys(testCommandByTaskId);
		for (const taskId of taskIds) {
			writeContractTask(tasksRoot, taskId, testCommandByTaskId[taskId]);
		}
		return await buildPlan({
			scope: taskIds,
			tasksRoot,
			projectRoot: process.cwd(),
			config: { waves: { maxTasks: 4, maxWeight: 8, mode: 'split', ...waves } },
		});
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
}

test('default pattern matches one full-suite command per ecosystem', () => {
	const matcher = buildHeavyVerifyMatcher();
	/** @type {Record<string, string[]>} */
	const byEcosystem = {
		ios: ['xcodebuild test -scheme App', 'xcodebuild test-without-building'],
		swift: ['swift test', 'swift test --parallel'],
		android: [
			'gradle test',
			'./gradlew test',
			'gradlew connectedCheck',
			'gradle connectedCheck',
		],
		go: ['go test ./...', 'go test -race ./...'],
		rust: ['cargo test', 'cargo test --all-features'],
		python: ['pytest', 'python -m pytest'],
		flutter: ['flutter test'],
		dotnet: ['dotnet test'],
		java: ['mvn test'],
	};
	for (const [ecosystem, commands] of Object.entries(byEcosystem)) {
		for (const command of commands) {
			assert.ok(matcher.test(command), `${ecosystem}: ${command}`);
			assert.equal(resolveTaskWeight({ size: 'S', testCommand: command }), 2, command);
		}
	}
});

test('targeted runs stay light: -only-testing: and single-package go test do not match', () => {
	const matcher = buildHeavyVerifyMatcher();
	for (const command of [
		'xcodebuild test -only-testing:AppTests/SlowTests',
		'xcodebuild test -scheme App -only-testing:AppTests',
		'xcodebuild -only-testing:AppTests test',
		'go test ./pkg',
		'go test ./internal/pkg -run TestX',
		'go test ./pkg/...',
		'go vet ./...',
		'swift build',
		'gradle clean',
		'cargo build --release',
		'dotnet build',
		'mvn clean package',
		'node --test tests/unit.test.mjs',
		'vitest run',
		'true',
	]) {
		assert.ok(!matcher.test(command), command);
		assert.equal(resolveTaskWeight({ size: 'S', testCommand: command }), 1, command);
	}
});

test('every existing JavaScript heavy-verify match still matches', () => {
	const matcher = buildHeavyVerifyMatcher();
	for (const command of [
		'npm test',
		'npm run test',
		'pnpm test',
		'yarn test',
		'yarn run test',
		'npx playwright test',
		'npm run coverage:check',
		'npm run release:check',
		'make e2e',
	]) {
		assert.ok(matcher.test(command), command);
	}
});

test('resolveTaskWeight honors a precomputed heavyVerify boolean over the default regex', () => {
	assert.equal(resolveTaskWeight({ size: 'S', heavyVerify: true }), 2);
	assert.equal(resolveTaskWeight({ size: 'L', reviewLevel: 2, heavyVerify: true }), 5);
	// An explicit false wins even when the default regex would match.
	assert.equal(resolveTaskWeight({ size: 'S', heavyVerify: false, testCommand: 'npm test' }), 1);
	// Without the precomputed flag the default regex decides.
	assert.equal(resolveTaskWeight({ size: 'S', testCommand: 'npm test' }), 2);
	assert.equal(resolveTaskWeight({ size: 'S', testCommand: 'true' }), 1);
});

test('custom waves.heavyVerifyPatterns raise plan weight without replacing the defaults', async () => {
	const commands = {
		'HV-001': 'make integration-check',
		'HV-002': 'xcodebuild test -scheme App',
	};
	const base = await planHeavyVerifyTasks(commands);
	assert.equal(base.tasks['HV-001'].weight, 1);
	assert.equal(base.tasks['HV-002'].weight, 2);

	const withCustomPattern = await planHeavyVerifyTasks(commands, {
		heavyVerifyPatterns: ['\\bmake\\s+integration-check\\b'],
	});
	assert.equal(withCustomPattern.tasks['HV-001'].weight, 2);
	// Patterns are appended to the defaults, not swapped in.
	assert.equal(withCustomPattern.tasks['HV-002'].weight, 2);
});

test('schema accepts unset, null, and valid heavyVerifyPatterns arrays', () => {
	assert.equal(validateWavesConfig({ waves: {} }), null);
	assert.equal(validateWavesConfig({ waves: { heavyVerifyPatterns: null } }), null);
	assert.equal(
		validateWavesConfig({ waves: { heavyVerifyPatterns: ['\\bmake\\s+integration-check\\b'] } }),
		null,
	);
});

test('schema rejects a non-array heavyVerifyPatterns with a repair hint', () => {
	const error = validateWavesConfig({ waves: { heavyVerifyPatterns: '\\bfoo\\b' } });
	assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
	assert.match(error?.message, /must be an array/);
	assert.match(error?.suggestedCommand, /waves\.heavyVerifyPatterns/);
});

test('schema rejects an empty-string entry with a repair hint', () => {
	for (const entry of ['', '   ']) {
		const error = validateWavesConfig({ waves: { heavyVerifyPatterns: ['\\bfoo\\b', entry] } });
		assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
		assert.match(error?.message, /non-empty/);
		assert.match(error?.suggestedCommand, /waves\.heavyVerifyPatterns/);
	}
});

test('schema rejects an invalid regex source with a repair hint', () => {
	const error = validateWavesConfig({ waves: { heavyVerifyPatterns: ['\\b(foo\\b'] } });
	assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
	assert.match(error?.message, /invalid regex source/);
	assert.match(error?.message, /\\\\b\(foo\\\\b/);
	assert.match(error?.suggestedCommand, /waves\.heavyVerifyPatterns/);
});
