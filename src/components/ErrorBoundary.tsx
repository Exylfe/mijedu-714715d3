import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  silentRetries: number;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, error: null, silentRetries: 0 };
  private retryTimer: number | null = null;

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);

    // Silent reconnection / retry once before showing the full-screen error.
    if (this.state.silentRetries < 1) {
      this.retryTimer = window.setTimeout(() => {
        this.setState((s) => ({
          hasError: false,
          error: null,
          silentRetries: s.silentRetries + 1,
        }));
      }, 800);
    }
  }

  public componentWillUnmount() {
    if (this.retryTimer) window.clearTimeout(this.retryTimer);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null, silentRetries: 0 });
  };

  public render() {
    if (this.state.hasError && this.state.silentRetries >= 1) {
      return (
        <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 text-center">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center mb-6">
            <span className="text-4xl">🔄</span>
          </div>
          <h1 className="text-xl font-bold text-foreground mb-2">Something went wrong</h1>
          <p className="text-muted-foreground text-sm mb-6 max-w-xs">
            Don't worry — your data is safe. Tap below to refresh.
          </p>
          <button
            onClick={this.handleRetry}
            className="px-6 py-3 rounded-full text-sm font-medium text-primary-foreground shadow-lg"
            style={{ background: 'var(--gradient-primary)' }}
          >
            Try Again
          </button>
          {this.state.error && (
            <p className="mt-4 text-xs text-muted-foreground/60 max-w-xs truncate">
              {this.state.error.message}
            </p>
          )}
        </div>
      );
    }

    // While silently retrying, render a minimal placeholder rather than the children
    // to avoid re-throwing the same error in a tight loop.
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
