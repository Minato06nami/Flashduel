/**
 * Wallet Address Display Component
 *
 * Displays wallet address with copy-to-clipboard functionality.
 * Includes combat-themed styling and user feedback.
 */

import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import toast from 'react-hot-toast';

interface WalletAddressProps {
  address: string;
  className?: string;
  showCopy?: boolean;
}

export const WalletAddress: React.FC<WalletAddressProps> = ({
  address,
  className = '',
  showCopy = true,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      toast.success('Address copied to clipboard!', {
        icon: '📋',
        duration: 2000,
      });

      // Reset copied state after 2 seconds
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy address:', err);
      toast.error('Failed to copy address');
    }
  };

  // Format address for display (truncated middle)
  const formatAddress = (addr: string) => {
    if (addr.length <= 16) return addr;
    return `${addr.slice(0, 8)}...${addr.slice(-8)}`;
  };

  return (
    <div
      className={`
        flex items-center gap-2 px-3 py-2 rounded-sm
        bg-combat-steel/30 border border-ice-800/30
        font-mono text-xs text-ice-600
        ${className}
      `}
    >
      {/* Address text */}
      <span className="flex-1 truncate" title={address}>
        {formatAddress(address)}
      </span>

      {/* Copy button */}
      {showCopy && (
        <button
          onClick={handleCopy}
          className="
            flex-shrink-0 p-1 rounded
            text-ice-700 hover:text-ice-600
            hover:bg-ice-900/20
            transition-colors
            group
          "
          title="Copy address"
        >
          {copied ? (
            <Check size={14} strokeWidth={2.5} className="text-combat-amber" />
          ) : (
            <Copy size={14} strokeWidth={2.5} />
          )}
        </button>
      )}
    </div>
  );
};
