import { QueryClientProvider, useMutation, useQuery } from "@tanstack/react-query";
import { fireEvent, render, screen, waitForElementToBeRemoved } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { AppAsyncActivityIndicator } from "@app/AppAsyncActivityIndicator";
import { createFigOpsQueryClient } from "@app/queryClient";

const createDeferred = <TValue,>() => {
  let resolve!: (value: TValue) => void;
  const promise = new Promise<TValue>((done) => {
    resolve = done;
  });

  return { promise, resolve };
};

const renderWithQueryClient = (ui: ReactNode) => {
  const queryClient = createFigOpsQueryClient();
  const view = render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );

  return {
    ...view,
    queryClient
  };
};

describe("App async activity indicator", () => {
  it("stays hidden when TanStack Query has no pending work", () => {
    renderWithQueryClient(<AppAsyncActivityIndicator />);

    expect(screen.queryByRole("status", { name: "Background activity" })).not.toBeInTheDocument();
  });

  it("announces pending background reads and clears when they settle", async () => {
    const deferred = createDeferred<string>();
    const PendingQueryProbe = () => {
      useQuery({
        queryKey: ["settings", "slow"],
        queryFn: () => deferred.promise
      });

      return null;
    };

    const { queryClient } = renderWithQueryClient(
      <>
        <PendingQueryProbe />
        <AppAsyncActivityIndicator />
      </>
    );

    expect(await screen.findByRole("status", { name: "Background activity" })).toHaveTextContent(
      "Syncing latest data..."
    );

    deferred.resolve("done");
    await waitForElementToBeRemoved(() =>
      screen.queryByRole("status", { name: "Background activity" })
    );
    queryClient.clear();
  });

  it("announces pending writes and clears when they settle", async () => {
    const deferred = createDeferred<void>();
    const PendingMutationProbe = () => {
      const mutation = useMutation({
        mutationKey: ["settings", "save"],
        mutationFn: () => deferred.promise
      });

      return (
        <button type="button" onClick={() => mutation.mutate()}>
          Save
        </button>
      );
    };

    const { queryClient } = renderWithQueryClient(
      <>
        <PendingMutationProbe />
        <AppAsyncActivityIndicator />
      </>
    );

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("status", { name: "Background activity" })).toHaveTextContent(
      "Saving changes..."
    );

    deferred.resolve();
    await waitForElementToBeRemoved(() =>
      screen.queryByRole("status", { name: "Background activity" })
    );
    queryClient.clear();
  });

  it("announces named pending work when a mutation provides activity metadata", async () => {
    const deferred = createDeferred<void>();
    const PendingMutationProbe = () => {
      const mutation = useMutation({
        meta: { activityLabel: "Analyzing selection..." },
        mutationKey: ["codegen", "analyze"],
        mutationFn: () => deferred.promise
      });

      return (
        <button type="button" onClick={() => mutation.mutate()}>
          Analyze
        </button>
      );
    };

    const { queryClient } = renderWithQueryClient(
      <>
        <PendingMutationProbe />
        <AppAsyncActivityIndicator />
      </>
    );

    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));

    expect(await screen.findByRole("status", { name: "Background activity" })).toHaveTextContent(
      "Analyzing selection..."
    );

    deferred.resolve();
    await waitForElementToBeRemoved(() =>
      screen.queryByRole("status", { name: "Background activity" })
    );
    queryClient.clear();
  });
});
