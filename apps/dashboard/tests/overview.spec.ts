import { expect, test } from "@playwright/test";
import { expectChart } from "./chart";

test("overview shows independent experiments, archived metrics and responsive navigation", async ({ page }) => {
  await page.goto("/overview");
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Deterministic portfolio" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Joint scenario ensemble" })).toBeVisible();
  await expect(page.getByText("Recovery overload")).toBeVisible();

  await expectChart(page, "Net portfolio power by elapsed hour");
  await expect(page.getByRole("navigation", { name: "Research workspace" }).getByRole("link")).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
