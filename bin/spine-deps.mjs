#!/usr/bin/env node
/**
 * spine deps
 *
 * Inspect task dependency graph without running a full batch plan.
 * Subcommands (#450 / SP-967):
 * - `spine deps init`              create dependencies.json when missing (never overwrites)
 * - `spine deps repair [--write]`  preview dependency repairs; --write applies
 * - `spine deps repair --json`     machine-readable repair output
 * Default (no subcommand): dependency graph report (unchanged).
 */

import { isCliEntrypoint } from './spine-cli/shared.mjs';
import { loadSpineConfig } from './spine-config.mjs';
import {
	buildDepsReport,
	formatDepsHuman,
	formatDepsInitHuman,
	formatDepsRepairHuman,
	initDependenciesFile,
	repairDependenciesFile,
} from '../src/cli/deps.mjs';

const DEPS_SUBCOMMANDS = new Set(['init', 'repair']);

/**
 * Parse `deps` argv: first positional selects a subcommand (init/repair) when
 * recognized; otherwise the positionals are the report scope.
 *
 * @param {string[]} argv
 * @returns {{ subcommand: 'init' | 'repair' | null, json: boolean, write: boolean, scope: string }}
 */
export function parseDepsArgv(argv) {
	const positionals = argv.filter((a) => !a.startsWith('--'));
	const first = positionals[0];
	const subcommand = first && DEPS_SUBCOMMANDS.has(first) ? /** @type {'init' | 'repair'} */ (first) : null;
	return {
		subcommand,
		json: argv.includes('--json'),
		write: argv.includes('--write'),
		scope: positionals.join(' ') || 'all',
	};
}

/**
 * @param {string} projectRoot
 * @returns {{ paths: { tasksRoot: string } }}
 */
function requireSpineConfig(projectRoot) {
	const configResult = loadSpineConfig(projectRoot);
	if (configResult.error) {
		const err = new Error(configResult.error.message);
		err.suggestedCommand = configResult.error.suggestedCommand;
		throw err;
	}
	return configResult.config;
}

export async function runSpineDeps({
	projectRoot = process.cwd(),
	scope = 'all',
	json = false,
} = {}) {
	const config = requireSpineConfig(projectRoot);

	const report = buildDepsReport({
		projectRoot,
		scope,
		config,
	});

	if (json) {
		return {
			report,
			exitCode: report.cycles.length > 0 ? 1 : 0,
			output: JSON.stringify(report, null, 2) + '\n',
		};
	}

	return {
		report,
		exitCode: report.cycles.length > 0 ? 1 : 0,
		output: formatDepsHuman(report),
	};
}

/**
 * `spine deps init` — create an empty dependencies.json; exit 1 when present.
 *
 * @param {{ projectRoot?: string, json?: boolean }} [options]
 * @returns {Promise<{ result: object, exitCode: number, output: string }>}
 */
export async function runSpineDepsInit({ projectRoot = process.cwd(), json = false } = {}) {
	const config = requireSpineConfig(projectRoot);
	const result = initDependenciesFile({ projectRoot, config });
	return {
		result,
		exitCode: 0,
		output: json ? JSON.stringify(result, null, 2) + '\n' : formatDepsInitHuman(result),
	};
}

/**
 * `spine deps repair` — preview repairs; writes only with `write`. Exit 0 in
 * both the changed and the nothing-to-do case.
 *
 * @param {{ projectRoot?: string, write?: boolean, json?: boolean }} [options]
 * @returns {Promise<{ result: object, exitCode: number, output: string }>}
 */
export async function runSpineDepsRepair({ projectRoot = process.cwd(), write = false, json = false } = {}) {
	const config = requireSpineConfig(projectRoot);
	const result = repairDependenciesFile({ projectRoot, config, write });
	return {
		result,
		exitCode: 0,
		output: json ? JSON.stringify(result, null, 2) + '\n' : formatDepsRepairHuman(result),
	};
}

/**
 * @param {{ output: string, exitCode: number }} result
 */
function emitDepsResult(result) {
	process.stdout.write(result.output);
	if (result.exitCode !== 0) process.exit(result.exitCode);
}

async function main() {
	const { subcommand, json, write, scope } = parseDepsArgv(process.argv.slice(2));

	try {
		if (subcommand === 'init') {
			emitDepsResult(await runSpineDepsInit({ projectRoot: process.cwd(), json }));
		} else if (subcommand === 'repair') {
			emitDepsResult(await runSpineDepsRepair({ projectRoot: process.cwd(), write, json }));
		} else {
			emitDepsResult(await runSpineDeps({ projectRoot: process.cwd(), scope, json }));
		}
	} catch (err) {
		const msg = err?.message ?? String(err);
		if (err?.suggestedCommand) {
			console.error(`Error: ${msg}\nSuggested: ${err.suggestedCommand}`);
		} else {
			console.error(`Error: ${msg}`);
		}
		process.exit(1);
	}
}

if (isCliEntrypoint(import.meta.url)) {
	main();
}
