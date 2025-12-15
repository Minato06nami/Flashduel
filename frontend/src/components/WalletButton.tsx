/**
 * Wallet Button Component
 *
 * Main wallet connection button with combat styling.
 * Displays connection status and wallet address when connected.
 *
 * FEATURES:
 * - Connect/disconnect functionality
 * - Loading states during connection
 * - Error display
 * - Wallet not installed detection
 * - Combat-themed aggressive styling
 */

import React, { useState } from 'react';
import { Wallet, Power, AlertCircle, Download, Loader2, ChevronDown } from 'lucide-react';
import { useWallet } from '../contexts/WalletContext';
import { WalletAddress } from './WalletAddress';

export const WalletButton: React.FC = () => {
  const {
    status,
    account,
    error,
    isConnected,
    isConnecting,
    connect,
    disconnect,
    isWalletInstalled,
  } = useWallet();

  const [showDropdown, setShowDropdown] = useState(false);

  // ============================================================================
  // WALLET NOT INSTALLED STATE
  // ============================================================================

  if (!isWalletInstalled()) {
    return (
      <div className="relative group">
        <button
          onClick={() => {
            window.open('https://linera.io/wallet', '_blank');
          }}
          className="
            flex items-center gap-2 px-4 py-2 rounded-sm
            bg-gradient-to-br from-fire-700 to-fire-900
            text-white font-black text-sm uppercase tracking-wider
            border-2 border-fire-600
            hover:from-fire-600 hover:to-fire-800
            transition-all transform hover:scale-105
            shadow-lg glow-fire
          "
        >
          <Download size={18} strokeWidth={2.5} />
          <span>Install CheCko</span>
        </button>

        {/* Tooltip */}
        <div className="
          absolute top-full mt-2 right-0 w-64 p-3 rounded-sm
          bg-combat-charcoal border-2 border-fire-700
          text-xs text-ice-700 font-bold
          opacity-0 group-hover:opacity-100
          pointer-events-none transition-opacity
          z-50 shadow-2xl
        ">
          CheCko wallet not detected. Install the browser extension to connect your wallet.
        </div>
      </div>
    );
  }

  // ============================================================================
  // ERROR STATE
  // ============================================================================

  if (error && status === 'error') {
    return (
      <div className="relative group">
        <button
          onClick={() => connect()}
          className="
            flex items-center gap-2 px-4 py-2 rounded-sm
            bg-gradient-to-br from-fire-900/50 to-fire-900/30
            text-fire-600 font-black text-sm uppercase tracking-wider
            border-2 border-fire-700
            hover:from-fire-900/70 hover:to-fire-900/50
            transition-all
          "
        >
          <AlertCircle size={18} strokeWidth={2.5} />
          <span>Error</span>
        </button>

        {/* Error Tooltip */}
        <div className="
          absolute top-full mt-2 right-0 w-64 p-3 rounded-sm
          bg-combat-charcoal border-2 border-fire-700
          text-xs text-fire-600 font-bold
          opacity-0 group-hover:opacity-100
          pointer-events-none transition-opacity
          z-50 shadow-2xl
        ">
          {error.message}
        </div>
      </div>
    );
  }

  // ============================================================================
  // CONNECTING STATE
  // ============================================================================

  if (isConnecting) {
    return (
      <button
        disabled
        className="
          flex items-center gap-2 px-4 py-2 rounded-sm
          bg-gradient-to-br from-combat-steel to-combat-charcoal
          text-ice-700 font-black text-sm uppercase tracking-wider
          border-2 border-ice-800
          cursor-wait
          shadow-lg
        "
      >
        <Loader2 size={18} strokeWidth={2.5} className="animate-spin" />
        <span>Connecting...</span>
      </button>
    );
  }

  // ============================================================================
  // CONNECTED STATE
  // ============================================================================

  if (isConnected && account) {
    return (
      <div className="relative">
        <button
          onClick={() => setShowDropdown(!showDropdown)}
          className="
            flex items-center gap-3 px-4 py-2 rounded-sm
            bg-gradient-to-br from-ice-600/20 to-ice-800/10
            text-ice-600 font-black text-sm uppercase tracking-wider
            border-2 border-ice-600
            hover:from-ice-600/30 hover:to-ice-800/20
            transition-all transform hover:scale-105
            shadow-lg glow-ice
            group
          "
        >
          {/* Connected indicator dot */}
          <div className="relative">
            <Wallet size={18} strokeWidth={2.5} />
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-combat-amber rounded-full animate-pulse shadow-lg" />
          </div>

          {/* Address */}
          <span className="hidden sm:inline">{account.shortAddress}</span>

          {/* Dropdown indicator */}
          <ChevronDown
            size={14}
            strokeWidth={2.5}
            className={`transition-transform ${showDropdown ? 'rotate-180' : ''}`}
          />
        </button>

        {/* Dropdown Menu */}
        {showDropdown && (
          <>
            {/* Backdrop to close dropdown */}
            <div
              className="fixed inset-0 z-40"
              onClick={() => setShowDropdown(false)}
            />

            {/* Dropdown content */}
            <div className="
              absolute top-full mt-2 right-0 w-72
              bg-combat-charcoal border-2 border-ice-600
              rounded-sm shadow-2xl z-50
              animate-fade-in
            ">
              {/* Header */}
              <div className="px-4 py-3 border-b-2 border-ice-900/30">
                <div className="text-xs text-ice-800 font-bold uppercase tracking-wider mb-1">
                  Connected Wallet
                </div>
                <WalletAddress address={account.address} />
              </div>

              {/* Disconnect Button */}
              <div className="p-2">
                <button
                  onClick={() => {
                    disconnect();
                    setShowDropdown(false);
                  }}
                  className="
                    w-full flex items-center gap-3 px-3 py-2 rounded-sm
                    bg-gradient-to-br from-fire-700/20 to-fire-900/10
                    text-fire-600 font-black text-sm uppercase tracking-wider
                    border-2 border-fire-800/30
                    hover:from-fire-700/30 hover:to-fire-900/20
                    hover:border-fire-700
                    transition-all
                  "
                >
                  <Power size={16} strokeWidth={2.5} />
                  <span>Disconnect</span>
                </button>
              </div>

              {/* Footer info */}
              <div className="px-4 py-2 border-t-2 border-ice-900/30">
                <div className="text-[10px] text-ice-900 font-bold uppercase tracking-wider">
                  CheCko Wallet Integration
                </div>
                <div className="text-[9px] text-ice-900/60 mt-0.5">
                  Decentralized wallet-signed transactions
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  // ============================================================================
  // DISCONNECTED STATE (DEFAULT)
  // ============================================================================

  return (
    <button
      onClick={() => connect()}
      className="
        relative flex items-center gap-2 px-5 py-2 rounded-sm
        bg-gradient-to-r from-fire-600 via-combat-amber to-ice-600
        hover:from-fire-500 hover:to-ice-500
        text-black font-black text-sm uppercase tracking-wider
        border-2 border-combat-amber
        transition-all transform hover:scale-105
        shadow-2xl glow-victory
        overflow-hidden group
      "
    >
      {/* Animated background slash */}
      <div className="
        absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent
        transform -skew-x-12 -translate-x-full group-hover:translate-x-full
        transition-transform duration-700
      " />

      <Wallet size={18} strokeWidth={2.5} className="relative" />
      <span className="relative">Connect Wallet</span>
    </button>
  );
};
