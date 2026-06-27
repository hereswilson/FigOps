import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { AppError, deserializeAppError, toAppError } from "@core/errors/AppError";
import { FIGOPS_APP_ERROR_EVENT, type AppErrorEventDetail } from "./queryErrorEvents";

interface AppErrorBoundaryProps {
  readonly children: ReactNode;
}

interface AppErrorBoundaryState {
  readonly error: AppError | null;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    error: null
  };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return {
      error: toAppError(error, {
        code: "app.render_failure",
        operation: "ui.render",
        severity: "fatal",
        slice: "app"
      })
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.setState({
      error: toAppError(error, {
        code: "app.render_failure",
        operation: errorInfo.componentStack ? "ui.render.component" : "ui.render",
        severity: "fatal",
        slice: "app"
      })
    });
  }

  render() {
    if (this.state.error) {
      return <AppErrorNotice error={this.state.error} />;
    }

    return this.props.children;
  }
}

const AppErrorNotice = ({ error }: { readonly error: AppError }) => (
  <section aria-live="assertive" className="app-error-notice" role="alert">
    <h2>FigOps hit a recoverable UI error.</h2>
    <p>{error.message}</p>
    <p className="muted">Reference: {error.correlationId}</p>
  </section>
);

export const AppErrorLiveRegion = () => {
  const [error, setError] = useState<AppError | null>(null);

  useEffect(() => {
    const handleAppError = (event: Event) => {
      const detail = (event as CustomEvent<AppErrorEventDetail>).detail;
      if (!detail?.error) {
        return;
      }

      setError(deserializeAppError(detail.error));
    };

    window.addEventListener(FIGOPS_APP_ERROR_EVENT, handleAppError);
    return () => window.removeEventListener(FIGOPS_APP_ERROR_EVENT, handleAppError);
  }, []);

  if (!error) {
    return null;
  }

  return <AppErrorNotice error={error} />;
};
