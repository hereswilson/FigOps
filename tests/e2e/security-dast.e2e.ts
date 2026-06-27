import { expect, test, type Page } from "@playwright/test";

test.describe("browser DAST smoke", () => {
  test("rejects hostile provider content and unsafe plugin inputs in the browser path", async ({
    page
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium-desktop",
      "DAST smoke is maintained as a deterministic Chromium desktop lane."
    );

    await openHarness(page, "?scenario=malicious");
    await goToWorkflow(page, "Link");
    await page.getByLabel("Ticket ID / Key").fill("UX-42");
    await page.getByRole("button", { name: "Fetch task" }).click();

    await expect(page.getByText("Safe acceptance criterion")).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => window.__figOpsXss), {
        message: "provider rich text should not execute script/event-handler payloads"
      })
      .toBeNull();
    await expect(page.locator('a[href^="javascript:"], a[href^="data:"], a[href^="file:"]'))
      .toHaveCount(0);

    await goToWorkflow(page, "Verify");
    await page.getByLabel("Staging URL").fill("javascript:alert(1)");
    await page.getByRole("button", { name: "Load preview" }).click();

    await expect(page.getByRole("alert", { name: "Visual QA feedback" })).toContainText(
      "Staging preview could not load."
    );
  });
});

declare global {
  interface Window {
    __figOpsXss: string | null;
  }
}

const openHarness = async (page: Page, query = "") => {
  await page.goto(`/tests/e2e/plugin-ui-harness.html${query}`);
  await expect(page.getByRole("heading", { name: "FigOps" })).toBeVisible();
};

const goToWorkflow = async (page: Page, label: string) => {
  const workflow = page.getByRole("navigation", { name: "Handoff workflow" });
  const target = workflow
    .locator(".workflow-stage-menu-list")
    .getByRole("button", { exact: true, name: label });

  if (!(await target.isVisible().catch(() => false))) {
    await workflow.getByText("Steps", { exact: true }).click();
  }

  await target.click();
};
