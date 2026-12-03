import { expect, test, type Page } from "@playwright/test";
import { expectChart, expectPaintedCanvas } from "./chart";

async function fitsViewport(page: Page) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(fits).toBe(true);
}

test("forecast quantiles, ensemble and invalid EV scenario inspection", async ({ page }) => {
  await page.goto("/forecasting");
  await expect(page.getByRole("heading", { name: "AI Forecasting", exact: true })).toBeVisible();
  await expect(page.getByText("Simulated forecast issuance")).toBeVisible();
  await expect(page.getByText("100 trajectories", { exact: true })).toBeVisible();
  await expectChart(page, "Nodal demand forecast envelope");
  await page.getByRole("button", { name: "Outdoor temperature" }).click();
  await expectChart(page, "Outdoor temperature forecast envelope");
  await page.getByLabel("Visible horizon").selectOption("24");
  await page.getByLabel("Horizon A").selectOption("4");
  await expect(page.getByRole("columnheader", { name: "1 h", exact: true })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "P95", exact: true })).toBeVisible();
  await page.getByLabel("Filter paths").selectOption("invalid");
  await page.getByLabel("Inspect scenario").selectOption({ index: 1 });
  await expect(page.getByText(/Invalid EV path retained/)).toBeVisible();
  await expect(page.getByText("Gaps indicate unavailable charging power.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Trajectory diagnostics" })).toBeVisible();
  await fitsViewport(page);
});

test("optimization constraints, category profiles and independent AC violations", async ({ page }) => {
  await page.goto("/optimization");
  await expect(page.getByRole("heading", { name: "Flexibility Optimization", exact: true })).toBeVisible();
  await expect(page.getByText("Physical replay accepted", { exact: true })).toBeVisible();
  await expect(page.getByText(/Recovery peak 231\.21%/)).toBeVisible();
  await expectChart(page, "Net portfolio power by elapsed hour");
  await page.getByLabel("Category", { exact: true }).selectOption("battery");
  await expectChart(page, "Batteries net power");
  await page.getByLabel("Asset category").selectOption("battery");
  await expect(page.getByText(/2 of 28 assets/)).toBeVisible();
  await page.getByRole("button", { name: "battery-0", exact: true }).click();
  await expect(page.getByText("Maximum discharge power")).toBeVisible();
  await page.getByLabel("Phase", { exact: true }).selectOption("Récupération");
  await page.getByLabel("Classification", { exact: true }).selectOption("Supplémentaire");
  await expect(page.getByText("12 of 28 archived occurrences")).toBeVisible();
  await fitsViewport(page);
});

test("forecast keeps Canvas painted until the latest Plotly render settles", async ({ page }) => {
  await page.addInitScript(() => {
    const pending: ((error?: Error) => void)[] = [];
    const requested: string[] = [];
    let purges = 0;
    Object.assign(window, {
      chartHarness: { pending, requested, get purges() { return purges; } },
      Plotly: {
        react(element: HTMLElement, _traces: unknown[], layout: { yaxis: { title: { text: string } } }) {
          const unit = layout.yaxis.title.text;
          if (!element.closest('[aria-label$="forecast envelope"]')) return Promise.resolve();
          requested.push(unit);
          return new Promise<void>((resolve, reject) => {
            pending.push((error) => {
              if (error) {
                reject(error);
                return;
              }
              element.dataset.plottedUnit = unit;
              resolve();
            });
          });
        },
        purge(element: HTMLElement) {
          if (element.closest('[aria-label$="forecast envelope"]')) purges++;
          delete element.dataset.plottedUnit;
        },
      },
    });
  });
  type Harness = { pending: ((error?: Error) => void)[]; requested: string[]; purges: number };
  const snapshot = () => page.evaluate(() => {
    const { pending, requested, purges } = (window as unknown as { chartHarness: Harness }).chartHarness;
    return { pending: pending.length, requested, purges };
  });
  const finish = (fail = false) => page.evaluate((rejectRender) => {
    (window as unknown as { chartHarness: Harness }).chartHarness.pending.shift()?.(
      rejectRender ? new Error("Controlled render failure") : undefined,
    );
  }, fail);

  await page.goto("/forecasting");
  const envelope = (name: string) => page.getByLabel(`${name} forecast envelope`, { exact: true });
  const choose = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await expect.poll(snapshot).toEqual({ pending: 1, requested: ["kW"], purges: 0 });
  await expectPaintedCanvas(envelope("Nodal demand"));
  await finish();
  await expect(envelope("Nodal demand").locator(".chart-interactive.visible .chart-plotly-host"))
    .toHaveAttribute("data-plotted-unit", "kW");

  await choose("Outdoor temperature");
  await expect.poll(snapshot).toEqual({ pending: 1, requested: ["kW", "°C"], purges: 0 });
  await expectPaintedCanvas(envelope("Outdoor temperature"));
  await choose("Nodal demand");
  await choose("Irradiance");
  await expectPaintedCanvas(envelope("Irradiance"));
  expect(await snapshot()).toEqual({ pending: 1, requested: ["kW", "°C"], purges: 0 });
  await finish();
  await expect.poll(snapshot).toEqual({ pending: 1, requested: ["kW", "°C", "W/m²"], purges: 0 });
  await expect(envelope("Irradiance").locator(".chart-interactive")).not.toBeVisible();
  await expectPaintedCanvas(envelope("Irradiance"));
  await finish(true);
  await expectPaintedCanvas(envelope("Irradiance"));

  await choose("Outdoor temperature");
  await expect.poll(snapshot).toEqual({ pending: 1, requested: ["kW", "°C", "W/m²", "°C"], purges: 0 });
  await finish();
  await expect(envelope("Outdoor temperature").locator(".chart-interactive.visible .chart-plotly-host"))
    .toHaveAttribute("data-plotted-unit", "°C");
});
