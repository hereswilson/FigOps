import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VirtualList, type VirtualListItemProps } from "@core/ui/VirtualList";

const TextItem = ({ item }: VirtualListItemProps<string, undefined>) => <span>{item}</span>;

describe("VirtualList", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders small dense lists without requiring ResizeObserver", () => {
    render(
      <VirtualList
        getKey={(item) => item}
        itemComponent={TextItem}
        items={["Token", "Contract", "Audit"]}
      />
    );

    expect(screen.getByText("Token")).toBeInTheDocument();
    expect(screen.getByText("Contract")).toBeInTheDocument();
    expect(screen.getByText("Audit")).toBeInTheDocument();
  });

  it("keeps virtualization styling behind a threshold so small plugin lists stay semantic", () => {
    render(
      <VirtualList
        getKey={(item) => item}
        itemComponent={TextItem}
        items={["one", "two"]}
        threshold={3}
      />
    );

    expect(screen.getByRole("list")).not.toHaveClass("virtual-list");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("caps large fallback lists when ResizeObserver is unavailable", () => {
    vi.stubGlobal("ResizeObserver", undefined);

    render(
      <VirtualList
        getKey={(item) => item}
        itemComponent={TextItem}
        items={Array.from({ length: 120 }, (_value, index) => `row-${index}`)}
      />
    );

    expect(screen.getByText("row-0")).toBeInTheDocument();
    expect(screen.queryByText("row-119")).not.toBeInTheDocument();
    expect(screen.getByText("Showing first 48 of 120.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show all 120 items" })).toBeInTheDocument();
  });

  it("allows capped fallback lists to be expanded on demand", () => {
    vi.stubGlobal("ResizeObserver", undefined);

    render(
      <VirtualList
        getKey={(item) => item}
        itemComponent={TextItem}
        items={Array.from({ length: 120 }, (_value, index) => `row-${index}`)}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Show all 120 items" }));

    expect(screen.getByText("row-119")).toBeInTheDocument();
    expect(screen.queryByText("Showing first 48 of 120.")).not.toBeInTheDocument();
  });
});
