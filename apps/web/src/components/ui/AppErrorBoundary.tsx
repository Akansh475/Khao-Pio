import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertBanner, Button, Card, Container } from './index';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.'
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.MODE !== 'test') {
      console.error('[SquadChoice UI Boundary]', error, info.componentStack);
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <section style={{ paddingBlock: 'var(--space-12)' }}>
          <Container narrow>
            <Card elevated style={{ gap: 'var(--space-4)' }}>
              <AlertBanner tone="error" title="Something went wrong">
                {this.state.message}
              </AlertBanner>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                <Button type="button" variant="primary" size="sm" onClick={this.handleReset}>
                  Try Again
                </Button>
                <Button to="/" variant="secondary" size="sm" onClick={this.handleReset}>
                  Return to Overview
                </Button>
              </div>
            </Card>
          </Container>
        </section>
      );
    }

    return this.props.children;
  }
}
