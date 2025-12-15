import { useEffect } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Trophy, TrendingDown, Minus, TrendingUp, ArrowDown } from 'lucide-react';
import confetti from 'canvas-confetti';
import type { Prediction } from '../../lib/lineraClient';

export type BattleResult = 'win' | 'loss' | 'draw';

interface BattleResultModalProps {
  /**
   * Whether the modal is open
   */
  isOpen: boolean;

  /**
   * Callback fired when the modal closes
   */
  onClose: () => void;

  /**
   * Battle result
   */
  result: BattleResult;

  /**
   * User's prediction
   */
  userPrediction: Prediction;

  /**
   * Actual price movement
   */
  actualMovement: 'Up' | 'Down' | 'Flat';

  /**
   * Start price
   */
  startPrice: number;

  /**
   * End price
   */
  endPrice: number;

  /**
   * Stake amount
   */
  stake: number;

  /**
   * Profit/loss amount
   */
  profitLoss: number;

  /**
   * Market symbol
   */
  market: string;

  /**
   * Callback for "Play Again" button
   */
  onPlayAgain?: () => void;
}

/**
 * BattleResultModal - Display battle results with celebration
 *
 * Features:
 * - Win celebration with confetti animation
 * - Loss/Draw states with appropriate icons
 * - Results summary: prediction vs actual
 * - Profit/loss display
 * - "Play Again" action button
 * - Responsive design
 *
 * @example
 * ```tsx
 * <BattleResultModal
 *   isOpen={showResult}
 *   onClose={() => setShowResult(false)}
 *   result="win"
 *   userPrediction="Up"
 *   actualMovement="Up"
 *   startPrice={50000}
 *   endPrice={50500}
 *   stake={100}
 *   profitLoss={180}
 *   market="BTC/USD"
 *   onPlayAgain={() => setShowCreate(true)}
 * />
 * ```
 */
export function BattleResultModal({
  isOpen,
  onClose,
  result,
  userPrediction,
  actualMovement,
  startPrice,
  endPrice,
  stake,
  profitLoss,
  market,
  onPlayAgain,
}: BattleResultModalProps) {
  // Trigger confetti on win
  useEffect(() => {
    if (!isOpen || result !== 'win') return;

    const duration = 3000;
    const animationEnd = Date.now() + duration;
    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 100 };

    const randomInRange = (min: number, max: number) => {
      return Math.random() * (max - min) + min;
    };

    const interval = setInterval(() => {
      const timeLeft = animationEnd - Date.now();

      if (timeLeft <= 0) {
        clearInterval(interval);
        return;
      }

      const particleCount = 50 * (timeLeft / duration);

      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
      });
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
      });
    }, 250);

    return () => clearInterval(interval);
  }, [isOpen, result]);

  const resultConfig: Record<BattleResult, {
    icon: typeof Trophy;
    iconColor: string;
    iconBg: string;
    title: string;
    titleColor: string;
  }> = {
    win: {
      icon: Trophy,
      iconColor: 'text-yellow-400',
      iconBg: 'bg-yellow-500/20',
      title: 'Victory!',
      titleColor: 'text-yellow-400',
    },
    loss: {
      icon: TrendingDown,
      iconColor: 'text-red-400',
      iconBg: 'bg-red-500/20',
      title: 'Defeat',
      titleColor: 'text-red-400',
    },
    draw: {
      icon: Minus,
      iconColor: 'text-gray-400',
      iconBg: 'bg-gray-500/20',
      title: 'Draw',
      titleColor: 'text-gray-400',
    },
  };

  const config = resultConfig[result];
  const Icon = config.icon;

  const priceChange = endPrice - startPrice;
  const priceChangePercent = ((priceChange / startPrice) * 100).toFixed(2);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      showClose={false}
    >
      <div className="space-y-6">
        {/* Icon and Title */}
        <div className="text-center space-y-4">
          <div className="flex justify-center">
            <div className={`p-4 rounded-full ${config.iconBg}`}>
              <Icon size={48} className={config.iconColor} />
            </div>
          </div>
          <h2 className={`text-3xl font-bold ${config.titleColor}`}>
            {config.title}
          </h2>
        </div>

        {/* Results Summary */}
        <div className="space-y-3">
          {/* Your Prediction */}
          <div className="glass-dark rounded-lg p-4 border border-cyan-500/20">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-400">Your Prediction</span>
              <div className="flex items-center gap-2">
                {userPrediction === 'Up' ? (
                  <TrendingUp size={18} className="text-green-400" />
                ) : (
                  <ArrowDown size={18} className="text-red-400" />
                )}
                <span className={`font-bold ${userPrediction === 'Up' ? 'text-green-400' : 'text-red-400'}`}>
                  {userPrediction}
                </span>
              </div>
            </div>
          </div>

          {/* Actual Result */}
          <div className="glass-dark rounded-lg p-4 border border-purple-500/20">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-400">Actual Result</span>
              <div className="flex items-center gap-2">
                {actualMovement === 'Up' ? (
                  <TrendingUp size={18} className="text-green-400" />
                ) : actualMovement === 'Down' ? (
                  <ArrowDown size={18} className="text-red-400" />
                ) : (
                  <Minus size={18} className="text-gray-400" />
                )}
                <span className={`font-bold ${
                  actualMovement === 'Up' ? 'text-green-400' :
                  actualMovement === 'Down' ? 'text-red-400' :
                  'text-gray-400'
                }`}>
                  {actualMovement}
                </span>
              </div>
            </div>
          </div>

          {/* Price Movement */}
          <div className="glass-dark rounded-lg p-4 border border-blue-500/20">
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-400">Market</span>
                <span className="text-white font-semibold">{market}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-400">Start Price</span>
                <span className="text-white">${startPrice.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-400">End Price</span>
                <span className="text-white">${endPrice.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-sm pt-2 border-t border-gray-700">
                <span className="text-gray-400">Change</span>
                <span className={`font-semibold ${priceChange >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {priceChange >= 0 ? '+' : ''}{priceChange.toLocaleString()} ({priceChangePercent}%)
                </span>
              </div>
            </div>
          </div>

          {/* Profit/Loss */}
          <div className={`rounded-lg p-4 border-2 ${
            profitLoss > 0 ? 'bg-green-500/10 border-green-500/30' :
            profitLoss < 0 ? 'bg-red-500/10 border-red-500/30' :
            'bg-gray-500/10 border-gray-500/30'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-lg font-semibold text-white">
                {profitLoss > 0 ? 'Profit' : profitLoss < 0 ? 'Loss' : 'No Change'}
              </span>
              <span className={`text-2xl font-bold ${
                profitLoss > 0 ? 'text-green-400' :
                profitLoss < 0 ? 'text-red-400' :
                'text-gray-400'
              }`}>
                {profitLoss > 0 ? '+' : ''}{profitLoss} tokens
              </span>
            </div>
            <div className="mt-1 text-xs text-gray-400">
              Stake: {stake} tokens
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <Button
            variant="secondary"
            fullWidth
            onClick={onClose}
          >
            Close
          </Button>
          {onPlayAgain && (
            <Button
              variant="primary"
              fullWidth
              onClick={() => {
                onClose();
                onPlayAgain();
              }}
            >
              Play Again
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
