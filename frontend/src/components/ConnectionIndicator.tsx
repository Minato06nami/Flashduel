/**
 * Connection Indicator Component
 *
 * Shows WebSocket connection status with visual feedback.
 * Features:
 * - Real-time connection state display
 * - Animated status indicators
 * - Color-coded states (green=connected, yellow=connecting, red=disconnected)
 * - Subscription count in dev mode
 * - Combat theme styling
 */

import { useState, useEffect } from 'react';
import { Wifi, WifiOff, Loader2 } from 'lucide-react';
import { useSubscription } from '../contexts/SubscriptionContext';
import type { ConnectionState } from '../lib/subscriptions/schemas';

interface ConnectionIndicatorProps {
  /**
   * Show detailed connection info (subscription count, etc.)
   */
  detailed?: boolean;

  /**
   * Compact mode (smaller size)
   */
  compact?: boolean;

  /**
   * Custom class name
   */
  className?: string;
}

/**
 * Visual indicator for WebSocket connection status
 */
export function ConnectionIndicator({
  detailed = false,
  compact = false,
  className = '',
}: ConnectionIndicatorProps) {
  const {
    battleConnectionState,
    oracleConnectionState,
    battleManager,
    oracleManager,
  } = useSubscription();

  const [subscriptionCount, setSubscriptionCount] = useState(0);

  // Update subscription count
  useEffect(() => {
    const interval = setInterval(() => {
      const battleCount = battleManager?.getSubscriptionCount() ?? 0;
      const oracleCount = oracleManager?.getSubscriptionCount() ?? 0;
      setSubscriptionCount(battleCount + oracleCount);
    }, 1000);

    return () => clearInterval(interval);
  }, [battleManager, oracleManager]);

  // Determine overall connection state
  const getOverallState = (): ConnectionState => {
    // If any connection is connected, consider overall as connected
    if (battleConnectionState === 'connected' || oracleConnectionState === 'connected') {
      return 'connected';
    }

    // If any connection is connecting/reconnecting
    if (
      battleConnectionState === 'connecting' ||
      battleConnectionState === 'reconnecting' ||
      oracleConnectionState === 'connecting' ||
      oracleConnectionState === 'reconnecting'
    ) {
      return 'reconnecting';
    }

    // If any connection failed
    if (battleConnectionState === 'failed' || oracleConnectionState === 'failed') {
      return 'failed';
    }

    return 'disconnected';
  };

  const overallState = getOverallState();

  // Get state configuration
  const getStateConfig = (state: ConnectionState) => {
    switch (state) {
      case 'connected':
        return {
          icon: <Wifi size={compact ? 14 : 16} strokeWidth={2.5} />,
          label: 'LIVE',
          color: 'text-ice-600',
          bgColor: 'bg-ice-600/20',
          borderColor: 'border-ice-600',
          pulse: true,
        };

      case 'connecting':
      case 'reconnecting':
        return {
          icon: <Loader2 size={compact ? 14 : 16} strokeWidth={2.5} className="animate-spin" />,
          label: state === 'reconnecting' ? 'RECONNECTING' : 'CONNECTING',
          color: 'text-combat-amber',
          bgColor: 'bg-combat-amber/20',
          borderColor: 'border-combat-amber',
          pulse: false,
        };

      case 'failed':
        return {
          icon: <WifiOff size={compact ? 14 : 16} strokeWidth={2.5} />,
          label: 'FAILED',
          color: 'text-fire-600',
          bgColor: 'bg-fire-600/20',
          borderColor: 'border-fire-600',
          pulse: false,
        };

      case 'disconnected':
      default:
        return {
          icon: <WifiOff size={compact ? 14 : 16} strokeWidth={2.5} />,
          label: 'OFFLINE',
          color: 'text-ice-900',
          bgColor: 'bg-ice-900/20',
          borderColor: 'border-ice-900',
          pulse: false,
        };
    }
  };

  const config = getStateConfig(overallState);

  if (compact) {
    return (
      <div
        className={`
          inline-flex items-center gap-1.5 px-2 py-1 rounded-sm
          ${config.bgColor} ${config.borderColor} border
          ${className}
        `}
        title={`WebSocket: ${config.label}${detailed ? ` (${subscriptionCount} subscriptions)` : ''}`}
      >
        <div className={`${config.color} ${config.pulse ? 'animate-pulse' : ''}`}>
          {config.icon}
        </div>
        <span className={`${config.color} text-[10px] font-black uppercase tracking-wider`}>
          {config.label}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`
        inline-flex items-center gap-2 px-3 py-2 rounded-sm
        ${config.bgColor} ${config.borderColor} border-2
        ${className}
      `}
    >
      {/* Status Icon */}
      <div className={`${config.color} ${config.pulse ? 'animate-pulse' : ''}`}>
        {config.icon}
      </div>

      {/* Status Text */}
      <div className="flex flex-col">
        <span className={`${config.color} text-xs font-black uppercase tracking-wider`}>
          {config.label}
        </span>

        {detailed && (
          <div className="flex items-center gap-3 mt-0.5">
            <span className="text-[9px] text-ice-800 font-bold uppercase">
              {subscriptionCount} active
            </span>

            {/* Chain connection details */}
            <div className="flex items-center gap-1.5">
              <StateIndicator
                state={battleConnectionState}
                label="Battle"
                compact
              />
              <StateIndicator
                state={oracleConnectionState}
                label="Oracle"
                compact
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Individual chain state indicator (for detailed view)
 */
function StateIndicator({
  state,
  label,
  compact = false,
}: {
  state: ConnectionState;
  label: string;
  compact?: boolean;
}) {
  const getColor = (state: ConnectionState): string => {
    switch (state) {
      case 'connected':
        return 'bg-ice-600';
      case 'connecting':
      case 'reconnecting':
        return 'bg-combat-amber';
      case 'failed':
        return 'bg-fire-600';
      default:
        return 'bg-ice-900';
    }
  };

  return (
    <div
      className="inline-flex items-center gap-1"
      title={`${label}: ${state}`}
    >
      <div
        className={`
          w-1.5 h-1.5 rounded-full
          ${getColor(state)}
          ${state === 'connected' ? 'animate-pulse' : ''}
        `}
      />
      {!compact && (
        <span className="text-[8px] text-ice-800 font-bold uppercase">
          {label}
        </span>
      )}
    </div>
  );
}

/**
 * Simple LIVE badge for UI elements
 */
export function LiveBadge({ className = '' }: { className?: string }) {
  const { isReady } = useSubscription();

  if (!isReady) {
    return null;
  }

  return (
    <div
      className={`
        inline-flex items-center gap-1.5 px-2 py-1 rounded-sm
        bg-ice-600/20 border border-ice-600
        ${className}
      `}
    >
      <div className="w-2 h-2 rounded-full bg-ice-600 animate-pulse" />
      <span className="text-ice-600 text-[10px] font-black uppercase tracking-wider">
        LIVE
      </span>
    </div>
  );
}
