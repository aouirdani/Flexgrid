import { expect, type Locator, type Page } from "@playwright/test";

async function canvasPainted(canvas: Locator) {
  if (!(await canvas.isVisible())) return false;
  return canvas.evaluate((element: HTMLCanvasElement) => {
    if (!element.width || !element.height) return false;
    const data = element.getContext("2d")?.getImageData(0, 0, element.width, element.height).data;
    return data?.some((pixel, index) => index % 4 === 3 && pixel !== 0) ?? false;
  });
}

export async function expectPaintedCanvas(chart: Locator) {
  await expect.poll(() => canvasPainted(chart.locator(".chart-frame > canvas"))).toBe(true);
}

export async function expectChart(page: Page, name: string) {
  const chart = page.getByLabel(name, { exact: true });
  const plot = chart.locator(".chart-interactive.visible .js-plotly-plot svg.main-svg").first();
  const trace = chart.locator(".chart-interactive.visible .scatterlayer .js-line[d]").first();
  if (process.env.FLEXIGRID_EXPECT_PLOTLY === "1") {
    await expect(plot).toBeVisible();
    await expect(trace).toBeAttached();
    return;
  }
  await expect.poll(async () => (await plot.isVisible() && await trace.count() === 1) ||
    await canvasPainted(chart.locator(".chart-frame > canvas"))).toBe(true);
}
