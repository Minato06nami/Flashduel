import { useEffect, useCallback, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton } from './Button';

export type ModalSize = 'sm' | 'md' | 'lg';

interface ModalProps {
  /**
   * Whether the modal is open
   */
  isOpen: boolean;

  /**
   * Callback fired when the modal should close
   */
  onClose: () => void;

  /**
   * Modal title
   */
  title?: string;

  /**
   * Modal size variant
   */
  size?: ModalSize;

  /**
   * Whether to show the close button
   */
  showClose?: boolean;

  /**
   * Whether clicking the backdrop should close the modal
   */
  closeOnBackdropClick?: boolean;

  /**
   * Whether pressing ESC should close the modal
   */
  closeOnEscape?: boolean;

  /**
   * Modal content
   */
  children: ReactNode;

  /**
   * Additional className for the modal content
   */
  className?: string;
}

/**
 * Modal - Production-grade modal dialog with portal rendering
 *
 * Features:
 * - React Portal rendering (renders outside component tree)
 * - Body scroll lock when open
 * - Backdrop blur with glassmorphism
 * - ESC key and backdrop click to close
 * - Smooth fade-in/zoom-in animations
 * - Full accessibility (ARIA roles, keyboard navigation)
 * - Mobile responsive
 *
 * @example
 * ```tsx
 * <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Settings">
 *   <div>Modal content</div>
 * </Modal>
 * ```
 */
export function Modal({
  isOpen,
  onClose,
  title,
  size = 'md',
  showClose = true,
  closeOnBackdropClick = true,
  closeOnEscape = true,
  children,
  className = '',
}: ModalProps) {
  // Handle ESC key press
  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (closeOnEscape && event.key === 'Escape') {
        onClose();
      }
    },
    [closeOnEscape, onClose]
  );

  // Handle backdrop click
  const handleBackdropClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (closeOnBackdropClick && event.target === event.currentTarget) {
        onClose();
      }
    },
    [closeOnBackdropClick, onClose]
  );

  // Lock body scroll when modal is open
  useEffect(() => {
    if (!isOpen) return;

    const originalStyle = window.getComputedStyle(document.body).overflow;
    document.body.style.overflow = 'hidden';

    // Add ESC key listener
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalStyle;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, handleKeyDown]);

  if (!isOpen) return null;

  const sizeClasses: Record<ModalSize, string> = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? 'modal-title' : undefined}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Modal Panel */}
      <div
        className={`
          relative w-full ${sizeClasses[size]}
          glass-dark border border-cyan-500/30 rounded-lg
          shadow-2xl glow-cyan
          animate-zoom-in
          ${className}
        `}
      >
        {/* Header */}
        {(title || showClose) && (
          <div className="flex items-center justify-between px-6 py-4 border-b border-cyan-500/20">
            {title && (
              <h2
                id="modal-title"
                className="text-xl font-bold text-cyan-400"
              >
                {title}
              </h2>
            )}
            {showClose && (
              <IconButton
                variant="ghost"
                size="sm"
                onClick={onClose}
                aria-label="Close modal"
              >
                <X size={20} />
              </IconButton>
            )}
          </div>
        )}

        {/* Content */}
        <div className="px-6 py-4">
          {children}
        </div>
      </div>
    </div>
  );

  // Render modal into a portal
  return createPortal(modalContent, document.body);
}
