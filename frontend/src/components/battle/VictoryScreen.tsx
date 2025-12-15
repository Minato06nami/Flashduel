/**
 * VictoryScreen - Full-screen overlay for battle results
 * Shows dramatic victory/defeat/draw with stats and share options
 */

import { useEffect, useState } from 'react';
import { Trophy, TrendingUp, TrendingDown, Swords, Share2, X } from 'lucide-react';
import type { Battle } from '../../lib/graphql';

interface VictoryScreenProps {
  battle: Battle;
  isOpen: boolean;
  onClose: () => void;
  onShare: () => void;
  onNewBattle: () => void;
}

export function VictoryScreen({ battle, isOpen, onClose, onShare, onNewBattle }: VictoryScreenProps) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      // Small delay for entrance animation
      setTimeout(() => setIsVisible(true), 50);
    } else {
      setIsVisible(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Calculate result
  const resultIs = (result: string | null | undefined, target: string): boolean => {
    if (!result) return false;
    const normalized = result.toUpperCase().replace(/_/g, '');
    const targetNormalized = target.toUpperCase();
    return normalized === targetNormalized;
  };

  const isVictory = resultIs(battle.result, 'ChallengerWins');
  const isDefeat = resultIs(battle.result, 'OpponentWins');
  const isDraw = resultIs(battle.result, 'Draw');

  // Calculate price movement
  const startPrice = battle.startPrice ? battle.startPrice / 100 : 0;
  const endPrice = battle.endPrice ? battle.endPrice / 100 : 0;
  const priceChange = endPrice - startPrice;
  const priceChangePercent = startPrice ? (priceChange / startPrice) * 100 : 0;

  // Calculate winnings
  const totalPot = battle.stake * 2;
  const tokensWon = isVictory ? Math.floor(totalPot * 0.95) : 0;
  const tokensLost = isDefeat ? battle.stake : 0;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center p-4 transition-opacity duration-500 ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Backdrop with blur */}
      <div
        className="absolute inset-0 bg-black/90 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Animated background effects */}
      {isVictory && (
        <>
          <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-combat-amber/20 via-transparent to-combat-amber/10 animate-pulse pointer-events-none" />
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-combat-amber/30 rounded-full blur-[150px] animate-pulse" />
            <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-combat-amber/30 rounded-full blur-[150px] animate-pulse" style={{ animationDelay: '0.5s' }} />
          </div>
        </>
      )}

      {isDefeat && (
        <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-fire-900/20 via-transparent to-fire-900/10 pointer-events-none" />
      )}

      {/* Content card */}
      <div
        className={`relative max-w-2xl w-full arena-glass-strong rounded-lg border-4 shadow-2xl p-12 transform transition-all duration-500 ${
          isVisible ? 'scale-100 translate-y-0' : 'scale-90 translate-y-8'
        } ${
          isVictory
            ? 'border-combat-amber glow-victory'
            : isDefeat
            ? 'border-fire-700'
            : 'border-ice-700'
        }`}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-ice-700 hover:text-ice-600 transition-colors p-2 rounded-sm hover:bg-ice-900/20"
          aria-label="Close"
        >
          <X size={24} strokeWidth={2.5} />
        </button>

        {/* Result header */}
        <div className="text-center space-y-6 mb-8">
          <div className="flex justify-center">
            <div className={`relative inline-flex items-center justify-center w-32 h-32 rounded-full ${
              isVictory
                ? 'bg-gradient-to-br from-combat-amber/30 to-combat-amber/10 border-4 border-combat-amber'
                : isDefeat
                ? 'bg-gradient-to-br from-fire-700/30 to-fire-900/10 border-4 border-fire-700'
                : 'bg-gradient-to-br from-ice-700/30 to-ice-900/10 border-4 border-ice-700'
            } animate-zoom-in`}>
              {isVictory && <Trophy size={64} className="text-combat-amber animate-bounce-subtle" strokeWidth={2.5} />}
              {isDefeat && <Swords size={64} className="text-fire-600" strokeWidth={2.5} />}
              {isDraw && <Swords size={64} className="text-ice-600" strokeWidth={2.5} />}
            </div>
          </div>

          <div>
            <h2 className={`text-7xl font-black heading-combat mb-2 animate-strike ${
              isVictory ? 'text-combat-amber' : isDefeat ? 'text-fire-600' : 'text-ice-600'
            }`}>
              {isVictory ? 'VICTORY!' : isDefeat ? 'DEFEAT' : 'DRAW'}
            </h2>
            <p className="text-ice-700 text-lg font-bold uppercase tracking-wider">
              Battle #{battle.id} Complete
            </p>
          </div>
        </div>

        {/* Battle stats */}
        <div className="space-y-6 mb-8">
          {/* Price movement */}
          <div className="combat-border rounded-lg p-6">
            <div className="text-xs font-bold text-ice-700 uppercase tracking-wider mb-3">
              Price Movement
            </div>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <div className="text-sm text-ice-700 font-bold mb-1">Start</div>
                <div className="text-2xl font-black text-white display-combat">
                  ${startPrice.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-sm text-ice-700 font-bold mb-1">Change</div>
                <div className={`text-2xl font-black display-combat flex items-center justify-center gap-2 ${
                  priceChange >= 0 ? 'text-green-400' : 'text-red-400'
                }`}>
                  {priceChange >= 0 ? <TrendingUp size={24} /> : <TrendingDown size={24} />}
                  {priceChangePercent >= 0 ? '+' : ''}{priceChangePercent.toFixed(2)}%
                </div>
              </div>
              <div>
                <div className="text-sm text-ice-700 font-bold mb-1">End</div>
                <div className="text-2xl font-black text-white display-combat">
                  ${endPrice.toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          {/* Predictions */}
          <div className="combat-border rounded-lg p-6">
            <div className="text-xs font-bold text-ice-700 uppercase tracking-wider mb-3">
              Predictions
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className={`p-4 rounded-sm border-2 text-center ${
                isVictory
                  ? 'border-combat-amber bg-combat-amber/10'
                  : 'border-ice-700/30 bg-ice-900/10'
              }`}>
                <div className="text-sm text-ice-700 font-bold mb-2">Your Prediction</div>
                <div className="flex items-center justify-center gap-2 text-xl font-black text-white">
                  {battle.challengerPrediction === 'Up' ? <TrendingUp /> : <TrendingDown />}
                  {battle.challengerPrediction}
                </div>
              </div>
              <div className={`p-4 rounded-sm border-2 text-center ${
                isDefeat
                  ? 'border-fire-700 bg-fire-900/10'
                  : 'border-ice-700/30 bg-ice-900/10'
              }`}>
                <div className="text-sm text-ice-700 font-bold mb-2">Bot Prediction</div>
                <div className="flex items-center justify-center gap-2 text-xl font-black text-white">
                  {battle.opponentPrediction === 'Up' ? <TrendingUp /> : <TrendingDown />}
                  {battle.opponentPrediction || '?'}
                </div>
              </div>
            </div>
          </div>

          {/* Winnings/Loss */}
          <div className={`combat-border rounded-lg p-6 ${
            isVictory ? 'border-combat-amber' : isDefeat ? 'border-fire-700' : 'border-ice-700'
          }`}>
            <div className="text-center">
              <div className="text-sm text-ice-700 font-bold uppercase tracking-wider mb-2">
                {isVictory ? 'Tokens Won' : isDefeat ? 'Tokens Lost' : 'Stakes Returned'}
              </div>
              <div className={`text-6xl font-black display-combat ${
                isVictory ? 'text-combat-amber' : isDefeat ? 'text-fire-600' : 'text-ice-600'
              }`}>
                {isVictory ? '+' : isDefeat ? '-' : ''}{isVictory ? tokensWon : isDefeat ? tokensLost : battle.stake}
              </div>
              <div className="text-xs text-ice-700 font-bold uppercase tracking-wider mt-2">
                {isVictory ? `(95% of ${totalPot} pot)` : isDefeat ? 'Better luck next time' : 'No winner'}
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-4">
          <button
            onClick={onShare}
            className="flex-1 flex items-center justify-center gap-3 px-6 py-4 bg-gradient-to-r from-ice-600 to-ice-700 hover:from-ice-500 hover:to-ice-600 text-black font-black text-lg uppercase tracking-wider rounded-sm transition-all transform hover:scale-105 shadow-lg"
          >
            <Share2 size={22} strokeWidth={2.5} />
            <span>Share Result</span>
          </button>

          <button
            onClick={onNewBattle}
            className="flex-1 flex items-center justify-center gap-3 px-6 py-4 bg-gradient-to-r from-fire-600 via-combat-amber to-ice-600 hover:from-fire-500 hover:to-ice-500 text-black font-black text-lg uppercase tracking-wider rounded-sm transition-all transform hover:scale-105 shadow-lg glow-victory"
          >
            <Swords size={22} strokeWidth={2.5} />
            <span>New Battle</span>
          </button>
        </div>

        {/* Cross-chain proof */}
        <div className="mt-6 text-center">
          <div className="text-[10px] text-ice-800 uppercase tracking-wider font-bold">
            ⛓ Settled via 8-message cross-chain flow
          </div>
          <div className="text-[9px] text-ice-900 mt-1">
            Battle → Oracle → Bot → Stats (All independent chains)
          </div>
        </div>
      </div>
    </div>
  );
}
