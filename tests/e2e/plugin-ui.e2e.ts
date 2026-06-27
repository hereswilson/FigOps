import { expect, test, type Page } from "@playwright/test";

interface E2eBridgeRequest {
  readonly message: {
    readonly type: string;
  };
}

declare global {
  interface Window {
    readonly __figOpsBridgeRequests: readonly E2eBridgeRequest[];
  }
}

test("loads the plugin UI shell through the real browser bridge", async ({ page }) => {
  await page.goto("/tests/e2e/plugin-ui-harness.html");

  await expect(page.getByRole("heading", { name: "FigOps" })).toBeVisible();
  const workflow = page.getByRole("navigation", { name: "Handoff workflow" });
  await expect(workflow.getByText("Step 1 of 9")).toBeVisible();
  await expect(workflow.getByRole("heading", { name: "Overview" })).toBeVisible();
  await workflow.getByText("Steps", { exact: true }).click();
  await expect(
    workflow.locator(".workflow-stage-menu-list").getByRole("button", {
      exact: true,
      name: "Overview"
    })
  ).toHaveAttribute("aria-current", "step");
  await expect(page.getByRole("heading", { name: "Start handoff" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Current selection" })).toContainText(
    "Select a frame to start."
  );
  await expect(page.getByRole("button", { name: "Connect providers" })).toBeVisible();

  await goToWorkflow(page, "Connect");
  await expect(page.getByRole("region", { name: "Setup wizard" })).toBeVisible();

  await page.getByRole("button", { name: "Next setup step" }).click();
  await expect(page.getByText("Add a least-privilege token")).toBeVisible();

  await page.getByRole("button", { name: "Next setup step" }).click();
  await page.getByRole("button", { name: "Run diagnostics" }).click();
  await expect(page.getByRole("region", { name: "Connection diagnostics" })).toBeVisible();
  await expect(page.getByText("Azure DevOps Cloud diagnostics passed.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "available" }).first()).toBeVisible();

  await goToWorkflow(page, "Prepare");
  await expect(page.getByRole("heading", { name: "Handoff package" })).toBeVisible();

  const requestTypes = await page.evaluate(() =>
    window.__figOpsBridgeRequests.map((request) => request.message.type)
  );
  expect(requestTypes).toContain("settings.getSettingsPanelReadModel");
  expect(requestTypes).toContain("settings.runConnectionDiagnostics");
});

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
