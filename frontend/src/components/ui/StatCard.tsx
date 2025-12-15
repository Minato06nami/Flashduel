import { type ReactNode } from 'react';

interface StatCardProps {
  /**
   * Icon to display
   */
  icon: ReactNode;

  /**
   * Label text
   */
  label: string;

  /**
   * Value to display (can be string or number)
   */
  value: string | number;

  /**
   * Color theme for the card
   * @default 'cyan'
   */
  color?: 'cyan' | 'green' | 'purple' | 'yellow' | 'orange' | 'red' | 'gray';

  /**
   * Additional CSS classes
   */
  className?: string;

  /**
   * Whether to highlight the card (stronger background)
   */
  highlighted?: boolean;
}

/**
 * StatCard - Reusable statistic display card
 *
 * Provides consistent styling for displaying stats with icon, value, and label.
 * Supports multiple color themes and highlighted states.
 *
 * @example
 * ```tsx
 * <StatCard
 *   icon={<Trophy size={24} />}
 *   label="Total Wins"
 *   value={42}
 *   color="green"
 * />
 * ```
 */
export function StatCard({
  icon,
  label,
  value,
  color = 'cyan',
  className = '',
  highlighted = false,
}: StatCardProps) {
  const colorClasses = {
    cyan: {
      border: 'border-cyan-500/20',
      iconBg: 'bg-cyan-500/20',
      iconText: 'text-cyan-400',
      value: 'text-white',
      bg: highlighted ? 'bg-cyan-500/5' : 'bg-gray-900/50',
    },
    green: {
      border: 'border-green-500/20',
      iconBg: 'bg-green-500/20',
      iconText: 'text-green-400',
      value: 'text-green-400',
      bg: highlighted ? 'bg-green-500/5' : 'bg-gray-900/50',
    },
    purple: {
      border: 'border-purple-500/20',
      iconBg: 'bg-purple-500/20',
      iconText: 'text-purple-400',
      value: 'text-purple-400',
      bg: highlighted ? 'bg-purple-500/5' : 'bg-gray-900/50',
    },
    yellow: {
      border: 'border-yellow-500/20',
      iconBg: 'bg-yellow-500/20',
      iconText: 'text-yellow-400',
      value: 'text-yellow-400',
      bg: highlighted ? 'bg-yellow-500/5' : 'bg-gray-900/50',
    },
    orange: {
      border: 'border-orange-500/20',
      iconBg: 'bg-orange-500/20',
      iconText: 'text-orange-400',
      value: 'text-orange-400',
      bg: highlighted ? 'bg-orange-500/5' : 'bg-gray-900/50',
    },
    red: {
      border: 'border-red-500/20',
      iconBg: 'bg-red-500/20',
      iconText: 'text-red-400',
      value: 'text-red-400',
      bg: highlighted ? 'bg-red-500/5' : 'bg-gray-900/50',
    },
    gray: {
      border: 'border-gray-500/20',
      iconBg: 'bg-gray-500/20',
      iconText: 'text-gray-400',
      value: 'text-gray-400',
      bg: highlighted ? 'bg-gray-500/5' : 'bg-gray-900/50',
    },
  };

  const colors = colorClasses[color];

  return (
    <div className={`${colors.bg} border ${colors.border} rounded-lg p-6 text-center transition-all hover:scale-105 ${className}`}>
      {/* Icon Circle */}
      <div className="flex justify-center mb-3">
        <div className={`w-12 h-12 rounded-full ${colors.iconBg} flex items-center justify-center`}>
          <div className={colors.iconText}>{icon}</div>
        </div>
      </div>

      {/* Value */}
      <div className={`text-3xl font-bold ${colors.value} mb-1`}>
        {value}
      </div>

      {/* Label */}
      <div className="text-sm text-gray-400">
        {label}
      </div>
    </div>
  );
}

/**
 * StatCardCompact - Compact variant without icon
 *
 * @example
 * ```tsx
 * <StatCardCompact label="Win Rate" value="75%" color="green" />
 * ```
 */
export function StatCardCompact({
  label,
  value,
  color = 'cyan',
  className = '',
}: Omit<StatCardProps, 'icon' | 'highlighted'>) {
  const colorClasses = {
    cyan: { border: 'border-cyan-500/20', value: 'text-cyan-400', bg: 'bg-gray-900/50' },
    green: { border: 'border-green-500/20', value: 'text-green-400', bg: 'bg-gray-900/50' },
    purple: { border: 'border-purple-500/20', value: 'text-purple-400', bg: 'bg-gray-900/50' },
    yellow: { border: 'border-yellow-500/20', value: 'text-yellow-400', bg: 'bg-gray-900/50' },
    orange: { border: 'border-orange-500/20', value: 'text-orange-400', bg: 'bg-gray-900/50' },
    red: { border: 'border-red-500/20', value: 'text-red-400', bg: 'bg-gray-900/50' },
    gray: { border: 'border-gray-500/20', value: 'text-gray-400', bg: 'bg-gray-900/50' },
  };

  const colors = colorClasses[color];

  return (
    <div className={`${colors.bg} border ${colors.border} rounded-lg p-4 text-center ${className}`}>
      <div className={`text-2xl font-bold ${colors.value} mb-1`}>
        {value}
      </div>
      <div className="text-xs text-gray-400">
        {label}
      </div>
    </div>
  );
}
