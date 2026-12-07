import { expect, test } from "@playwright/test";

test("renders rehydrated QA decisions and named feedback at plugin widths", async ({ page }, testInfo) => {
  await page.goto("/tests/e2e/plugin-ui-harness.html");
  const workflow = page.getByRole("navigation", { name: "Handoff workflow" });
  await workflow.getByText("Steps", { exact: true }).click();
  await workflow.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(page.getByLabel("Latest baseline decision")).toContainText("1 accepted");
  await page.getByRole("button", { name: "Log mismatch" }).click();
  await expect(page.getByRole("status", { name: "Visual QA feedback" })).toContainText("Visual mismatch comment sent.");
  for (const width of [400, 960]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("button", { name: "Log mismatch" })).toBeVisible();
    expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath(`visual-qa-${width}.png`), fullPage: true });
  }
});
