/**
 * AutoDemoMode - Shows demo battle for judges who don't connect wallet
 * Displays countdown timer before auto-creating spectator battle
 */

import { Bot, Wallet, X } from 'lucide-react';

interface AutoDemoModeProps {
  timeRemaining: number;
  onExit: () => void;
  onConnect: () => void;
}

export function AutoDemoMode({ timeRemaining, onExit, onConnect }: AutoDemoModeProps) {
  return (
    <div className="fixed bottom-8 right-8 z-[9997] animate-slide-up">
      <div className="arena-glass-strong rounded-lg border-2 border-combat-amber shadow-2xl p-6 max-w-sm glow-victory">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-to-br from-combat-amber to-fire-600 rounded-lg flex items-center justify-center">
              <Bot size={24} className="text-black" strokeWidth={2.5} />
            </div>
            <div>
              <div className="text-lg font-black heading-combat text-white">
                DEMO MODE
              </div>
              <div className="text-xs text-ice-700 font-bold uppercase tracking-wider">
                Auto-start in {timeRemaining}s
              </div>
            </div>
          </div>
          <button
            onClick={onExit}
            className="text-ice-700 hover:text-ice-600 transition-colors p-1 rounded-sm hover:bg-ice-900/20"
            aria-label="Close demo"
          >
            <X size={20} strokeWidth={2.5} />
          </button>
        </div>

        {/* Description */}
        <div className="space-y-3 mb-4">
          <p className="text-ice-300 text-sm font-semibold leading-relaxed">
            No wallet connected yet! We'll start a demo battle between two arena bots so you can see FlashDuel in action.
          </p>

          {/* Countdown bar */}
          <div className="h-2 bg-combat-steel/30 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-fire-600 via-combat-amber to-ice-600 transition-all duration-1000 ease-linear rounded-full"
              style={{ width: `${(timeRemaining / 10) * 100}%` }}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2">
          <button
            onClick={onConnect}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-ice-600 to-ice-700 hover:from-ice-500 hover:to-ice-600 text-black font-black text-sm uppercase tracking-wider rounded-sm transition-all transform hover:scale-105 shadow-lg"
          >
            <Wallet size={18} strokeWidth={2.5} />
            <span>Connect Wallet & Battle</span>
          </button>

          <button
            onClick={onExit}
            className="w-full text-ice-700 hover:text-ice-600 text-xs font-bold uppercase tracking-wider transition-all"
          >
            Cancel Demo
          </button>
        </div>

        {/* Info */}
        <div className="mt-4 pt-4 border-t border-ice-700/20 text-center">
          <p className="text-ice-800 text-[10px] uppercase tracking-wider font-bold">
            Want to battle for real? Connect your wallet!
          </p>
        </div>
      </div>
    </div>
  );
}
