import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef, useState, type ComponentType } from "react";

const defaultVirtualListThreshold = 24;
const defaultFallbackItemLimit = 48;

export interface VirtualListItemProps<TItem, TContext> {
  readonly context: TContext;
  readonly index: number;
  readonly item: TItem;
}

interface VirtualListProps<TItem, TContext = undefined> {
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly estimateSize?: () => number;
  readonly fallbackItemLimit?: number;
  readonly getKey: (item: TItem, index: number) => string;
  readonly itemComponent: ComponentType<VirtualListItemProps<TItem, TContext>>;
  readonly itemContext?: TContext;
  readonly items: readonly TItem[];
  readonly maxHeight?: number;
  readonly overscan?: number;
  readonly threshold?: number;
}

export const VirtualList = <TItem, TContext = undefined>({
  ariaLabel,
  className = "dense-list",
  estimateSize = () => 64,
  fallbackItemLimit = defaultFallbackItemLimit,
  getKey,
  itemComponent: ItemComponent,
  itemContext,
  items,
  maxHeight = 320,
  overscan = 4,
  threshold = defaultVirtualListThreshold
}: VirtualListProps<TItem, TContext>) => {
  const parentRef = useRef<HTMLUListElement | null>(null);
  const [fallbackExpanded, setFallbackExpanded] = useState(false);
  // TanStack Virtual exposes a function-bearing instance; this component keeps it local to rendering.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: items.length,
    estimateSize,
    getScrollElement: () => parentRef.current,
    overscan
  });
  const canVirtualize = items.length > threshold && typeof ResizeObserver !== "undefined";

  if (!canVirtualize) {
    const shouldCapFallback =
      !fallbackExpanded && items.length > threshold && items.length > fallbackItemLimit;
    const fallbackItems = shouldCapFallback ? items.slice(0, fallbackItemLimit) : items;

    return (
      <ul aria-label={ariaLabel} className={className}>
        {fallbackItems.map((item, index) => (
          <li key={getKey(item, index)}>
            <ItemComponent
              context={itemContext as TContext}
              index={index}
              item={item}
            />
          </li>
        ))}
        {shouldCapFallback ? (
          <li aria-live="polite" className="muted">
            Showing first {fallbackItems.length} of {items.length}.{" "}
            <button
              className="subtle-button"
              onClick={() => setFallbackExpanded(true)}
              type="button"
            >
              Show all {items.length} items
            </button>
          </li>
        ) : null}
      </ul>
    );
  }

  return (
    <ul
      aria-label={ariaLabel}
      className={`${className} virtual-list`}
      ref={parentRef}
      style={{ maxHeight, overflow: "auto", position: "relative" }}
    >
      <li aria-hidden="true" style={{ height: virtualizer.getTotalSize() }} />
      {virtualizer.getVirtualItems().map((virtualRow) => {
        const item = items[virtualRow.index];

        if (!item) {
          return null;
        }

        return (
          <li
            className="virtual-list-item"
            key={getKey(item, virtualRow.index)}
            style={{
              left: 0,
              position: "absolute",
              top: 0,
              transform: `translateY(${virtualRow.start}px)`,
              width: "100%"
            }}
          >
            <ItemComponent
              context={itemContext as TContext}
              index={virtualRow.index}
              item={item}
            />
          </li>
        );
      })}
    </ul>
  );
};
