import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

/**
 * ErrorBoundary - Production-ready error boundary component
 * Catches React component errors and displays a user-friendly fallback UI
 * Includes error details in development mode for debugging
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // Log error to console for debugging
    console.error('ErrorBoundary caught an error:', error, errorInfo);

    this.setState({
      error,
      errorInfo,
    });

    // In production, you would send this to an error reporting service
    // Example: Sentry.captureException(error, { extra: errorInfo });
  }

  handleReset = (): void => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      const isDevelopment = import.meta.env.DEV;

      return (
        <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
          <div className="max-w-2xl w-full">
            <div className="bg-red-950/20 border border-red-500/30 rounded-lg p-8">
              {/* Error Icon */}
              <div className="flex justify-center mb-6">
                <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center">
                  <AlertCircle size={32} className="text-red-400" />
                </div>
              </div>

              {/* Error Title */}
              <h1 className="text-3xl font-bold text-red-400 text-center mb-4">
                Something Went Wrong
              </h1>

              {/* User-Friendly Message */}
              <p className="text-gray-300 text-center mb-6">
                We encountered an unexpected error. This has been logged and our team will investigate.
                Please try refreshing the page or contact support if the problem persists.
              </p>

              {/* Development Mode Error Details */}
              {isDevelopment && this.state.error && (
                <div className="mb-6">
                  <details className="bg-black/50 rounded p-4">
                    <summary className="text-sm font-semibold text-red-400 cursor-pointer hover:text-red-300 mb-2">
                      Error Details (Development Mode Only)
                    </summary>
                    <div className="mt-4 space-y-3">
                      <div>
                        <div className="text-xs font-semibold text-gray-400 mb-1">Error Message:</div>
                        <pre className="bg-black/70 p-3 rounded text-red-300 text-xs overflow-x-auto">
                          {this.state.error.toString()}
                        </pre>
                      </div>
                      {this.state.errorInfo && (
                        <div>
                          <div className="text-xs font-semibold text-gray-400 mb-1">Component Stack:</div>
                          <pre className="bg-black/70 p-3 rounded text-gray-400 text-xs overflow-x-auto max-h-64">
                            {this.state.errorInfo.componentStack}
                          </pre>
                        </div>
                      )}
                    </div>
                  </details>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  onClick={() => window.location.reload()}
                  className="flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-black font-bold rounded-lg transition-all transform hover:scale-105"
                >
                  <RefreshCw size={18} />
                  Reload Page
                </button>
                <button
                  onClick={this.handleReset}
                  className="px-6 py-3 bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold rounded-lg transition-all"
                >
                  Try Again
                </button>
              </div>

              {/* Support Information */}
              <div className="mt-6 pt-6 border-t border-red-500/20">
                <p className="text-xs text-gray-500 text-center">
                  If this issue persists, please report it on our{' '}
                  <a
                    href="https://github.com/your-repo/issues"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-400 hover:text-cyan-300 underline"
                  >
                    GitHub Issues
                  </a>
                  {' '}page.
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
