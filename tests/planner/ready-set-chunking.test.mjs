import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { WAVE_DEFAULTS } from '../../src/config/defaults.mjs';
import { applyConfigDefaults } from '../../src/config/merge-defaults.mjs';
import { validateSpineConfig } from '../../src/config/spine-config-load.mjs';
import { validateWavesConfig } from '../../src/config/spine-config-schema.mjs';

const TEMPLATE_PATH = path.join(process.cwd(), 'templates', 'spine-config.json');

function readTemplate() {
	return JSON.parse(fs.readFileSync(TEMPLATE_PATH, 'utf8'));
}

test('wave defaults preserve legacy warn behavior and merge without overwriting explicit values', () => {
	assert.deepEqual(WAVE_DEFAULTS, { maxTasks: 4, mode: 'warn' });

	const config = { waves: { mode: 'split' } };
	applyConfigDefaults(config);
	assert.deepEqual(config.waves, { maxTasks: 4, mode: 'split' });

	const defaulted = applyConfigDefaults({});
	assert.deepEqual(defaulted.waves, { maxTasks: 4, mode: 'warn' });
});

test('default template opts into split with four tasks per ready-set chunk', () => {
	const template = readTemplate();
	assert.deepEqual(template.waves, { maxTasks: 4, mode: 'split' });
	assert.equal(validateSpineConfig(template), null);
});

test('validateWavesConfig accepts omitted config and all supported modes', () => {
	assert.equal(validateWavesConfig({}), null);
	assert.equal(validateWavesConfig({ waves: null }), null);
	assert.equal(validateWavesConfig({ waves: {} }), null);
	for (const mode of ['warn', 'split', 'fail']) {
		assert.equal(validateWavesConfig({ waves: { maxTasks: 1, mode } }), null);
	}
});

test('validateWavesConfig rejects malformed sections and maxTasks with path-specific errors', () => {
	for (const waves of [[], 'split', 4, true]) {
		const error = validateWavesConfig({ waves });
		assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
		assert.match(error?.message, /^waves must be an object/);
	}

	for (const maxTasks of [0, -1, 1.5, '4', true, Number.NaN, Number.POSITIVE_INFINITY]) {
		const error = validateWavesConfig({ waves: { maxTasks } });
		assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
		assert.match(error?.message, /^waves\.maxTasks must be a positive integer/);
		assert.match(error?.suggestedCommand, /waves\.maxTasks 4/);
	}
});

test('validateWavesConfig rejects invalid modes and load validation fails closed', () => {
	for (const mode of ['', 'Split', 'continue', 4, true]) {
		const error = validateWavesConfig({ waves: { mode } });
		assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
		assert.match(error?.message, /^waves\.mode must be one of/);
		assert.match(error?.suggestedCommand, /waves\.mode/);
	}

	const template = readTemplate();
	template.waves.maxTasks = 0;
	const error = validateSpineConfig(template);
	assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
	assert.match(error?.message, /^waves\.maxTasks/);
});
