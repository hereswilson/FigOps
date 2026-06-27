import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppErrorBoundary, AppErrorLiveRegion } from "@app/AppErrorBoundary";
import { FIGOPS_APP_ERROR_EVENT } from "@app/queryErrorEvents";

const ThrowingPanel = () => {
  throw new Error("Render failed with token=secret");
};

describe("AppErrorBoundary", () => {
  it("renders an accessible redacted fallback for render failures", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(
      <AppErrorBoundary>
        <ThrowingPanel />
      </AppErrorBoundary>
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Render failed with token=[redacted]");
    expect(screen.getByText(/Reference:/)).toHaveTextContent(/^Reference: error_[0-9a-z]+$/);
    expect(screen.queryByText(/secret/)).not.toBeInTheDocument();

    consoleError.mockRestore();
  });

  it("presents shared query and mutation errors in a live region", () => {
    render(<AppErrorLiveRegion />);

    act(() => {
      window.dispatchEvent(
        new CustomEvent(FIGOPS_APP_ERROR_EVENT, {
          detail: {
            error: {
              code: "app.query_failure",
              correlationId: "corr-2",
              message: "Query failed with token=[redacted]",
              operation: "query.settings",
              severity: "error",
              slice: "app"
            }
          }
        })
      );
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Query failed with token=[redacted]");
    expect(screen.getByText(/Reference:/)).toHaveTextContent("Reference: corr-2");
  });
});
