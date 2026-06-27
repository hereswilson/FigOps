import { useState, type DetailsHTMLAttributes, type ReactNode } from "react";

interface DeferredDetailsProps
  extends Omit<DetailsHTMLAttributes<HTMLDetailsElement>, "children"> {
  readonly children: ReactNode;
  readonly summary: ReactNode;
}

export const DeferredDetails = ({
  children,
  onToggle,
  open,
  summary,
  ...detailsProps
}: DeferredDetailsProps) => {
  const [hasOpened, setHasOpened] = useState(Boolean(open));

  return (
    <details
      {...detailsProps}
      open={open}
      onToggle={(event) => {
        if (event.currentTarget.open) {
          setHasOpened(true);
        }

        onToggle?.(event);
      }}
    >
      <summary onClick={() => setHasOpened(true)}>{summary}</summary>
      {hasOpened || open ? children : null}
    </details>
  );
};
