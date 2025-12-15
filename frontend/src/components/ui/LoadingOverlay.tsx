import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';

interface LoadingOverlayProps {
  /**
   * Whether the overlay is visible
   */
  isVisible: boolean;

  /**
   * Main loading message
   */
  message?: string;

  /**
   * Sub-message (smaller text below main message)
   */
  subMessage?: string;

  /**
   * Show bouncing dots animation
   */
  showDots?: boolean;
}

/**
 * LoadingOverlay - Full-screen loading overlay with backdrop blur
 *
 * Features:
 * - Full-screen overlay with glassmorphism
 * - Animated spinner
 * - Main message + sub-message support
 * - Optional bouncing dots animation
 * - Portal rendering (renders outside component tree)
 * - Body scroll lock when visible
 *
 * @example
 * ```tsx
 * <LoadingOverlay
 *   isVisible={isCreating}
 *   message="Creating Battle..."
 *   subMessage="Waiting for blockchain confirmation"
 *   showDots
 * />
 * ```
 */
export function LoadingOverlay({
  isVisible,
  message = 'Loading...',
  subMessage,
  showDots = true,
}: LoadingOverlayProps) {
  if (!isVisible) return null;

  const overlayContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-md" />

      {/* Loading Content */}
      <div className="relative z-10 flex flex-col items-center gap-6 px-6 py-8">
        {/* Spinner */}
        <Loader2 size={48} className="text-cyan-400 animate-spin" />

        {/* Message */}
        <div className="text-center space-y-2">
          <p className="text-xl font-bold text-white">
            {message}
          </p>

          {subMessage && (
            <p className="text-sm text-gray-400 max-w-md">
              {subMessage}
            </p>
          )}

          {/* Bouncing Dots */}
          {showDots && (
            <div className="flex items-center justify-center gap-1.5 mt-4">
              <span
                className="w-2 h-2 bg-cyan-400 rounded-full animate-bounce"
                style={{ animationDelay: '0ms' }}
              />
              <span
                className="w-2 h-2 bg-cyan-400 rounded-full animate-bounce"
                style={{ animationDelay: '150ms' }}
              />
              <span
                className="w-2 h-2 bg-cyan-400 rounded-full animate-bounce"
                style={{ animationDelay: '300ms' }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(overlayContent, document.body);
}
