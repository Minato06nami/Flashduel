import type { ReactNode } from 'react';

export type StatusType = 'live' | 'pending' | 'error' | 'idle' | 'success' | 'warning';

interface StatusBadgeProps {
  /**
   * Status type determines color and animation
   */
  status: StatusType;

  /**
   * Optional label text
   */
  label?: string;

  /**
   * Show ping animation (default: true for live/pending)
   */
  showPing?: boolean;

  /**
   * Custom icon
   */
  icon?: ReactNode;

  /**
   * Additional className
   */
  className?: string;
}

/**
 * StatusBadge - Compact status indicator with ping animation
 *
 * Features:
 * - Color-coded status types
 * - Animated ping for active states
 * - Optional label text
 * - Compact rounded design
 * - Accessible with proper ARIA attributes
 *
 * @example
 * ```tsx
 * <StatusBadge status="live" label="Online" />
 * <StatusBadge status="error" label="Failed" />
 * ```
 */
export function StatusBadge({
  status,
  label,
  showPing,
  icon,
  className = '',
}: StatusBadgeProps) {
  // Determine if ping should show (default true for live/pending)
  const shouldPing = showPing ?? (status === 'live' || status === 'pending');

  const statusConfig: Record<StatusType, { color: string; bgColor: string; label: string }> = {
    live: {
      color: 'bg-green-500',
      bgColor: 'bg-green-500/20',
      label: 'Live',
    },
    pending: {
      color: 'bg-yellow-500',
      bgColor: 'bg-yellow-500/20',
      label: 'Pending',
    },
    error: {
      color: 'bg-red-500',
      bgColor: 'bg-red-500/20',
      label: 'Error',
    },
    idle: {
      color: 'bg-gray-500',
      bgColor: 'bg-gray-500/20',
      label: 'Idle',
    },
    success: {
      color: 'bg-cyan-500',
      bgColor: 'bg-cyan-500/20',
      label: 'Success',
    },
    warning: {
      color: 'bg-orange-500',
      bgColor: 'bg-orange-500/20',
      label: 'Warning',
    },
  };

  const config = statusConfig[status];
  const displayLabel = label || config.label;

  return (
    <span
      className={`
        inline-flex items-center gap-2 px-3 py-1.5 rounded-full
        ${config.bgColor}
        border border-${status === 'live' ? 'green' : status === 'error' ? 'red' : status === 'pending' ? 'yellow' : status === 'warning' ? 'orange' : status === 'success' ? 'cyan' : 'gray'}-500/30
        ${className}
      `}
      role="status"
      aria-label={`Status: ${displayLabel}`}
    >
      {/* Status Dot with Ping Animation */}
      <span className="relative flex h-3 w-3">
        {shouldPing && (
          <span
            className={`
              absolute inline-flex h-full w-full rounded-full
              ${config.color} opacity-75 animate-ping
            `}
          />
        )}
        <span
          className={`
            relative inline-flex rounded-full h-3 w-3
            ${config.color}
          `}
        />
      </span>

      {/* Icon (if provided) */}
      {icon && <span className="flex-shrink-0">{icon}</span>}

      {/* Label */}
      {displayLabel && (
        <span className="text-sm font-semibold text-gray-200">
          {displayLabel}
        </span>
      )}
    </span>
  );
}
