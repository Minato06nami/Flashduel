/**
 * Wallet Error Boundary
 *
 * React Error Boundary specifically for catching and handling wallet-related errors.
 * Provides graceful fallback UI when wallet operations fail catastrophically.
 *
 * FEATURES:
 * - Catches errors in wallet components
 * - Provides user-friendly error messages
 * - Allows recovery without full page reload
 * - Logs errors for debugging
 */

import React, { Component, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

export class WalletErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[WalletErrorBoundary] Caught error:', error, errorInfo);

    this.setState({
      error,
      errorInfo,
    });

    // Log to error reporting service if available
    if (typeof window !== 'undefined' && (window as any).errorReporter) {
      (window as any).errorReporter.log({
        error,
        errorInfo,
        context: 'WalletErrorBoundary',
      });
    }
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
  };

  render() {
    if (this.state.hasError) {
      // Custom fallback if provided
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // Default error UI
      return (
        <div className="min-h-[400px] flex items-center justify-center p-4">
          <div className="max-w-md w-full space-y-4">
            {/* Error Icon */}
            <div className="flex justify-center">
              <div className="
                w-16 h-16 rounded-sm
                bg-gradient-to-br from-fire-700/20 to-fire-900/10
                border-2 border-fire-700
                flex items-center justify-center
                animate-pulse
              ">
                <AlertCircle size={32} strokeWidth={2.5} className="text-fire-600" />
              </div>
            </div>

            {/* Error Message */}
            <div className="text-center">
              <h2 className="text-2xl font-black text-fire-600 uppercase tracking-wider heading-combat mb-2">
                Wallet Error
              </h2>
              <p className="text-ice-700 font-bold text-sm">
                Something went wrong with the wallet integration.
              </p>
            </div>

            {/* Error Details */}
            <div className="
              p-4 rounded-sm
              bg-combat-charcoal border border-fire-800/30
            ">
              <div className="text-xs text-fire-600 font-bold mb-2">
                Error Details:
              </div>
              <div className="text-xs text-ice-700 font-mono break-words">
                {this.state.error?.message || 'Unknown error occurred'}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                onClick={this.handleReset}
                className="
                  flex-1 flex items-center justify-center gap-2
                  px-4 py-3 rounded-sm
                  bg-gradient-to-r from-ice-600 to-ice-700
                  hover:from-ice-500 hover:to-ice-600
                  text-black font-black text-sm uppercase tracking-wider
                  transition-all transform hover:scale-105
                  shadow-lg
                "
              >
                <RefreshCw size={16} strokeWidth={2.5} />
                <span>Try Again</span>
              </button>

              <button
                onClick={() => window.location.reload()}
                className="
                  flex-1 flex items-center justify-center gap-2
                  px-4 py-3 rounded-sm
                  bg-combat-steel/30 border-2 border-ice-900/30
                  text-ice-700 hover:text-ice-600
                  hover:border-ice-800/50 hover:bg-combat-steel/50
                  font-black text-sm uppercase tracking-wider
                  transition-all
                "
              >
                <span>Reload Page</span>
              </button>
            </div>

            {/* Help Text */}
            <div className="text-center">
              <p className="text-[10px] text-ice-900 uppercase tracking-wider font-bold">
                If the issue persists, try disconnecting and reconnecting your wallet
              </p>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
