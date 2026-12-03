import * as React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './button';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-12 max-w-lg rounded-xl border border-border bg-card p-6 text-center">
          <AlertTriangle className="mx-auto mb-3 h-6 w-6 text-amber-600" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-foreground">
            Something went wrong
          </h2>
          <p className="mt-1 text-xs text-muted-foreground break-words">{this.state.message}</p>
          <Button
            size="sm"
            className="mt-4"
            onClick={() => this.setState({ hasError: false, message: '' })}
          >
            Retry
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
