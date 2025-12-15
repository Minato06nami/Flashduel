import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { TrendingUp, TrendingDown, Clock, Target, Coins } from 'lucide-react';
import { createBattle, type Market, type Prediction } from '../../lib/lineraClient';
import { CONFIG } from '../../config';
import toast from 'react-hot-toast';

interface CreateBattleModalProps {
  /**
   * Whether the modal is open
   */
  isOpen: boolean;

  /**
   * Callback fired when the modal closes
   */
  onClose: () => void;

  /**
   * Callback fired when battle is created successfully
   */
  onSuccess?: () => void;

  /**
   * Default market selection
   */
  defaultMarket?: Market;

  /**
   * Bot opponent address (from config)
   */
  botAddress?: string;
}

type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';

/**
 * CreateBattleModal - Multi-step battle creation flow
 *
 * Features:
 * - Prediction selection (Up/Down with visual icons)
 * - Stake slider with visual feedback (10-1000 range)
 * - Difficulty selector (Easy/Medium/Hard)
 * - Market selection (BTC/ETH/SOL)
 * - Summary panel with stake, duration, potential win
 * - Loading state during creation
 * - Toast notifications on success/error
 * - Integration with lineraClient.createBattle
 *
 * @example
 * ```tsx
 * <CreateBattleModal
 *   isOpen={showCreate}
 *   onClose={() => setShowCreate(false)}
 *   onSuccess={() => refetchBattles()}
 *   defaultMarket="BtcUsd"
 *   botAddress={CONFIG.BOT_CHAIN_ID}
 * />
 * ```
 */
export function CreateBattleModal({
  isOpen,
  onClose,
  onSuccess,
  defaultMarket = 'BtcUsd',
  botAddress,
}: CreateBattleModalProps) {
  const [prediction, setPrediction] = useState<Prediction>('Up');
  const [market, setMarket] = useState<Market>(defaultMarket);
  const [stake, setStake] = useState<number>(100);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Medium');
  const [isCreating, setIsCreating] = useState(false);

  // Duration based on difficulty
  const difficultyConfig: Record<DifficultyLevel, { duration: number; multiplier: number }> = {
    Easy: { duration: 120, multiplier: 1.5 },
    Medium: { duration: 60, multiplier: 1.8 },
    Hard: { duration: 30, multiplier: 2.0 },
  };

  const currentConfig = difficultyConfig[difficulty];
  const potentialWin = Math.floor(stake * currentConfig.multiplier);

  const handleCreate = async () => {
    if (!botAddress && !CONFIG.BOT_CHAIN_ID) {
      toast.error('Bot address not configured');
      return;
    }

    setIsCreating(true);

    try {
      const opponent = botAddress || CONFIG.BOT_CHAIN_ID;
      const result = await createBattle(
        opponent,
        market,
        stake,
        prediction,
        currentConfig.duration
      );

      if (result.success) {
        toast.success('Battle created! Waiting for opponent...');
        onSuccess?.();
        onClose();
        // Reset form
        setPrediction('Up');
        setStake(100);
        setDifficulty('Medium');
      } else {
        toast.error(result.error || 'Failed to create battle');
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('Failed to create battle:', error);
      toast.error(`Failed to create battle: ${errorMessage}`);
    } finally {
      setIsCreating(false);
    }
  };

  const marketOptions: { value: Market; label: string; symbol: string }[] = [
    { value: 'BtcUsd', label: 'Bitcoin', symbol: 'BTC' },
    { value: 'EthUsd', label: 'Ethereum', symbol: 'ETH' },
    { value: 'SolUsd', label: 'Solana', symbol: 'SOL' },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Battle"
      size="lg"
      closeOnBackdropClick={!isCreating}
      closeOnEscape={!isCreating}
    >
      <div className="space-y-6">
        {/* Market Selection */}
        <div>
          <label className="block text-sm font-semibold text-gray-300 mb-2">
            Market
          </label>
          <div className="grid grid-cols-3 gap-3">
            {marketOptions.map(option => (
              <button
                key={option.value}
                onClick={() => setMarket(option.value)}
                className={`
                  p-4 rounded-lg border-2 transition-all
                  ${market === option.value
                    ? 'border-cyan-500 bg-cyan-500/10 text-cyan-400'
                    : 'border-gray-700 bg-gray-800/50 text-gray-400 hover:border-gray-600'
                  }
                `}
                disabled={isCreating}
              >
                <div className="text-xl font-bold">{option.symbol}</div>
                <div className="text-xs mt-1">{option.label}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Prediction Selection */}
        <div>
          <label className="block text-sm font-semibold text-gray-300 mb-2">
            Your Prediction
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setPrediction('Up')}
              className={`
                p-6 rounded-lg border-2 transition-all flex flex-col items-center gap-2
                ${prediction === 'Up'
                  ? 'border-green-500 bg-green-500/10 text-green-400 glow-green'
                  : 'border-gray-700 bg-gray-800/50 text-gray-400 hover:border-gray-600'
                }
              `}
              disabled={isCreating}
            >
              <TrendingUp size={32} />
              <span className="text-lg font-bold">Price Up</span>
            </button>
            <button
              onClick={() => setPrediction('Down')}
              className={`
                p-6 rounded-lg border-2 transition-all flex flex-col items-center gap-2
                ${prediction === 'Down'
                  ? 'border-red-500 bg-red-500/10 text-red-400 glow-red'
                  : 'border-gray-700 bg-gray-800/50 text-gray-400 hover:border-gray-600'
                }
              `}
              disabled={isCreating}
            >
              <TrendingDown size={32} />
              <span className="text-lg font-bold">Price Down</span>
            </button>
          </div>
        </div>

        {/* Stake Slider */}
        <div>
          <label className="block text-sm font-semibold text-gray-300 mb-2">
            Stake Amount: <span className="text-cyan-400">{stake} tokens</span>
          </label>
          <input
            type="range"
            min="10"
            max="1000"
            step="10"
            value={stake}
            onChange={(e) => setStake(parseInt(e.target.value))}
            disabled={isCreating}
            className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
          />
          <div className="flex justify-between text-xs text-gray-500 mt-1">
            <span>10</span>
            <span>1000</span>
          </div>
        </div>

        {/* Difficulty Selection */}
        <div>
          <label className="block text-sm font-semibold text-gray-300 mb-2">
            Difficulty
          </label>
          <div className="grid grid-cols-3 gap-3">
            {(['Easy', 'Medium', 'Hard'] as DifficultyLevel[]).map(level => {
              const config = difficultyConfig[level];
              return (
                <button
                  key={level}
                  onClick={() => setDifficulty(level)}
                  className={`
                    p-4 rounded-lg border-2 transition-all
                    ${difficulty === level
                      ? 'border-purple-500 bg-purple-500/10 text-purple-400'
                      : 'border-gray-700 bg-gray-800/50 text-gray-400 hover:border-gray-600'
                    }
                  `}
                  disabled={isCreating}
                >
                  <div className="font-bold">{level}</div>
                  <div className="text-xs mt-1">{config.duration}s</div>
                  <div className="text-xs text-green-400">{config.multiplier}x</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Summary Panel */}
        <div className="glass-dark rounded-lg p-4 border border-cyan-500/30 space-y-3">
          <div className="text-sm font-semibold text-cyan-400 mb-2">Battle Summary</div>

          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-gray-400">
              <Coins size={16} />
              <span>Stake</span>
            </div>
            <span className="text-white font-semibold">{stake} tokens</span>
          </div>

          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-gray-400">
              <Clock size={16} />
              <span>Duration</span>
            </div>
            <span className="text-white font-semibold">{currentConfig.duration}s</span>
          </div>

          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-gray-400">
              <Target size={16} />
              <span>Difficulty</span>
            </div>
            <span className="text-white font-semibold">{difficulty}</span>
          </div>

          <div className="pt-3 border-t border-gray-700">
            <div className="flex items-center justify-between">
              <span className="text-gray-400 text-sm">Potential Win</span>
              <span className="text-green-400 text-lg font-bold">
                +{potentialWin} tokens
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          <Button
            variant="secondary"
            fullWidth
            onClick={onClose}
            disabled={isCreating}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            fullWidth
            onClick={handleCreate}
            loading={isCreating}
            disabled={isCreating}
          >
            {isCreating ? 'Creating Battle...' : 'Create Battle'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
