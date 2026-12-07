import { expect, test, type Page } from "@playwright/test";
import { workflowMap } from "@app/workflows/WorkflowMap";

const workflowStepLabels = workflowMap.workflows.map((workflow) => workflow.stepLabel);
const panelLabels = workflowMap.workflows.map((workflow) => workflow.panelLabel);

test.describe("workflow-map E2E coverage", () => {
  test("maps every audited workflow step to a browser-visible panel", async ({ page }) => {
    await openHarness(page);
    const workflow = page.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = workflow.locator(".workflow-stage-menu-list");

    await expect(workflow.getByText("Step 1 of 9")).toBeVisible();
    await expect(workflow.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(workflowMenu).toHaveCount(0);
    await workflow.getByText("Steps", { exact: true }).click();
    await expect(workflowMenu.getByRole("button")).toHaveCount(workflowStepLabels.length);

    for (const workflowDefinition of workflowMap.workflows) {
      await goToWorkflow(page, workflowDefinition.stepLabel);
      await expect(
        page.getByRole("region", { name: `${workflowDefinition.panelLabel} workflow panel` })
      ).toBeVisible();
    }
  });

  test("walks the critical handoff workflow from connection through status review", async ({
    page
  }) => {
    await openHarness(page);

    await expect(page.getByRole("heading", { name: "Start handoff" })).toBeVisible();
    await page.getByRole("button", { name: "Connect providers" }).click();
    await expect(page.getByRole("region", { name: "Setup wizard" })).toBeVisible();
    await page.getByRole("button", { name: "Next setup step" }).click();
    await page.getByRole("button", { name: "Next setup step" }).click();
    await page.getByRole("button", { name: "Run diagnostics" }).click();
    await expect(page.getByText("Azure DevOps Cloud diagnostics passed.")).toBeVisible();

    await goToWorkflow(page, "Link");
    await page.getByLabel("Ticket ID / Key").fill("UX-42");
    await page.getByRole("button", { name: "Fetch task" }).click();
    await expect(page.getByRole("heading", { name: "Build checkout form" })).toBeVisible();
    await expect(page.getByText("Submit button is disabled")).toBeVisible();
    await expect(page.getByLabel(/PR 442 status merged/)).toBeVisible();

    await page.getByRole("textbox", { name: "Comment" }).fill("Padding is off by 8px.");
    await page.getByRole("button", { name: "Comment", exact: true }).click();
    await expect(page.getByRole("status", { name: "Task panel feedback" })).toContainText(
      "Comment queued locally."
    );

    await goToWorkflow(page, "Prepare");
    await page.getByRole("button", { name: "Analyze selection" }).click();
    await expect(page.getByRole("region", { name: "Handoff preparation" })).toBeVisible();
    await expect(page.getByText("Checkout handoff ready.")).toBeVisible();

    await goToWorkflow(page, "Map");
    await page.getByText("Compare build source", { exact: true }).click();
    await page.getByLabel("Build source").fill('<BaseButton label="Submit" />');
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await expect(page.getByText("Design differences")).toBeVisible();
    await page.getByRole("button", { name: "Build Component Map" }).click();
    await expect(page.getByRole("region", { name: "Component map suggestions" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Storybook implementation preview" }))
      .toBeVisible();

    await goToWorkflow(page, "Generate");
    const generatePanel = page.getByRole("region", { name: "Generate workflow panel" });
    await generatePanel.getByRole("button", { name: "Generate" }).click();
    await expect(generatePanel.getByText('<BaseButton label="Submit" disabled />')).toBeVisible();

    await goToWorkflow(page, "Sync");
    await expect(page.getByRole("region", { name: "Pending sync" })).toBeVisible();
    await page.getByRole("button", { name: "Retry pending sync queued-comment-1" }).click();
    await expect(page.getByRole("status", { name: "Sync center feedback" })).toContainText(
      "Pending Sync item retried."
    );
    await page.getByRole("button", { name: "Discard pending sync queued-comment-2" }).click();
    await expect(page.getByRole("status", { name: "Sync center feedback" })).toContainText(
      "Pending Sync item discarded."
    );

    await goToWorkflow(page, "Verify");
    await page.getByRole("button", { name: "Load preview" }).click();
    await expect(page.getByRole("status", { name: "Visual QA feedback" })).toContainText(
      "Staging URL loaded."
    );
    await page.getByRole("button", { name: "Capture ghost overlay" }).click();
    await expect(page.getByRole("button", { name: "Move Figma ghost overlay" })).toBeVisible();
    await page.getByRole("button", { name: "Accept Baseline" }).click();
    await expect(page.getByRole("region", { name: "Visual baseline approvals" })).toBeVisible();
    await page.getByRole("button", { name: "Log mismatch" }).click();
    await expect(page.getByRole("status", { name: "Visual QA feedback" })).toContainText(
      "Visual mismatch comment sent."
    );

    await goToWorkflow(page, "Status");
    await expect(page.getByLabel(/PR 442 status merged/)).toBeVisible();

    const requestTypes = await bridgeRequestTypes(page);
    expect(requestTypes).toEqual(
      expect.arrayContaining([
        "settings.runConnectionDiagnostics",
        "task.getTaskPanelReadModel",
        "task.addComment",
        "codegen.getHandoffPreparation",
        "implementationIntake.compareImplementation",
        "implementationIntake.getComponentWorkbench",
        "visualQa.loadTarget",
        "visualQa.captureOverlay",
        "visualQa.approveBaseline",
        "visualQa.logMismatch",
        "task.replayQueuedWrite",
        "task.discardQueuedWrite"
      ])
    );
  });

  test("keeps keyboard navigation and focus visible through the workflow stepper", async ({ page }) => {
    await openHarness(page);
    const workflow = page.getByRole("navigation", { name: "Handoff workflow" });
    await workflow.getByText("Steps", { exact: true }).click();
    const workflowMenu = workflow.locator(".workflow-stage-menu-list");
    const overview = workflowMenu.getByRole("button", { exact: true, name: "Overview" });

    await overview.focus();
    await expect(overview).toBeFocused();
    for (const label of panelLabels.slice(1)) {
      await page.keyboard.press("ArrowRight");
      await expect(page.getByRole("region", { name: `${label} workflow panel` })).toBeVisible();
    }

    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("region", { name: "Verify workflow panel" })).toBeVisible();
  });

  test("reports degraded connection, unsafe QA URLs, and queued-write recovery without losing context", async ({
    page
  }) => {
    await openHarness(page, "?scenario=degraded");

    await goToWorkflow(page, "Connect");
    await page.getByRole("button", { name: "Next setup step" }).click();
    await page.getByRole("button", { name: "Next setup step" }).click();
    await page.getByRole("button", { name: "Run diagnostics" }).click();
    await expect(page.locator("#connection-diagnostics-summary")).toContainText("Needs attention");
    await expect(page.getByRole("listitem").filter({
      hasText: "Token is missing pull request scope."
    })).toBeVisible();

    await goToWorkflow(page, "Verify");
    await page.getByLabel("Staging URL").fill("javascript:alert(1)");
    await page.getByRole("button", { name: "Load preview" }).click();
    await expect(page.getByRole("alert", { name: "Visual QA feedback" })).toContainText(
      "Staging preview could not load."
    );

    await page.getByRole("button", { name: "Pending Sync" }).click();
    await expect(page.getByText("Open this Figma file and run the plugin")).toBeVisible();
    await page.getByRole("button", { name: "Retry pending sync queued-comment-1" }).click();
    await expect(page.getByRole("status", { name: "Sync center feedback" })).toContainText(
      "Pending Sync item retried."
    );
    await expect(page.getByText("Provider unavailable. Credentials redacted.")).toBeVisible();
  });

  test("reports codegen browser failures as safe named feedback without leaking provider errors", async ({
    page
  }) => {
    await openHarness(page, "?scenario=codegen-error");

    await goToWorkflow(page, "Generate");
    const generatePanel = page.getByRole("region", { name: "Generate workflow panel" });
    await generatePanel.getByRole("button", { name: "Generate" }).click();
    const generateFeedback = generatePanel.getByRole("alert", {
      name: "Code generation feedback"
    });
    await expect(generateFeedback).toContainText(
      "Snippet could not be generated. Check the selected frame and framework settings."
    );
    await expect(generateFeedback).not.toContainText("secret-provider-error");

    await generatePanel.getByRole("button", { name: "Analyze selection" }).click();
    const analyzeFeedback = generatePanel.getByRole("alert", {
      name: "Code generation feedback"
    });
    await expect(analyzeFeedback).toContainText(
      "Selection could not be analyzed. Check the selected frame and component map."
    );
    await expect(analyzeFeedback).not.toContainText("secret-provider-error");
  });

  test("shows browser-visible activation evidence for changing Home states", async ({ page }) => {
    const cases = [
      {
        query: "",
        milestone: "Connect provider"
      },
      {
        query: "?scenario=selected-home",
        milestone: "Link real work item"
      },
      {
        query: "?scenario=linked-home",
        milestone: "Generate first handoff package"
      },
      {
        query: "?scenario=queued-home",
        milestone: "Review pending sync"
      }
    ];

    for (const testCase of cases) {
      await openHarness(page, testCase.query);
      await page.getByText("Handoff path", { exact: true }).click();
      const workflowPath = page.getByRole("list", {
        name: "Workflow path"
      });

      await expect(workflowPath.getByText(testCase.milestone, { exact: true }))
        .toBeVisible();
      await expect(page.getByTestId("handoff-home-progressive-details"))
        .not.toContainText("Evidence needed");
      await expect(page.getByTestId("handoff-home-progressive-details"))
        .not.toContainText("Release rule");
    }
  });
});

test.describe("browser visual and performance UI checks", () => {
  test("keeps every workflow stage oriented without horizontal overflow at plugin widths", async ({
    page
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium-desktop",
      "Responsive browser evidence is sampled in Chromium desktop."
    );

    const pluginWidths = [320, 390, 768, 1200] as const;

    for (const width of pluginWidths) {
      await page.setViewportSize({ width, height: 900 });
      await openHarness(page);

      for (const workflowDefinition of workflowMap.workflows) {
        await goToWorkflow(page, workflowDefinition.stepLabel);

        await expect(
          page.getByRole("region", { name: `${workflowDefinition.panelLabel} workflow panel` })
        ).toBeVisible();
        await expect(page.getByText(workflowDefinition.description, { exact: true }))
          .toHaveCount(0);
        await expect(page.getByText("Help for this step", { exact: true })).toBeVisible();
        await expect(page.getByText("Suggested action", { exact: true })).toHaveCount(0);
        await expectFirstPrimaryActionAboveFold(page, workflowDefinition.panelLabel);
        await expectNoHorizontalOverflow(page);
      }
    }
  });

  test("keeps core workflow shell visuals stable on desktop and mobile", async ({
    page
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium-desktop",
      "Screenshot baselines are maintained for Chromium desktop."
    );

    await openHarness(page);
    await expect(page.locator(".app-shell")).toHaveScreenshot("workflow-shell-home.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.02
    });

    await page.setViewportSize({ width: 390, height: 900 });
    await expect(page.locator(".app-shell")).toHaveScreenshot("workflow-shell-home-mobile.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.03
    });
  });

  test("keeps first usable panel and click-to-feedback inside browser timing budgets", async ({
    page
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium-desktop",
      "Browser timing budgets are maintained for Chromium desktop."
    );

    const startedAt = performance.now();
    await openHarness(page, "?scenario=slow");
    await expect(page.getByRole("heading", { name: "Start handoff" })).toBeVisible();
    const firstUsableMs = performance.now() - startedAt;

    const clickStartedAt = performance.now();
    await goToWorkflow(page, "Connect");
    await page.getByRole("button", { name: "Next setup step" }).click();
    await page.getByRole("button", { name: "Next setup step" }).click();
    await page.getByRole("button", { name: "Run diagnostics" }).click();
    await expect(page.getByText("Azure DevOps Cloud diagnostics passed.")).toBeVisible();
    const clickToFeedbackMs = performance.now() - clickStartedAt;

    expect(firstUsableMs).toBeLessThan(3_000);
    expect(clickToFeedbackMs).toBeLessThan(2_000);
  });
});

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

const bridgeRequestTypes = async (page: Page): Promise<readonly string[]> =>
  page.evaluate(() =>
    (
      window as unknown as {
        readonly __figOpsBridgeRequests: readonly {
          readonly message: { readonly type: string };
        }[];
      }
    ).__figOpsBridgeRequests.map((request) => request.message.type)
  );

const expectNoHorizontalOverflow = async (page: Page) => {
  const overflowPixels = await page.evaluate(() => {
    const root = document.documentElement;
    const body = document.body;
    return Math.max(root.scrollWidth, body.scrollWidth) - window.innerWidth;
  });

  expect(overflowPixels).toBeLessThanOrEqual(1);
};

const expectFirstPrimaryActionAboveFold = async (page: Page, panelLabel: string) => {
  const panel = page.getByRole("region", { name: `${panelLabel} workflow panel` });
  const primaryAction = panel.locator(".button-primary").first();
  await expect(primaryAction).toBeVisible();

  const box = await primaryAction.boundingBox();
  expect(box, `${panelLabel} primary action should have browser layout`).not.toBeNull();
  expect(box?.y ?? Number.POSITIVE_INFINITY).toBeLessThan(720);
};
