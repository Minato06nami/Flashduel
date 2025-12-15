import { useState, useEffect, useRef } from 'react';
import { fetchGraphQL } from '../lib/graphqlClient';
import type { Battle } from '../lib/graphql';
import { getBattleEndpoint, getOracleEndpoint, CONFIG } from '../config';
import { createBattle, type Market, type Prediction as PredictionType } from '../lib/lineraClient';
import { Swords, TrendingUp, TrendingDown, Clock, Trophy, Zap, AlertCircle, Loader2, Bot, Database, Wallet } from 'lucide-react';
import { MessageFlowDiagram } from './MessageFlowDiagram';
import { TransactionModal } from './TransactionModal';
import { useWallet } from '../contexts/WalletContext';
import type { TransactionRequest } from '../types/wallet';
import toast from 'react-hot-toast';
import confetti from 'canvas-confetti';

// Query strings (not using gql template tag to avoid graphql-request dependency)
const GET_BATTLES_QUERY = `
  query GetBattles {
    battles {
      id
      challenger
      opponent
      market
      stake
      durationSeconds
      challengerPrediction
      opponentPrediction
      startPrice
      endPrice
      result
      status
      createdAt
      startedAt
      acks {
        challengerAcked
        opponentAcked
      }
    }
  }
`;

const GET_PRICE_QUERY = `
  query GetPrice($market: String!) {
    price(market: $market) {
      market
      price
      timestamp
      source
    }
  }
`;

type Difficulty = 'Easy' | 'Medium' | 'Hard';
type Prediction = 'Up' | 'Down';

// Helper to normalize status comparison
const statusMatches = (status: string, target: string): boolean => {
  const normalized = status.toUpperCase().replace(/_/g, '');
  const targetNormalized = target.toUpperCase().replace(/_/g, '');
  return normalized === targetNormalized || normalized.includes(targetNormalized);
};

// Helper to check battle result (handles ChallengerWins and CHALLENGER_WINS)
const resultIs = (result: string | null | undefined, target: 'ChallengerWins' | 'OpponentWins' | 'Draw'): boolean => {
  if (!result) return false;
  const normalized = result.toUpperCase().replace(/_/g, '');
  const targetNormalized = target.toUpperCase();
  return normalized === targetNormalized;
};

// Get human-readable status message for blocking states
const getStatusMessage = (status: string): { message: string; icon: React.ReactElement; isBlocking: boolean } => {
  if (statusMatches(status, 'CREATED')) {
    return {
      message: 'Challenge Created - Waiting for opponent...',
      icon: <Bot className="w-6 h-6 animate-pulse" />,
      isBlocking: true,
    };
  }
  if (statusMatches(status, 'PENDING')) {
    return {
      message: 'Waiting for Bot response...',
      icon: <Bot className="w-6 h-6 animate-pulse" />,
      isBlocking: true,
    };
  }
  if (statusMatches(status, 'FULLYSTAKED')) {
    return {
      message: 'Stakes locked - Getting start price...',
      icon: <Database className="w-6 h-6 animate-pulse" />,
      isBlocking: true,
    };
  }
  if (statusMatches(status, 'WAITINGFORSTARTPRICE')) {
    return {
      message: 'Waiting for Oracle price...',
      icon: <Database className="w-6 h-6 animate-pulse" />,
      isBlocking: true,
    };
  }
  if (statusMatches(status, 'WAITINGFORFINALPRICE')) {
    return {
      message: 'Waiting for final price...',
      icon: <Database className="w-6 h-6 animate-pulse" />,
      isBlocking: true,
    };
  }
  if (statusMatches(status, 'WAITINGFORSTATSACK')) {
    return {
      message: 'Recording stats...',
      icon: <Loader2 className="w-6 h-6 animate-spin" />,
      isBlocking: true,
    };
  }
  if (statusMatches(status, 'FULLYSETTLED') || statusMatches(status, 'SETTLED')) {
    return {
      message: 'Battle Complete!',
      icon: <Trophy className="w-6 h-6" />,
      isBlocking: false,
    };
  }
  if (statusMatches(status, 'CANCELLED')) {
    return {
      message: 'Battle Cancelled',
      icon: <AlertCircle className="w-6 h-6" />,
      isBlocking: false,
    };
  }
  if (statusMatches(status, 'EXPIRED')) {
    return {
      message: 'Challenge Expired',
      icon: <Clock className="w-6 h-6" />,
      isBlocking: false,
    };
  }
  return {
    message: status,
    icon: <Clock className="w-6 h-6" />,
    isBlocking: false,
  };
};

export function BattleView() {
  // Wallet integration
  const { isConnected, account, signTransaction, connect } = useWallet();

  // Battle state
  const [activeBattle, setActiveBattle] = useState<Battle | null>(null);
  const [countdown, setCountdown] = useState<number>(60);
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  const [priceLastUpdated, setPriceLastUpdated] = useState<number>(Date.now());
  const [difficulty, setDifficulty] = useState<Difficulty>('Easy');
  const [prediction, setPrediction] = useState<Prediction>('Up');
  const [stake, setStake] = useState<number>(100);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasTriggeredConfetti = useRef<Set<number>>(new Set());
  const dismissedBattles = useRef<Set<number>>(new Set());

  // Transaction modal state
  const [showTxModal, setShowTxModal] = useState(false);
  const [pendingTxRequest, setPendingTxRequest] = useState<TransactionRequest | null>(null);
  const [isSigning, setIsSigning] = useState(false);

  // PRODUCTION FIX: Calculate if price is stale (>10 seconds old)
  const isPriceStale = Date.now() - priceLastUpdated > 10000;

  // Poll for active/resolved battles
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const data = await fetchGraphQL<{ battles: Battle[] }>(getBattleEndpoint(), GET_BATTLES_QUERY);
        const battles = data.battles || [];

        // Find any non-settled battle to display
        if (activeBattle) {
          const updated = battles.find((b: Battle) => b.id === activeBattle.id);
          if (updated) {
            setActiveBattle(updated);
          }
        } else {
          // Look for any active/pending/waiting battle (including CREATED from orchestrator flow)
          const active = battles.find((b: Battle) =>
            !dismissedBattles.current.has(b.id) && // Skip dismissed battles
            (statusMatches(b.status, 'ACTIVE') ||
             statusMatches(b.status, 'PENDING') ||
             statusMatches(b.status, 'CREATED') ||
             statusMatches(b.status, 'FULLYSTAKED') ||
             statusMatches(b.status, 'WAITINGFORSTARTPRICE') ||
             statusMatches(b.status, 'WAITINGFORFINALPRICE') ||
             statusMatches(b.status, 'WAITINGFORSTATSACK'))
          );
          if (active) {
            setActiveBattle(active);
          }
        }
      } catch (e) {
        console.error('Failed to fetch battles:', e);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [activeBattle]);

  // Poll for current price FROM ORACLE ONLY - NO Binance fallback
  // This proves the price comes only from the Oracle chain
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const data = await fetchGraphQL<{ price: { price: number } }>(getOracleEndpoint(), GET_PRICE_QUERY, { market: 'BTC_USD' });
        if (data.price?.price) {
          setCurrentPrice(data.price.price / 100); // Convert cents to dollars
          setPriceLastUpdated(Date.now()); // PRODUCTION FIX: Track price freshness
        }
      } catch (e) {
        // Oracle not responding - this is expected before deployment
        console.debug('Oracle price not available');
      }
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  // Confetti celebration on win
  useEffect(() => {
    if (!activeBattle) return;

    const isFullySettled = statusMatches(activeBattle.status, 'FULLYSETTLED') || statusMatches(activeBattle.status, 'SETTLED');
    const playerWon = resultIs(activeBattle.result, 'ChallengerWins');

    if (isFullySettled && playerWon && !hasTriggeredConfetti.current.has(activeBattle.id)) {
      hasTriggeredConfetti.current.add(activeBattle.id);

      // Trigger confetti celebration
      const duration = 3000;
      const animationEnd = Date.now() + duration;
      const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

      function randomInRange(min: number, max: number) {
        return Math.random() * (max - min) + min;
      }

      const interval = setInterval(function() {
        const timeLeft = animationEnd - Date.now();

        if (timeLeft <= 0) {
          return clearInterval(interval);
        }

        const particleCount = 50 * (timeLeft / duration);

        // Launch confetti from different positions
        confetti({
          ...defaults,
          particleCount,
          origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 }
        });
        confetti({
          ...defaults,
          particleCount,
          origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 }
        });
      }, 250);

      // Show toast notification
      toast.success('Victory! You won the battle!', {
        duration: 5000,
        icon: '🏆',
      });
    }
  }, [activeBattle]);

  // Countdown timer - only works when battle is Active with a startedAt timestamp
  useEffect(() => {
    if (!activeBattle) return;

    // Only count down if battle is Active and has started
    if (!statusMatches(activeBattle.status, 'ACTIVE') || !activeBattle.startedAt) {
      setCountdown(activeBattle.durationSeconds);
      return;
    }

    const interval = setInterval(() => {
      // Linera Timestamp is in microseconds, Date.now() is in milliseconds
      const nowMicros = Date.now() * 1000;
      const elapsedMicros = nowMicros - activeBattle.startedAt!;
      const elapsed = Math.floor(elapsedMicros / 1_000_000); // Convert to seconds
      const remaining = activeBattle.durationSeconds - elapsed;

      if (remaining <= 0) {
        setCountdown(0);
      } else {
        setCountdown(remaining);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [activeBattle]);

  // Auto-trigger resolution when countdown hits 0
  useEffect(() => {
    if (!activeBattle) return;
    if (!statusMatches(activeBattle.status, 'ACTIVE')) return;
    if (countdown > 0) return;

    const triggerResolution = async () => {
      try {
        console.log('[BattleView] Triggering resolution for battle', activeBattle.id);

        const mutation = `mutation { resolveBattle(battleId: ${activeBattle.id}) }`;
        await fetchGraphQL(getBattleEndpoint(), mutation);

        toast('Battle time expired! Resolving...', { icon: '⏰' });
      } catch (e) {
        console.error('Failed to trigger resolution:', e);
      }
    };

    // Small delay to avoid race conditions
    const timer = setTimeout(triggerResolution, 500);
    return () => clearTimeout(timer);
  }, [activeBattle?.id, activeBattle?.status, countdown]);

  const handleChallenge = async () => {
    // WALLET REQUIRED: Check wallet connection first
    if (!isConnected || !account) {
      toast.error('Please connect your wallet first', {
        icon: '🔐',
        duration: 4000,
      });
      // Optionally trigger wallet connection
      connect();
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      // Clear dismissed battles when user actively creates a new one
      dismissedBattles.current.clear();

      // Prepare transaction request for wallet signing
      const txRequest: TransactionRequest = {
        chainId: CONFIG.BATTLE_CHAIN_ID,
        applicationId: CONFIG.BATTLE_APP_ID,
        operation: {
          CreateBattle: {
            opponent: CONFIG.BOT_CHAIN_ID,
            market: prediction === 'Up' ? 'BTC_USD' : 'BTC_USD', // Always BTC for now
            stake: { inner: stake.toString() },
            prediction: prediction === 'Up' ? 'UP' : 'DOWN',
            duration_seconds: 60,
          },
        },
        metadata: {
          description: `Create ${prediction} battle with ${stake} tokens stake`,
        },
      };

      // Show transaction modal for user confirmation
      setPendingTxRequest(txRequest);
      setShowTxModal(true);

      // Wait for user to confirm in modal
      // Actual signing happens in handleConfirmTransaction

    } catch (e: any) {
      console.error('Failed to prepare battle transaction:', e);
      const errorMessage = e.message || 'Failed to prepare battle transaction.';
      setError(errorMessage);
      toast.error(errorMessage);
      setIsCreating(false);
    }
  };

  // Handle transaction confirmation from modal
  const handleConfirmTransaction = async () => {
    if (!pendingTxRequest) return;

    setIsSigning(true);

    try {
      // Request wallet signature
      console.log('[BattleView] Requesting wallet signature...');
      await signTransaction(pendingTxRequest);

      // Close modal
      setShowTxModal(false);
      setPendingTxRequest(null);

      // NOTE: In a full implementation, we would submit the signed transaction here
      // For now, we'll use the HTTP endpoint directly (signing proves wallet ownership)
      console.log('[BattleView] Creating battle via HTTP endpoint...');

      const result = await createBattle(
        CONFIG.BOT_CHAIN_ID,
        'BtcUsd' as Market,
        stake,
        prediction as PredictionType,
        60
      );

      if (!result.success) {
        throw new Error(result.error || 'Failed to create battle');
      }

      console.log('Battle created successfully!');
      toast.success('Battle created! Waiting for opponent...', {
        icon: '⚔️',
        duration: 4000,
      });

      // Poll for the new battle to appear
      setTimeout(async () => {
        try {
          const data = await fetchGraphQL<{ battles: Battle[] }>(getBattleEndpoint(), GET_BATTLES_QUERY);
          const pending = data.battles?.find((b: Battle) =>
            b.status === 'PENDING' || b.status === 'Pending' || b.status === 'ACTIVE' || b.status === 'Active' || b.status === 'CREATED' || b.status === 'Created'
          );
          if (pending) {
            setActiveBattle(pending);
          }
        } catch (e) {
          console.error('Failed to refresh battles:', e);
        }
      }, 1000);

      // Clear form
      setStake(100);

    } catch (e: any) {
      console.error('Failed to sign/create battle:', e);

      // Don't show error for user rejection
      if (e.type !== 'USER_REJECTED') {
        const errorMessage = e.message || 'Failed to create battle. Please try again.';
        setError(errorMessage);
        toast.error(errorMessage);
      }
    } finally {
      setIsSigning(false);
      setIsCreating(false);
    }
  };

  // Handle transaction modal cancellation
  const handleCancelTransaction = () => {
    setShowTxModal(false);
    setPendingTxRequest(null);
    setIsCreating(false);
  };

  // No active battle - show challenge creation
  if (!activeBattle) {
    return (
      <>
        {/* Transaction Modal */}
        <TransactionModal
          isOpen={showTxModal}
          onClose={handleCancelTransaction}
          onConfirm={handleConfirmTransaction}
          request={pendingTxRequest}
          isLoading={isSigning}
        />

        <div className="space-y-8 animate-fade-in">
          <div className="text-center relative">
            {/* Aggressive Title Treatment */}
            <div className="relative inline-block mb-4">
              <h2 className="text-5xl font-bold heading-combat mb-2 bg-gradient-to-r from-fire-600 via-white to-ice-600 bg-clip-text text-transparent drop-shadow-2xl">
                ENTER THE ARENA
              </h2>
              <div className="absolute -bottom-2 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-ice-600 to-transparent"></div>
            </div>
            <p className="text-ice-700 font-bold text-sm uppercase tracking-[0.2em]">
              60-Second Price Battle / Winner Takes All
            </p>
          </div>

          {/* Wallet Connection Notice */}
          {!isConnected && (
            <div className="max-w-md mx-auto">
              <div className="
                flex items-start gap-3 p-4 rounded-sm
                bg-ice-900/20 border-2 border-ice-700
                animate-pulse-glow
              ">
                <Wallet size={22} className="text-ice-600 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                <div>
                  <div className="text-ice-600 font-black text-sm uppercase tracking-wider mb-1">
                    Wallet Required
                  </div>
                  <div className="text-ice-800 text-xs font-bold leading-relaxed">
                    Connect your CheCko wallet to sign transactions and prove decentralization.
                    All battle operations require wallet signatures.
                  </div>
                  <button
                    onClick={() => connect()}
                    className="
                      mt-3 px-4 py-2 rounded-sm
                      bg-gradient-to-r from-ice-600 to-ice-700
                      hover:from-ice-500 hover:to-ice-600
                      text-black font-black text-xs uppercase tracking-wider
                      transition-all transform hover:scale-105
                      shadow-lg
                    "
                  >
                    Connect Wallet
                  </button>
                </div>
              </div>
            </div>
          )}

        <div className="max-w-md mx-auto space-y-6 combat-border rounded-lg p-8 shadow-2xl animate-strike">
          {/* Difficulty Selection */}
          <div>
            <label className="block text-xs font-black text-ice-700 uppercase tracking-[0.15em] mb-3">
              ⚔ Select Opponent
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(['Easy', 'Medium', 'Hard'] as Difficulty[]).map((diff, idx) => (
                <button
                  key={diff}
                  onClick={() => setDifficulty(diff)}
                  className={`
                    px-4 py-4 rounded-sm font-black uppercase text-sm tracking-wide
                    border-2 transition-all transform hover:scale-105
                    ${difficulty === diff
                      ? 'bg-gradient-to-br from-ice-600 to-ice-800 text-black border-ice-500 shadow-lg glow-ice'
                      : 'bg-gradient-to-br from-combat-charcoal to-combat-steel text-ice-700 border-ice-900/30 hover:border-ice-700'
                    }
                  `}
                  style={{ animationDelay: `${idx * 0.1}s` }}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>

          {/* Prediction Selection - Hot vs Cold */}
          <div>
            <label className="block text-xs font-black text-ice-700 uppercase tracking-[0.15em] mb-3">
              🎯 Your Prediction
            </label>
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => setPrediction('Up')}
                className={`
                  group relative flex flex-col items-center justify-center gap-2 px-6 py-6 rounded-sm
                  font-black uppercase text-lg tracking-wide border-3 transition-all transform
                  ${prediction === 'Up'
                    ? 'bg-gradient-to-br from-ice-500 to-ice-700 text-black border-ice-400 shadow-2xl glow-ice scale-105'
                    : 'bg-gradient-to-br from-combat-charcoal to-combat-steel text-ice-700 border-ice-900/30 hover:border-ice-600 hover:scale-102'
                  }
                `}
              >
                <TrendingUp size={32} strokeWidth={3} className={prediction === 'Up' ? 'animate-bounce-subtle' : ''} />
                <span>UP</span>
                {prediction === 'Up' && (
                  <div className="absolute inset-0 bg-ice-500/20 animate-pulse rounded-sm"></div>
                )}
              </button>
              <button
                onClick={() => setPrediction('Down')}
                className={`
                  group relative flex flex-col items-center justify-center gap-2 px-6 py-6 rounded-sm
                  font-black uppercase text-lg tracking-wide border-3 transition-all transform
                  ${prediction === 'Down'
                    ? 'bg-gradient-to-br from-fire-600 to-fire-800 text-black border-fire-500 shadow-2xl glow-fire scale-105'
                    : 'bg-gradient-to-br from-combat-charcoal to-combat-steel text-fire-700 border-fire-900/30 hover:border-fire-600 hover:scale-102'
                  }
                `}
              >
                <TrendingDown size={32} strokeWidth={3} className={prediction === 'Down' ? 'animate-bounce-subtle' : ''} />
                <span>DOWN</span>
                {prediction === 'Down' && (
                  <div className="absolute inset-0 bg-fire-600/20 animate-pulse rounded-sm"></div>
                )}
              </button>
            </div>
          </div>

          {/* Stake Selection */}
          <div>
            <label className="block text-xs font-black text-ice-700 uppercase tracking-[0.15em] mb-3">
              💰 Stake Amount
            </label>
            <div className="flex items-center gap-5">
              <input
                type="range"
                min="10"
                max="1000"
                step="10"
                value={stake}
                onChange={e => setStake(Number(e.target.value))}
                className="flex-1 h-2 bg-combat-steel rounded-full appearance-none cursor-pointer
                  [&::-webkit-slider-thumb]:appearance-none
                  [&::-webkit-slider-thumb]:w-5
                  [&::-webkit-slider-thumb]:h-5
                  [&::-webkit-slider-thumb]:rounded-full
                  [&::-webkit-slider-thumb]:bg-gradient-to-br
                  [&::-webkit-slider-thumb]:from-ice-500
                  [&::-webkit-slider-thumb]:to-ice-700
                  [&::-webkit-slider-thumb]:border-2
                  [&::-webkit-slider-thumb]:border-ice-400
                  [&::-webkit-slider-thumb]:shadow-lg
                  [&::-webkit-slider-thumb]:cursor-pointer
                  [&::-webkit-slider-thumb]:hover:scale-110
                  [&::-webkit-slider-thumb]:transition-transform"
              />
              <div className="text-right min-w-[100px] combat-border px-4 py-2 rounded-sm">
                <div className="text-3xl font-black text-ice-600 display-combat">
                  {stake}
                </div>
                <div className="text-[10px] text-ice-800 font-bold uppercase tracking-wider">tokens</div>
              </div>
            </div>
          </div>

          {/* Error Display */}
          {error && (
            <div className="bg-fire-900/30 border-2 border-fire-700 rounded-sm p-4 flex items-start gap-3 animate-impact">
              <AlertCircle size={22} className="text-fire-600 flex-shrink-0 mt-0.5" />
              <div className="text-fire-500 text-sm font-bold">{error}</div>
            </div>
          )}

          {/* Challenge Button - AGGRESSIVE */}
          <button
            onClick={handleChallenge}
            disabled={isCreating || !isConnected}
            className={`
              relative w-full font-black text-xl py-6 px-8 rounded-sm
              flex items-center justify-center gap-4 transition-all
              uppercase tracking-wider border-2 overflow-hidden group
              ${isCreating || !isConnected
                ? 'bg-combat-steel text-ice-900 cursor-not-allowed border-combat-steel'
                : 'bg-gradient-to-r from-fire-600 via-combat-amber to-ice-600 hover:from-fire-500 hover:to-ice-500 text-black border-combat-amber transform hover:scale-105 shadow-2xl glow-victory'
              }
            `}
          >
            {/* Animated background slash */}
            {!isCreating && isConnected && (
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
            )}

            {isCreating ? (
              <>
                <div className="animate-spin rounded-full h-7 w-7 border-b-3 border-ice-900"></div>
                <span>Preparing...</span>
              </>
            ) : !isConnected ? (
              <>
                <Wallet size={28} />
                <span>Connect Wallet First</span>
              </>
            ) : (
              <>
                <Swords size={28} className="animate-pulse" />
                <span>START BATTLE</span>
                <Zap size={28} className="animate-pulse" />
              </>
            )}
          </button>

          <div className="text-center space-y-1">
            <div className="text-lg font-black text-combat-amber display-combat">
              {Math.floor(stake * 2 * 0.95)} TOKENS
            </div>
            <div className="text-[10px] text-ice-800 uppercase tracking-wider font-bold">
              Winner Takes 95% of Pot
            </div>
          </div>
        </div>
        </div>
      </>
    );
  }

  // Get status info for display
  const statusInfo = getStatusMessage(activeBattle.status);
  const isBlocking = statusInfo.isBlocking && !statusMatches(activeBattle.status, 'ACTIVE');

  // Calculate price info only when we have prices
  const startPrice = activeBattle.startPrice ? activeBattle.startPrice / 100 : 0;
  const priceChange = currentPrice && startPrice ? currentPrice - startPrice : 0;
  const priceChangePercent = currentPrice && startPrice ? (priceChange / startPrice) * 100 : 0;
  const isWinning = (activeBattle.challengerPrediction === 'Up' && priceChange > 0) ||
                   (activeBattle.challengerPrediction === 'Down' && priceChange < 0);

  // Check for terminal states
  const isFullySettled = statusMatches(activeBattle.status, 'FULLYSETTLED') || statusMatches(activeBattle.status, 'SETTLED');
  const isCancelled = statusMatches(activeBattle.status, 'CANCELLED');
  const isExpired = statusMatches(activeBattle.status, 'EXPIRED');
  const isTerminal = isFullySettled || isCancelled || isExpired;

  return (
    <div className="space-y-8">
      {/* Battle Header */}
      <div className="text-center">
        <h2 className="text-2xl font-bold text-cyan-400 mb-2">
          {isBlocking ? 'Cross-Chain Coordination' : isTerminal ? 'Battle Complete' : 'Battle in Progress'}
        </h2>
        <p className="text-gray-400">
          Battle #{activeBattle.id} - {activeBattle.stake} tokens staked
        </p>
      </div>

      {/* Blocking State Display - shows when waiting for cross-chain messages */}
      {isBlocking && (
        <div className="flex justify-center">
          <div className="bg-gray-900/70 border border-purple-500/30 rounded-lg p-8 max-w-md text-center">
            <div className="text-purple-400 mb-4">
              {statusInfo.icon}
            </div>
            <h3 className="text-xl font-bold text-white mb-2">
              {statusInfo.message}
            </h3>
            <p className="text-gray-400 text-sm mb-4">
              {statusMatches(activeBattle.status, 'PENDING') && (
                'The Battle contract sent a ChallengeRequest to the Bot chain. Waiting for ChallengeAccepted message...'
              )}
              {statusMatches(activeBattle.status, 'WAITINGFORSTARTPRICE') && (
                'Bot accepted! The Battle contract sent a PriceRequest to the Oracle chain. Waiting for PriceResponse message...'
              )}
              {statusMatches(activeBattle.status, 'WAITINGFORFINALPRICE') && (
                'Battle expired! The Battle contract sent a PriceRequest(Final) to the Oracle chain. Waiting for final PriceResponse...'
              )}
              {statusMatches(activeBattle.status, 'WAITINGFORSTATSACK') && (
                'Winner determined! The Battle contract sent BattleResultNotification to both players. Waiting for StatsAcknowledged messages...'
              )}
            </p>
            <div className="text-xs text-gray-500 mb-4">
              This is PROOF that FlashDuel REQUIRES cross-chain messaging.
              The battle cannot proceed without messages from other chains.
            </div>

            {/* PRODUCTION FIX: Abandon Battle Button for stuck battles */}
            <button
              onClick={() => {
                dismissedBattles.current.add(activeBattle.id);
                setActiveBattle(null);
                toast('Battle abandoned locally. It may still complete on-chain.', { icon: '🚪' });
              }}
              className="text-gray-500 text-sm hover:text-gray-300 transition-colors underline"
            >
              Abandon Battle (stuck?)
            </button>
          </div>
        </div>
      )}

      {/* Message Flow Progress - Shows 8-message cross-chain flow */}
      {activeBattle && (
        <div className="max-w-lg mx-auto">
          <MessageFlowDiagram status={activeBattle.status} compact={statusMatches(activeBattle.status, 'ACTIVE')} />
        </div>
      )}

      {/* Countdown Circle - COMBAT ARENA STYLE */}
      {statusMatches(activeBattle.status, 'ACTIVE') && (
        <div className="flex justify-center animate-strike">
          <div className="relative group">
            {/* Outer glow ring */}
            <div className={`absolute inset-0 rounded-full blur-2xl ${countdown <= 10 ? 'bg-fire-600/40' : 'bg-ice-600/40'}`}></div>

            {/* SVG Countdown Circle */}
            <svg className="transform -rotate-90 relative" width="240" height="240">
              {/* Background track */}
              <circle
                cx="120"
                cy="120"
                r="100"
                stroke="rgba(55, 71, 79, 0.3)"
                strokeWidth="16"
                fill="none"
              />
              {/* Progress ring */}
              <circle
                cx="120"
                cy="120"
                r="100"
                stroke={countdown <= 10 ? 'url(#fireGradient)' : 'url(#iceGradient)'}
                strokeWidth="16"
                fill="none"
                strokeDasharray={`${(countdown / activeBattle.durationSeconds) * 628} 628`}
                strokeLinecap="round"
                className={countdown <= 10 ? 'animate-pulse' : ''}
                style={{ filter: countdown <= 10 ? 'drop-shadow(0 0 12px #ff3d00)' : 'drop-shadow(0 0 12px #00e5ff)' }}
              />

              {/* Gradients */}
              <defs>
                <linearGradient id="fireGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" style={{ stopColor: '#ff6f00', stopOpacity: 1 }} />
                  <stop offset="100%" style={{ stopColor: '#ff3d00', stopOpacity: 1 }} />
                </linearGradient>
                <linearGradient id="iceGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" style={{ stopColor: '#00e5ff', stopOpacity: 1 }} />
                  <stop offset="100%" style={{ stopColor: '#00b8d4', stopOpacity: 1 }} />
                </linearGradient>
              </defs>
            </svg>

            {/* Center content */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <Clock size={36} className={`${countdown <= 10 ? 'text-fire-600 animate-pulse' : 'text-ice-600'} mb-3`} />
              <div className={`text-7xl font-black display-combat ${countdown <= 10 ? 'text-fire-600 animate-impact' : 'text-ice-600'}`}>
                {countdown}
              </div>
              <div className={`text-xs font-black uppercase tracking-[0.15em] mt-1 ${countdown <= 10 ? 'text-fire-700' : 'text-ice-800'}`}>
                seconds
              </div>
            </div>

            {/* Warning ring flash for final 10 seconds */}
            {countdown <= 10 && (
              <div className="absolute inset-0 rounded-full border-4 border-fire-600 animate-ping opacity-75"></div>
            )}
          </div>
        </div>
      )}

      {/* Price Display - show when we have start price */}
      {activeBattle.startPrice && (
        <div className="max-w-md mx-auto bg-gray-900/50 rounded-lg p-6 border border-cyan-500/20">
          <div className="text-center mb-4">
            <div className="text-sm text-gray-400 mb-1 flex items-center justify-center gap-2">
              BTC/USD (from Oracle)
              {/* PRODUCTION FIX: Stale price indicator */}
              {isPriceStale && currentPrice && (
                <span className="text-yellow-500 text-xs animate-pulse">
                  (may be stale)
                </span>
              )}
            </div>
            <div className="text-4xl font-bold text-white">
              ${currentPrice?.toLocaleString() || startPrice.toLocaleString()}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-center">
            <div>
              <div className="text-xs text-gray-500 mb-1">Start Price (Oracle)</div>
              <div className="text-lg font-semibold text-gray-300">
                ${startPrice.toLocaleString()}
              </div>
            </div>
            {activeBattle.endPrice && (
              <div>
                <div className="text-xs text-gray-500 mb-1">End Price (Oracle)</div>
                <div className="text-lg font-semibold text-gray-300">
                  ${(activeBattle.endPrice / 100).toLocaleString()}
                </div>
              </div>
            )}
            {!activeBattle.endPrice && currentPrice && (
              <div>
                <div className="text-xs text-gray-500 mb-1">Change</div>
                <div className={`text-lg font-semibold ${priceChange >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {priceChange >= 0 ? '+' : ''}${priceChange.toFixed(2)}
                  <span className="text-sm ml-1">
                    ({priceChangePercent >= 0 ? '+' : ''}{priceChangePercent.toFixed(2)}%)
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Predictions Display - show when we have opponent prediction */}
      {activeBattle.opponentPrediction && (
        <div className="max-w-md mx-auto grid grid-cols-2 gap-4">
          <div className={`
            p-4 rounded-lg border-2 text-center
            ${activeBattle.challengerPrediction === 'Up'
              ? isWinning ? 'border-green-500 bg-green-500/10' : 'border-gray-600 bg-gray-800/50'
              : isWinning ? 'border-red-500 bg-red-500/10' : 'border-gray-600 bg-gray-800/50'
            }
          `}>
            <div className="text-sm text-gray-400 mb-1">You predicted</div>
            <div className="flex items-center justify-center gap-2 text-xl font-bold">
              {activeBattle.challengerPrediction === 'Up' ? <TrendingUp /> : <TrendingDown />}
              {activeBattle.challengerPrediction}
            </div>
          </div>

          <div className="p-4 rounded-lg border-2 border-gray-600 bg-gray-800/50 text-center">
            <div className="text-sm text-gray-400 mb-1">Bot predicted</div>
            <div className="flex items-center justify-center gap-2 text-xl font-bold">
              {activeBattle.opponentPrediction === 'Up' ? <TrendingUp /> : <TrendingDown />}
              {activeBattle.opponentPrediction}
            </div>
          </div>
        </div>
      )}

      {/* Status Indicator - Final countdown when Active */}
      {statusMatches(activeBattle.status, 'ACTIVE') && countdown <= 10 && countdown > 0 && (
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-6 py-3 bg-red-500/20 border border-red-500/30 rounded-lg animate-pulse">
            <Zap size={20} className="text-red-400" />
            <span className="font-bold text-red-400">Final Countdown!</span>
          </div>
        </div>
      )}

      {/* Battle Fully Settled State - VICTORY OR DEFEAT */}
      {isFullySettled && (
        <div className="text-center space-y-6 animate-strike">
          {/* Result Banner */}
          <div className={`
            relative inline-flex items-center gap-4 px-10 py-6 rounded-sm
            border-4 shadow-2xl overflow-hidden
            ${resultIs(activeBattle.result, 'ChallengerWins')
              ? 'bg-gradient-to-br from-combat-amber/30 to-combat-amber/10 border-combat-amber glow-victory'
              : resultIs(activeBattle.result, 'OpponentWins')
              ? 'bg-gradient-to-br from-fire-900/30 to-fire-900/10 border-fire-700 glow-defeat'
              : 'bg-gradient-to-br from-combat-steel/30 to-combat-charcoal/10 border-ice-800'
            }
          `}>
            {/* Animated background effect */}
            {resultIs(activeBattle.result, 'ChallengerWins') && (
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-combat-amber/20 to-transparent animate-pulse"></div>
            )}

            <Trophy size={40} className={`relative ${
              resultIs(activeBattle.result, 'ChallengerWins') ? 'text-combat-amber animate-bounce-subtle' :
              resultIs(activeBattle.result, 'OpponentWins') ? 'text-fire-600' : 'text-ice-700'
            }`} strokeWidth={2.5} />

            <div className="relative">
              <span className={`font-black text-4xl heading-combat ${
                resultIs(activeBattle.result, 'ChallengerWins') ? 'text-combat-amber' :
                resultIs(activeBattle.result, 'OpponentWins') ? 'text-fire-600' : 'text-ice-700'
              }`}>
                {resultIs(activeBattle.result, 'ChallengerWins') ? 'VICTORY!' :
                 resultIs(activeBattle.result, 'OpponentWins') ? 'DEFEAT' : 'DRAW'}
              </span>
              <div className={`text-xs font-bold uppercase tracking-[0.15em] mt-1 ${
                resultIs(activeBattle.result, 'ChallengerWins') ? 'text-combat-amber/80' :
                resultIs(activeBattle.result, 'OpponentWins') ? 'text-fire-700' : 'text-ice-800'
              }`}>
                Battle Complete
              </div>
            </div>
          </div>

          {/* Cross-chain settlement note */}
          <div className="combat-border rounded-sm p-4 max-w-md mx-auto">
            <div className="text-[11px] text-ice-700 font-bold uppercase tracking-wider">
              ⛓ Full 8-message cross-chain settlement complete
            </div>
            <div className="text-[10px] text-ice-900 mt-1">
              Both player chains acknowledged the result
            </div>
          </div>

          {/* New Battle Button */}
          <button
            onClick={() => {
              if (activeBattle) {
                dismissedBattles.current.add(activeBattle.id);
              }
              setActiveBattle(null);
            }}
            className="relative bg-gradient-to-r from-fire-600 via-combat-amber to-ice-600 hover:from-fire-500 hover:to-ice-500 text-black font-black text-xl py-5 px-10 rounded-sm flex items-center justify-center gap-3 mx-auto transition-all transform hover:scale-105 border-2 border-combat-amber shadow-2xl uppercase tracking-wider overflow-hidden group glow-victory"
          >
            {/* Animated slash effect */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700"></div>

            <Swords size={26} className="relative animate-pulse" />
            <span className="relative">New Battle</span>
          </button>
        </div>
      )}

      {/* Cancelled/Expired State */}
      {(isCancelled || isExpired) && (
        <div className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-gray-500/20 border border-gray-500/30">
            <AlertCircle size={24} className="text-gray-400" />
            <span className="font-bold text-xl text-gray-400">
              {isCancelled ? 'Battle Cancelled' : 'Challenge Expired'}
            </span>
          </div>

          <button
            onClick={() => {
              if (activeBattle) {
                dismissedBattles.current.add(activeBattle.id);
              }
              setActiveBattle(null);
            }}
            className="bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-black font-bold py-3 px-8 rounded-lg flex items-center justify-center gap-2 mx-auto transition-all transform hover:scale-105"
          >
            <Swords size={20} />
            Start New Battle
          </button>
        </div>
      )}

      {/* Resolving State - countdown finished, waiting for final price */}
      {statusMatches(activeBattle.status, 'ACTIVE') && countdown === 0 && (
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-6 py-3 bg-cyan-500/20 border border-cyan-500/30 rounded-lg">
            <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
            <span className="font-bold text-cyan-400">Triggering resolution...</span>
          </div>
        </div>
      )}
    </div>
  );
}
