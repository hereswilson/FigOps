import { expect, test } from "@playwright/test";

for (const width of [360, 720]) {
  test(`fresh provider choices keep keyboard focus and require explicit setup at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/tests/e2e/plugin-ui-harness.html?scenario=fresh-settings");
    await page.getByRole("button", { name: "Connect providers" }).click();

    const issueTracker = page.getByRole("combobox", { name: "Issue Tracker", exact: true });
    const sourceControl = page.getByRole("combobox", { name: "Source Control", exact: true });
    const next = page.getByRole("button", { name: "Next setup step" });
    await expect(issueTracker).toHaveValue("");
    await expect(sourceControl).toHaveValue("");
    await expect(next).toBeDisabled();

    await issueTracker.focus();
    await issueTracker.press("j");
    await expect(issueTracker).toHaveValue("jira-cloud");
    await expect(issueTracker).toBeFocused();
    await expect(sourceControl).toHaveValue("");
    await expect(next).toBeDisabled();
    await expect(page.getByRole("region", { name: "Choose providers setup" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("jira-only.png"), fullPage: true });

    await issueTracker.press("Tab");
    await expect(sourceControl).toBeFocused();
    await sourceControl.press("n");
    await expect(sourceControl).toHaveValue("none");
    await expect(sourceControl).toBeFocused();
    await expect(next).toBeEnabled();
    await expect(page.getByRole("region", { name: "Choose providers setup" })).toBeVisible();
    await next.focus();
    await next.press("Enter");
    await expect(page.getByRole("region", { name: "Add credentials setup" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Jira Cloud credentials" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Azure DevOps credentials" })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("jira-credentials.png"), fullPage: true });

    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
      .toBeLessThanOrEqual(1);
  });
}
