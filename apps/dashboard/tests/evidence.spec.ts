import { expect, test, type Page } from "@playwright/test";
import { expectChart } from "./chart";

async function fitsViewport(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test("grid topology, equipment selection, time filters and AC evidence", async ({ page }) => {
  await page.goto("/overview");
  await page.getByRole("navigation", { name: "Research workspace" })
    .getByRole("link", { name: "Grid Digital Twin", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Grid Digital Twin" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Electrical topology" })).toBeVisible();
  if (process.env.FLEXIGRID_EXPECT_CYTOSCAPE === "1") {
    await expect(page.locator(".cytoscape-viewport[data-renderer='ready']")).toBeVisible();
    await page.getByRole("button", { name: "Fit topology" }).click();
  }
  await page.getByRole("button", { name: "bus:10", exact: true }).click();
  await expect(page.getByText("Bus · bus:10")).toBeVisible();
  await expectChart(page, "Baseline and dispatch voltage");
  await page.getByLabel("Time window").selectOption("Récupération");
  await page.getByRole("slider", { name: /Simulation step/ }).press("End");
  await expect(page.getByText("At step 51")).toBeVisible();
  await expect(page.getByText("Additional in dispatch").first()).toBeVisible();
  await page.getByLabel("Topology overlay").selectOption("baseline");
  await expect(page.getByRole("heading", { name: "Active power losses" })).toBeVisible();
  await fitsViewport(page);
});

test("experiment catalog, forecast scores, AC result and provenance", async ({ page }) => {
  await page.goto("/experiments");
  await expect(page.getByRole("heading", { name: "Experiments & Validation" })).toBeVisible();
  const catalog = page.getByRole("navigation", { name: "Archived experiments" });
  await expect(catalog.getByRole("link")).toHaveCount(6);
  await catalog.getByRole("link", { name: /4B\.2/ }).click();
  await expect(page.getByRole("heading", { name: "Held-out forecast scores" })).toBeVisible();
  await page.getByLabel("Filter rows").fill("available pv");
  await expect(page.getByRole("cell", { name: "available pv", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "background demand", exact: true })).toHaveCount(0);
  await catalog.getByRole("link", { name: /4C\.2/ }).click();
  await expect(page.getByRole("heading", { name: "Joint ensemble scores" })).toBeVisible();
  await catalog.getByRole("link", { name: /^3A/ }).click();
  await expect(page.getByRole("heading", { name: "EXP-3A-05 · Optimization evidence" })).toBeVisible();
  await expect(page.getByRole("cell", { name: /CIGRE LV/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: /231\.207/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Archive provenance" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Scientific limits" })).toBeVisible();
  await fitsViewport(page);
});
