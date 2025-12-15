import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { AlertTriangle, CheckCircle, AlertCircle } from 'lucide-react';

export type ConfirmationType = 'warning' | 'danger' | 'success' | 'info';

interface ConfirmationModalProps {
  /**
   * Whether the modal is open
   */
  isOpen: boolean;

  /**
   * Callback fired when the modal closes
   */
  onClose: () => void;

  /**
   * Callback fired when user confirms
   */
  onConfirm: () => void | Promise<void>;

  /**
   * Confirmation type (determines icon and colors)
   */
  type?: ConfirmationType;

  /**
   * Modal title
   */
  title: string;

  /**
   * Confirmation message
   */
  message: string;

  /**
   * Confirm button text
   */
  confirmText?: string;

  /**
   * Cancel button text
   */
  cancelText?: string;

  /**
   * Loading state (disable buttons)
   */
  isLoading?: boolean;
}

/**
 * ConfirmationModal - Reusable confirmation dialog
 *
 * Features:
 * - Multiple types: warning, danger, success, info
 * - Icon + title + message layout
 * - Cancel/Confirm buttons with loading state
 * - Async confirm handler support
 * - Accessible keyboard navigation
 *
 * @example
 * ```tsx
 * <ConfirmationModal
 *   isOpen={showConfirm}
 *   onClose={() => setShowConfirm(false)}
 *   onConfirm={handleDelete}
 *   type="danger"
 *   title="Cancel Battle?"
 *   message="This action cannot be undone."
 *   confirmText="Yes, Cancel Battle"
 * />
 * ```
 */
export function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  type = 'warning',
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isLoading = false,
}: ConfirmationModalProps) {
  const handleConfirm = async () => {
    try {
      await onConfirm();
    } catch (error) {
      console.error('Confirmation action failed:', error);
    }
  };

  const typeConfig: Record<ConfirmationType, {
    icon: typeof AlertTriangle;
    iconColor: string;
    iconBg: string;
    confirmVariant: 'primary' | 'danger';
  }> = {
    warning: {
      icon: AlertTriangle,
      iconColor: 'text-yellow-500',
      iconBg: 'bg-yellow-500/20',
      confirmVariant: 'primary',
    },
    danger: {
      icon: AlertCircle,
      iconColor: 'text-red-500',
      iconBg: 'bg-red-500/20',
      confirmVariant: 'danger',
    },
    success: {
      icon: CheckCircle,
      iconColor: 'text-green-500',
      iconBg: 'bg-green-500/20',
      confirmVariant: 'primary',
    },
    info: {
      icon: AlertCircle,
      iconColor: 'text-cyan-500',
      iconBg: 'bg-cyan-500/20',
      confirmVariant: 'primary',
    },
  };

  const config = typeConfig[type];
  const Icon = config.icon;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      closeOnBackdropClick={!isLoading}
      closeOnEscape={!isLoading}
      showClose={false}
    >
      <div className="space-y-4">
        {/* Icon */}
        <div className="flex justify-center">
          <div className={`p-3 rounded-full ${config.iconBg}`}>
            <Icon size={32} className={config.iconColor} />
          </div>
        </div>

        {/* Title */}
        <div className="text-center">
          <h3 className="text-xl font-bold text-white mb-2">
            {title}
          </h3>
          <p className="text-gray-400 text-sm">
            {message}
          </p>
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          <Button
            variant="secondary"
            fullWidth
            onClick={onClose}
            disabled={isLoading}
          >
            {cancelText}
          </Button>
          <Button
            variant={config.confirmVariant}
            fullWidth
            onClick={handleConfirm}
            loading={isLoading}
            disabled={isLoading}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
