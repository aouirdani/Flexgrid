import { execFile, spawn } from "node:child_process";
import { readFile, mkdir, cp, mkdtemp, copyFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const app = fileURLToPath(new URL("..", import.meta.url));
const root = resolve(app, "../..");
const standalone = join(app, ".next/standalone");
const readme = join(root, "README.md");
const gallery = "docs/screenshots/release-v0.1.0";
const begin = "<!-- release-gallery:start -->";
const end = "<!-- release-gallery:end -->";

const captures = [
  ["overview.png", "/overview", "Overview", "Net portfolio power by elapsed hour"],
  ["ai-forecasting.png", "/forecasting", "AI Forecasting", "Nodal demand forecast envelope"],
  ["flexibility-optimization.png", "/optimization", "Flexibility Optimization", "Net portfolio power by elapsed hour"],
  ["grid-digital-twin.png", "/network", "Grid Digital Twin", "Baseline and dispatch voltage"],
  ["experiments-validation.png", "/experiments?experiment=4b2", "Experiments & Validation", null],
  ["overview-mobile.png", "/overview", "Overview", "Net portfolio power by elapsed hour"],
];

function port(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1024 || value > 65535) {
    throw new Error(`${name} must be a local port between 1024 and 65535.`);
  }
  return value;
}

const apiPort = port("FLEXIGRID_RELEASE_API_PORT", 8100);
const dashboardPort = port("FLEXIGRID_RELEASE_UI_PORT", 3100);
const api = `http://127.0.0.1:${apiPort}`;
const dashboard = `http://127.0.0.1:${dashboardPort}`;
const children = [];
const run = promisify(execFile);

async function json(url) {
  const result = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!result.ok) throw new Error(`${url} returned HTTP ${result.status}.`);
  return result.json();
}

function start(bin, args, cwd, env) {
  const child = spawn(bin, args, { cwd, env: { ...process.env, ...env }, stdio: "inherit" });
  children.push(child);
  return child;
}

async function ready(service, url) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline && service.exitCode === null && service.signalCode === null) {
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(1500) })).ok) return;
    } catch {
      // The service may still be starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`The local service did not become ready at ${url}.`);
}

async function prepareAssets() {
  const server = join(standalone, "server.js");
  if (!existsSync(server)) throw new Error("Run npm run build before browser QA.");
  await cp(join(app, ".next/static"), join(standalone, ".next/static"), { recursive: true });
  if (existsSync(join(app, "public"))) {
    await cp(join(app, "public"), join(standalone, "public"), { recursive: true });
  }
  return server;
}

async function assertPainted(page, title) {
  await page.waitForFunction(({ label, requirePlotly }) => {
    const chart = [...document.querySelectorAll(".scientific-chart")]
      .find((element) => element.getAttribute("aria-label") === label);
    if (!chart) return false;
    if (chart.dataset.renderer === "plotly") {
      return !!chart.querySelector(".chart-interactive.visible .js-plotly-plot .scatterlayer .js-line[d]");
    }
    if (requirePlotly) return false;
    const canvas = chart.querySelector(".chart-frame > canvas");
    if (!canvas || getComputedStyle(canvas).visibility !== "visible" || !canvas.width || !canvas.height) return false;
    const pixels = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
    if (!pixels) return false;
    return pixels.some((channel, index) => index % 4 === 3 && channel !== 0);
  }, { label: title, requirePlotly: process.env.FLEXIGRID_EXPECT_PLOTLY === "1" }, { timeout: 10000 });
}

async function selectRecoveryPeak(page, network) {
  const phase = network.phase_comparisons[2];
  const loading = network.dispatch.line_loading;
  let peak = phase.start;
  for (let step = phase.start; step < phase.end; step++) {
    if (loading[step] !== null && (loading[peak] === null || loading[step] > loading[peak])) peak = step;
  }
  await page.getByLabel("Time window").selectOption(phase.name);
  const slider = page.getByRole("slider", { name: /Simulation step/ });
  await slider.press("Home");
  for (let step = phase.start; step < peak; step++) await slider.press("ArrowRight");
  await page.getByText(`At step ${peak}`, { exact: true }).waitFor({ state: "visible" });
  await page.locator(".cytoscape-viewport[data-renderer='ready']").waitFor({ state: "visible", timeout: 12000 });
}

async function capture(browser, stage, network) {
  for (const [file, route, heading, chart] of captures) {
    const mobile = file === "overview-mobile.png";
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1600, height: 1000 };
    const context = await browser.newContext({
      viewport, deviceScaleFactor: 2, hasTouch: mobile, isMobile: mobile, reducedMotion: "reduce",
    });
    try {
      const page = await context.newPage();
      const pageErrors = [];
      const localFailures = [];
      const isLocal = (url) => new URL(url).origin === dashboard;
      page.on("pageerror", (error) => pageErrors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") console.warn(`${route} · Chromium console: ${message.text()}`);
      });
      page.on("response", (response) => {
        if (response.status() < 400) return;
        const problem = `HTTP ${response.status()} · ${response.url()}`;
        if (isLocal(response.url())) localFailures.push(problem);
        else console.warn(`${route} · ${problem}`);
      });
      page.on("requestfailed", (request) => {
        const error = request.failure()?.errorText;
        if (error === "net::ERR_ABORTED") return;
        const problem = `${error} · ${request.url()}`;
        if (isLocal(request.url())) localFailures.push(problem);
        else console.warn(`${route} · ${problem}`);
      });
      const response = await page.goto(dashboard + route);
      if (!response?.ok()) throw new Error(`Could not open ${route}.`);
      await page.getByRole("heading", { name: heading, exact: true }).waitFor({ state: "visible" });
      if (await page.getByText("Research API unavailable", { exact: true }).count()) {
        throw new Error(`${route} could not read the archive API.`);
      }
      if (route === "/overview") await page.getByText("Recovery overload").waitFor({ state: "visible" });
      if (route === "/forecasting") {
        await page.getByText("100 trajectories", { exact: true }).waitFor({ state: "visible" });
      }
      if (route === "/optimization") await page.getByText("Physical replay accepted", { exact: true }).waitFor({ state: "visible" });
      if (route === "/network") await selectRecoveryPeak(page, network);
      if (route.startsWith("/experiments")) {
        await page.getByRole("heading", { name: "Held-out forecast scores" }).waitFor({ state: "visible" });
      }
      if (chart) await assertPainted(page, chart);
      for (const title of await page.locator(".scientific-chart").evaluateAll((charts) =>
        charts.map((element) => element.getAttribute("aria-label")))) {
        if (title && title !== chart) await assertPainted(page, title);
      }
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) {
        throw new Error(`${route} overflows its capture viewport.`);
      }
      await page.evaluate(async () => {
        await document.fonts.ready;
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        window.scrollTo(0, 0);
      });
      if (pageErrors.length) throw new Error(`${route} raised: ${pageErrors.join(", ")}`);
      if (localFailures.length) throw new Error(`${route} failed local requests: ${localFailures.join(", ")}`);
      const image = await page.screenshot({ path: join(stage, file), animations: "disabled" });
      if (image.readUInt32BE(16) !== viewport.width * 2 || image.readUInt32BE(20) !== viewport.height * 2) {
        throw new Error(`Unexpected PNG dimensions for ${file}.`);
      }
      console.log(`Captured ${file} · ${viewport.width * 2} × ${viewport.height * 2}`);
    } finally {
      await context.close();
    }
  }
}

async function installGallery(stage) {
  const original = await readFile(readme, "utf8");
  if (!original.includes(begin) || !original.includes(end)) throw new Error("README gallery markers are missing.");
  const output = join(root, gallery);
  await mkdir(output, { recursive: true });
  for (const [name] of captures) await copyFile(join(stage, name), join(output, name));
  const links = captures.map(([name, , heading]) => {
    const title = name === "overview-mobile.png" ? "Overview mobile" : heading;
    return `[![${title}](${gallery}/${name})](${gallery}/${name})`;
  });
  const rows = [
    "| Overview | AI Forecasting |",
    "| --- | --- |",
    `| ${links[0]} | ${links[1]} |`,
    "| **Flexibility Optimization** | **Grid Digital Twin** |",
    `| ${links[2]} | ${links[3]} |`,
    "| **Experiments & Validation** | **Overview mobile** |",
    `| ${links[4]} | ${links[5]} |`,
  ].join("\n");
  const prefix = original.slice(0, original.indexOf(begin) + begin.length);
  const suffix = original.slice(original.indexOf(end));
  await writeFile(readme, `${prefix}\n${rows}\n${suffix}`);
}

let browser;
try {
  if (apiPort === dashboardPort) throw new Error("Use different API and dashboard ports.");
  const executablePath = process.env.FLEXIGRID_BROWSER_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : {});
  console.log(`Chromium ${browser.version()}`);

  const python = process.env.FLEXIGRID_API_PYTHON ?? join(root, "services/api/.venv/bin/python");
  if (!existsSync(python)) throw new Error("Prepare the locked API environment before browser QA.");
  const server = await prepareAssets();
  const backend = start(python, [
    "-B", "-m", "uvicorn", "services.api.app.main:app", "--host", "127.0.0.1", "--port", String(apiPort),
  ], root, {});
  await ready(backend, `${api}/api/v1/runs`);
  const runs = await json(`${api}/api/v1/runs`);
  const deterministic = runs.runs.find((run) => run.available && run.kind === "deterministic_ac");
  if (!deterministic) throw new Error("The deterministic demonstration archive is missing.");
  const network = await json(`${api}/api/v1/runs/${encodeURIComponent(deterministic.run_id)}/network`);
  if (network.topology_status !== "available") throw new Error("The attested AC topology is missing.");

  const frontend = start(process.execPath, [server], dirname(server), {
    HOSTNAME: "127.0.0.1", PORT: String(dashboardPort), FLEXIGRID_API_URL: api, NEXT_TELEMETRY_DISABLED: "1",
  });
  await ready(frontend, `${dashboard}/overview`);
  const { stdout, stderr } = await run(process.execPath, [join(app, "node_modules/@playwright/test/cli.js"), "test"], {
    cwd: app, env: { ...process.env, FLEXIGRID_DASHBOARD_URL: dashboard, FLEXIGRID_EXPECT_CYTOSCAPE: "1" },
  });
  process.stdout.write(stdout);
  process.stderr.write(stderr);
  const stage = await mkdtemp(join(app, ".next/release-captures-"));
  await capture(browser, stage, network);
  await installGallery(stage);
} catch (error) {
  if (error.stdout) process.stdout.write(error.stdout);
  if (error.stderr) process.stderr.write(error.stderr);
  console.error(error.message);
  process.exitCode = 1;
} finally {
  for (const child of children.reverse()) {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  }
  await browser?.close();
}
