import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
	formatDashboardStartupMessage,
	listenDashboardWithFallback,
	resolveDashboardPortWithSource,
	runSpineDashboard,
} from "../../bin/spine-dashboard.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

test("formatDashboardStartupMessage includes URL, port, and operator hints", () => {
	const message = formatDashboardStartupMessage({
		url: "http://127.0.0.1:8109",
		host: "127.0.0.1",
		port: 8109,
		portSource: "default",
	});

	assert.match(message, /Open in browser: http:\/\/127\.0\.0\.1:8109\//);
	assert.match(message, /Listen:\s+127\.0\.0\.1:8109 \(default\)/);
	assert.match(message, /→ Open http:\/\/127\.0\.0\.1:8109\//);
	assert.match(message, /spine status/);
	assert.match(message, /spine batch start/);
	assert.match(message, /\/api\/snapshot/);
	assert.match(message, /\/api\/events/);
	assert.match(message, /SSE \(~2s\)/i);
	assert.match(message, /Ctrl\+C/);
	assert.doesNotMatch(message, /busy/, "first-choice bind needs no fallback note");
});

test("formatDashboardStartupMessage notes preferred-busy → ephemeral fallback", () => {
	const message = formatDashboardStartupMessage({
		url: "http://127.0.0.1:53412",
		host: "127.0.0.1",
		port: 53412,
		portSource: "default",
		fallbackFromPort: 8109,
	});

	assert.match(message, /preferred port 8109 busy — bound ephemeral port 53412/);
	assert.match(message, /Open in browser: http:\/\/127\.0\.0\.1:53412\//);
	assert.match(message, /Listen:\s+127\.0\.0\.1:53412 \(default\)/);
});

/**
 * Bind a blocker server to an OS-assigned loopback port for the duration of a
 * test, guaranteeing a deterministically busy port (#388 tests).
 *
 * @returns {Promise<{ port: number, close: () => Promise<void> }>}
 */
async function occupyLoopbackPort() {
	const blocker = http.createServer();
	await new Promise((resolve) => blocker.listen(0, "127.0.0.1", resolve));
	const address = /** @type {import("node:net").AddressInfo} */ (blocker.address());
	return {
		port: address.port,
		close: () =>
			new Promise((resolve) => {
				blocker.close(() => resolve());
			}),
	};
}

/**
 * Poll until `predicate()` is truthy or the timeout elapses.
 *
 * @param {() => boolean} predicate
 * @param {number} [timeoutMs]
 * @returns {Promise<void>}
 */
async function waitFor(predicate, timeoutMs = 3000) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (predicate()) return;
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
	throw new Error("waitFor timed out");
}

test("listenDashboardWithFallback retries on an ephemeral port and reports fallbackFromPort", async () => {
	const busy = await occupyLoopbackPort();
	const victim = http.createServer();

	try {
		const result = await listenDashboardWithFallback({
			server: victim,
			host: "127.0.0.1",
			preferredPort: busy.port,
		});

		assert.equal(result.fallbackFromPort, busy.port);
		assert.ok(result.port > 0 && result.port !== busy.port, "must bind an ephemeral port");
		assert.equal(result.url, `http://127.0.0.1:${result.port}`);
	} finally {
		await new Promise((resolve) => victim.close(() => resolve()));
		await busy.close();
	}
});

test("listenDashboardWithFallback strict rejects with an actionable message on a busy port", async () => {
	const busy = await occupyLoopbackPort();
	const victim = http.createServer();

	try {
		await assert.rejects(
			listenDashboardWithFallback({
				server: victim,
				host: "127.0.0.1",
				preferredPort: busy.port,
				strict: true,
			}),
			/** @returns {boolean} */
			(err) => {
				assert.equal(err.code, "EADDRINUSE");
				assert.match(err.message, /already in use/);
				assert.match(err.message, new RegExp(`--port ${busy.port}`));
				assert.match(err.message, /--port 0/);
				return true;
			},
		);
		assert.equal(victim.listening, false, "strict path must not leave the server bound");
	} finally {
		await busy.close();
	}
});

test("formatDashboardStartupMessage notes --port source", () => {
	const message = formatDashboardStartupMessage({
		url: "http://127.0.0.1:8110",
		host: "127.0.0.1",
		port: 8110,
		portSource: "cli",
	});

	assert.match(message, /--port\)/);
});

test("resolveDashboardPortWithSource prefers CLI over config", async () => {
	const projectRoot = await initGitRepo("spine-dash-port-");
	try {
		const configPath = path.join(projectRoot, ".spine", "spine-config.json");
		const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
		config.dashboard = { port: 8200 };
		fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf-8");

		const fromCli = resolveDashboardPortWithSource(projectRoot, 8110);
		assert.equal(fromCli.port, 8110);
		assert.equal(fromCli.portSource, "cli");

		const fromConfig = resolveDashboardPortWithSource(projectRoot, undefined);
		assert.equal(fromConfig.port, 8200);
		assert.equal(fromConfig.portSource, "config");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("runSpineDashboard writes startup to stdout before shutdown", async () => {
	const projectRoot = await initGitRepo("spine-dash-cli-startup-");
	const writes = [];
	const originalWrite = process.stdout.write.bind(process.stdout);

	process.stdout.write = (chunk, encoding, callback) => {
		writes.push(String(chunk));
		return originalWrite(chunk, encoding, callback);
	};

	try {
		const runPromise = runSpineDashboard({ projectRoot, args: ["--port", "0"] });
		await new Promise((resolve) => setTimeout(resolve, 200));

		const startupOutput = writes.join("");
		assert.match(startupOutput, /Open in browser:/);
		assert.match(startupOutput, /pi-spine dashboard/);

		// #388: `--port 0` must print the actually bound port, never `:0`, and
		// Listen must agree with Open-in-browser.
		const urlPort = startupOutput.match(/Open in browser: http:\/\/127\.0\.0\.1:(\d+)\//);
		const listenPort = startupOutput.match(/Listen:\s+127\.0\.0\.1:(\d+) \(--port\)/);
		assert.ok(urlPort && listenPort, "banner must include URL and Listen ports");
		const boundPort = Number(urlPort[1]);
		assert.ok(boundPort > 0, "ephemeral bind must resolve to a real port");
		assert.equal(Number(listenPort[1]), boundPort, "Listen must match Open-in-browser port");
		assert.doesNotMatch(startupOutput, /busy/, "port-0 first-choice bind needs no fallback note");

		process.emit("SIGINT");
		const result = await runPromise;

		assert.match(result.output ?? "", /Dashboard stopped/);
		assert.ok(writes.length >= 1, "startup banner should be written before return");
	} finally {
		process.stdout.write = originalWrite;
		await destroyGitRepo(projectRoot);
	}
});

test("spine dashboard CLI prints URL before process exits", async () => {
	const projectRoot = await initGitRepo("spine-dash-cli-spawn-");

	const child = spawn(
		process.execPath,
		[path.join(PACKAGE_ROOT, "bin/spine.mjs"), "dashboard", "--port", "0"],
		{ cwd: projectRoot, stdio: ["ignore", "pipe", "pipe"] },
	);

	let stdout = "";
	child.stdout.on("data", (chunk) => {
		stdout += chunk;
	});

	try {
		await new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				if (stdout.includes("Open in browser:")) {
					resolve();
					return;
				}
				reject(new Error("startup banner not emitted before timeout"));
			}, 3000);

			child.on("error", (err) => {
				clearTimeout(timer);
				reject(err);
			});
			child.on("exit", (code) => {
				clearTimeout(timer);
				if (stdout.includes("Open in browser:")) {
					resolve();
					return;
				}
				reject(new Error(`child exited ${code} without startup banner`));
			});
		});

		assert.match(stdout, /Open in browser:/);
	} finally {
		child.kill("SIGTERM");
		await new Promise((resolve) => {
			child.on("close", resolve);
			setTimeout(resolve, 1000);
		});
		await destroyGitRepo(projectRoot);
	}
});

test("runSpineDashboard falls back to an ephemeral port with a busy note when the config preferred port is taken", async () => {
	const projectRoot = await initGitRepo("spine-dash-port-fallback-");
	const busy = await occupyLoopbackPort();

	// Point the config preferred port at the occupied port (#388 preferred path).
	const configPath = path.join(projectRoot, ".spine", "spine-config.json");
	const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
	config.dashboard = { ...(config.dashboard ?? {}), port: busy.port };
	fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf-8");

	const writes = [];
	const originalWrite = process.stdout.write.bind(process.stdout);
	process.stdout.write = (chunk, encoding, callback) => {
		writes.push(String(chunk));
		return originalWrite(chunk, encoding, callback);
	};

	/** @type {Promise<{ exitCode: number, output?: string }> | undefined} */
	let runPromise;
	try {
		runPromise = runSpineDashboard({ projectRoot, args: [] });
		await waitFor(() => writes.join("").includes("Open in browser:"));

		const startup = writes.join("");
		const urlPort = startup.match(/Open in browser: http:\/\/127\.0\.0\.1:(\d+)\//);
		const listenPort = startup.match(
			/Listen:\s+127\.0\.0\.1:(\d+) \(dashboard\.port in \.spine\/spine-config\.json\)/,
		);
		assert.ok(urlPort, "banner should include the bound URL");
		assert.ok(listenPort, "banner Listen line should include the bound port");

		const boundPort = Number(urlPort[1]);
		assert.ok(boundPort > 0 && boundPort !== busy.port, "must bind an ephemeral port");
		assert.equal(Number(listenPort[1]), boundPort, "Listen and Open-in-browser must agree");
		assert.match(startup, new RegExp(`preferred port ${busy.port} busy`));
		assert.match(startup, new RegExp(`bound ephemeral port ${boundPort}`));

		process.emit("SIGINT");
		const result = await runPromise;
		assert.equal(result.exitCode, 0);
	} finally {
		process.stdout.write = originalWrite;
		// Guarantee shutdown even if an assertion failed before SIGINT above.
		process.emit("SIGINT");
		if (runPromise) {
			await Promise.race([
				runPromise,
				new Promise((resolve) => setTimeout(resolve, 1000)),
			]);
		}
		await busy.close();
		await destroyGitRepo(projectRoot);
	}
});

test("runSpineDashboard fails clearly when --port N>0 is busy (no silent move)", async () => {
	const projectRoot = await initGitRepo("spine-dash-port-strict-");
	const busy = await occupyLoopbackPort();

	try {
		const result = await runSpineDashboard({
			projectRoot,
			args: ["--port", String(busy.port)],
		});

		assert.equal(result.exitCode, 1);
		assert.match(result.output ?? "", new RegExp(`port ${busy.port} is already in use`));
		assert.match(result.output ?? "", /--port 0/, "must suggest the ephemeral remediation");
		assert.doesNotMatch(result.output ?? "", /Open in browser/, "no banner on strict failure");
	} finally {
		await busy.close();
		await destroyGitRepo(projectRoot);
	}
});
