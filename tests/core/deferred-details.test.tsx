import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DeferredDetails } from "@core/ui/DeferredDetails";

describe("DeferredDetails", () => {
  it("defers heavy detail content until the disclosure is opened", () => {
    const HeavyContent = vi.fn(() => <p>Advanced provider diagnostics</p>);

    render(
      <DeferredDetails
        className="progressive-details"
        data-testid="advanced-details"
        summary="Advanced details"
      >
        <HeavyContent />
      </DeferredDetails>
    );

    const details = screen.getByTestId("advanced-details");
    expect(details).not.toHaveAttribute("open");
    expect(HeavyContent).not.toHaveBeenCalled();
    expect(within(details).queryByText("Advanced provider diagnostics"))
      .not.toBeInTheDocument();

    fireEvent.click(within(details).getByText("Advanced details"));

    expect(details).toHaveAttribute("open");
    expect(HeavyContent).toHaveBeenCalledTimes(1);
    expect(within(details).getByText("Advanced provider diagnostics"))
      .toBeInTheDocument();
  });
});
