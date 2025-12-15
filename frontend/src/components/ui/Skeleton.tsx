import { type CSSProperties } from 'react';

interface SkeletonProps {
  /**
   * Width of the skeleton (CSS value)
   * @example "100px", "50%", "100%"
   */
  width?: string | number;

  /**
   * Height of the skeleton (CSS value)
   * @example "20px", "100%"
   */
  height?: string | number;

  /**
   * Shape variant
   */
  variant?: 'rectangle' | 'circle' | 'text';

  /**
   * Additional CSS classes
   */
  className?: string;
}

/**
 * Skeleton - Animated loading placeholder component
 *
 * Provides visual feedback while content is loading.
 * Follows accessibility best practices with reduced-motion support.
 *
 * @example
 * ```tsx
 * <Skeleton width="100px" height="20px" />
 * <Skeleton variant="circle" width="48px" height="48px" />
 * <Skeleton variant="text" width="200px" />
 * ```
 */
export function Skeleton({
  width = '100%',
  height = '1rem',
  variant = 'rectangle',
  className = '',
}: SkeletonProps) {
  const style: CSSProperties = {
    width: typeof width === 'number' ? `${width}px` : width,
    height: typeof height === 'number' ? `${height}px` : height,
  };

  const baseClasses = 'bg-gray-800 animate-pulse';

  const variantClasses = {
    rectangle: 'rounded',
    circle: 'rounded-full',
    text: 'rounded h-4',
  };

  return (
    <div
      className={`${baseClasses} ${variantClasses[variant]} ${className}`}
      style={style}
      role="status"
      aria-label="Loading..."
    >
      <span className="sr-only">Loading...</span>
    </div>
  );
}

/**
 * SkeletonGroup - Wrapper for multiple skeletons with consistent spacing
 *
 * @example
 * ```tsx
 * <SkeletonGroup>
 *   <Skeleton width="200px" />
 *   <Skeleton width="150px" />
 * </SkeletonGroup>
 * ```
 */
export function SkeletonGroup({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`space-y-3 ${className}`} role="status" aria-label="Loading content...">
      {children}
    </div>
  );
}
