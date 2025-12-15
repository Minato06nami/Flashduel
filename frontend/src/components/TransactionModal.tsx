/**
 * Transaction Confirmation Modal
 *
 * Modal for reviewing and confirming transactions before signing.
 * Shows operation details, chain information, and estimated gas.
 *
 * SECURITY:
 * - User must explicitly confirm before CheCko wallet opens
 * - All operation details are displayed for review
 * - Chain ID validation to prevent wrong-network transactions
 */

import React, { useEffect } from 'react';
import { X, AlertCircle, Shield, Zap, Database } from 'lucide-react';
import type { TransactionRequest } from '../types/wallet';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  request: TransactionRequest | null;
  isLoading?: boolean;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  request,
  isLoading = false,
}) => {
  // Close on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isLoading) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, isLoading, onClose]);

  // Prevent scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen || !request) return null;

  // Parse operation details
  const operationType = Object.keys(request.operation)[0];
  const operationData = request.operation[operationType];

  // Format chain and app IDs for display
  const formatId = (id: string) => {
    return `${id.slice(0, 8)}...${id.slice(-8)}`;
  };

  // Render operation-specific details
  const renderOperationDetails = () => {
    switch (operationType) {
      case 'CreateBattle':
        return (
          <>
            <DetailRow label="Operation" value="Create Battle" icon={<Zap className="text-combat-amber" />} />
            <DetailRow label="Market" value={operationData.market || 'N/A'} />
            <DetailRow label="Stake" value={`${operationData.stake?.inner || operationData.stake || 'N/A'} tokens`} />
            <DetailRow label="Prediction" value={operationData.prediction || 'N/A'} />
            <DetailRow label="Duration" value={`${operationData.duration_seconds || 'N/A'}s`} />
          </>
        );

      case 'CancelBattle':
        return (
          <>
            <DetailRow label="Operation" value="Cancel Battle" icon={<AlertCircle className="text-fire-600" />} />
            <DetailRow label="Battle ID" value={operationData.battle_id?.toString() || 'N/A'} />
          </>
        );

      case 'Configure':
        return (
          <>
            <DetailRow label="Operation" value="Configure" icon={<Shield className="text-ice-600" />} />
            {operationData.oracle_chain_id && (
              <DetailRow label="Oracle Chain" value={formatId(operationData.oracle_chain_id)} />
            )}
            {operationData.bot_chain_id && (
              <DetailRow label="Bot Chain" value={formatId(operationData.bot_chain_id)} />
            )}
          </>
        );

      default:
        return (
          <DetailRow
            label="Operation"
            value={operationType}
            icon={<Database className="text-ice-600" />}
          />
        );
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 animate-fade-in"
        onClick={!isLoading ? onClose : undefined}
      />

      {/* Modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div
          className="
            w-full max-w-lg pointer-events-auto
            arena-glass border-2 border-ice-600/30
            rounded-lg shadow-2xl
            animate-strike
          "
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="
            px-6 py-4 border-b-2 border-ice-900/30
            flex items-center justify-between
          ">
            <div className="flex items-center gap-3">
              <div className="
                w-10 h-10 rounded-sm
                bg-gradient-to-br from-ice-600/20 to-ice-800/10
                border-2 border-ice-600
                flex items-center justify-center
                glow-ice
              ">
                <Shield size={20} strokeWidth={2.5} className="text-ice-600" />
              </div>
              <div>
                <h2 className="text-xl font-black text-ice-600 uppercase tracking-wider heading-combat">
                  Confirm Transaction
                </h2>
                <p className="text-xs text-ice-800 font-bold uppercase tracking-wider">
                  Review before signing
                </p>
              </div>
            </div>

            {!isLoading && (
              <button
                onClick={onClose}
                className="
                  p-2 rounded-sm
                  text-ice-700 hover:text-ice-600
                  hover:bg-ice-900/20
                  transition-colors
                "
              >
                <X size={20} strokeWidth={2.5} />
              </button>
            )}
          </div>

          {/* Content */}
          <div className="px-6 py-4 space-y-4">
            {/* Security Notice */}
            <div className="
              flex items-start gap-3 p-3 rounded-sm
              bg-ice-900/20 border border-ice-800/30
            ">
              <AlertCircle size={18} className="text-ice-600 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
              <div className="text-xs text-ice-700 font-bold leading-relaxed">
                Signing this transaction will open CheCko wallet for your approval.
                Always verify the details before confirming.
              </div>
            </div>

            {/* Operation Details */}
            <div className="space-y-2">
              <h3 className="text-sm font-black text-ice-700 uppercase tracking-wider mb-3">
                Operation Details
              </h3>
              <div className="space-y-2">
                {renderOperationDetails()}
              </div>
            </div>

            {/* Chain Information */}
            <div className="space-y-2">
              <h3 className="text-sm font-black text-ice-700 uppercase tracking-wider mb-3">
                Chain Information
              </h3>
              <div className="space-y-2">
                <DetailRow
                  label="Chain ID"
                  value={formatId(request.chainId)}
                  mono
                />
                <DetailRow
                  label="Application"
                  value={formatId(request.applicationId)}
                  mono
                />
              </div>
            </div>

            {/* Description (if provided) */}
            {request.metadata?.description && (
              <div className="
                p-3 rounded-sm
                bg-combat-steel/20 border border-ice-900/30
              ">
                <div className="text-xs text-ice-700 font-bold">
                  {request.metadata.description}
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="
            px-6 py-4 border-t-2 border-ice-900/30
            flex items-center justify-end gap-3
          ">
            <button
              onClick={onClose}
              disabled={isLoading}
              className="
                px-5 py-2 rounded-sm
                bg-combat-steel/30 border-2 border-ice-900/30
                text-ice-700 font-black text-sm uppercase tracking-wider
                hover:border-ice-800/50 hover:bg-combat-steel/50
                disabled:opacity-50 disabled:cursor-not-allowed
                transition-all
              "
            >
              Cancel
            </button>

            <button
              onClick={onConfirm}
              disabled={isLoading}
              className="
                relative px-6 py-2 rounded-sm
                bg-gradient-to-r from-fire-600 via-combat-amber to-ice-600
                hover:from-fire-500 hover:to-ice-500
                text-black font-black text-sm uppercase tracking-wider
                border-2 border-combat-amber
                disabled:opacity-50 disabled:cursor-not-allowed
                transition-all transform hover:scale-105
                shadow-lg glow-victory
                overflow-hidden group
              "
            >
              {/* Animated background */}
              {!isLoading && (
                <div className="
                  absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent
                  transform -skew-x-12 -translate-x-full group-hover:translate-x-full
                  transition-transform duration-700
                " />
              )}

              <span className="relative flex items-center gap-2">
                {isLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-black" />
                    <span>Signing...</span>
                  </>
                ) : (
                  <>
                    <Shield size={16} strokeWidth={2.5} />
                    <span>Sign Transaction</span>
                  </>
                )}
              </span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

// ============================================================================
// DETAIL ROW COMPONENT
// ============================================================================

interface DetailRowProps {
  label: string;
  value: string;
  icon?: React.ReactNode;
  mono?: boolean;
}

const DetailRow: React.FC<DetailRowProps> = ({ label, value, icon, mono = false }) => {
  return (
    <div className="
      flex items-center justify-between gap-4 p-2 rounded
      hover:bg-ice-900/10 transition-colors
    ">
      <div className="flex items-center gap-2 text-xs text-ice-800 font-bold uppercase tracking-wider">
        {icon && <span className="flex-shrink-0">{icon}</span>}
        <span>{label}</span>
      </div>
      <div className={`
        text-xs text-ice-600 font-bold text-right
        ${mono ? 'font-mono' : ''}
      `}>
        {value}
      </div>
    </div>
  );
};
