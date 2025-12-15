/**
 * BattleView.tsx - EXAMPLE INTEGRATION
 * This file shows how to integrate Victory Screen, Price Chart, and Share Modal
 *
 * Key changes marked with // ===== ONBOARDING =====
 */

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

// ===== ONBOARDING IMPORTS =====
import { VictoryScreen } from './battle/VictoryScreen';
import { PriceChart } from './battle/PriceChart';
import { ShareModal } from './modals/ShareModal';
import type { BattleShareData } from '../lib/shareUtils';
// ==============================

// ... existing query strings and helper functions ...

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

  // ===== ONBOARDING STATE =====
  const [showVictoryScreen, setShowVictoryScreen] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  // ============================

  const isPriceStale = Date.now() - priceLastUpdated > 10000;

  // ... existing useEffects for polling, price, countdown, etc. ...

  // ===== ONBOARDING: Auto-show victory screen when battle completes =====
  useEffect(() => {
    if (!activeBattle) return;

    const isFullySettled = statusMatches(activeBattle.status, 'FULLYSETTLED') ||
                           statusMatches(activeBattle.status, 'SETTLED');

    if (isFullySettled && !showVictoryScreen) {
      // Small delay for drama
      setTimeout(() => setShowVictoryScreen(true), 500);
    }
  }, [activeBattle, showVictoryScreen]);
  // ======================================================================

  // ===== ONBOARDING: Prepare share data =====
  const shareData: BattleShareData | null = activeBattle && activeBattle.endPrice ? {
    battleId: activeBattle.id,
    result: resultIs(activeBattle.result, 'ChallengerWins') ? 'victory'
          : resultIs(activeBattle.result, 'OpponentWins') ? 'defeat'
          : 'draw',
    priceStart: activeBattle.startPrice / 100,
    priceEnd: activeBattle.endPrice / 100,
    prediction: activeBattle.challengerPrediction as 'Up' | 'Down',
    stake: activeBattle.stake,
    tokensWon: resultIs(activeBattle.result, 'ChallengerWins')
      ? Math.floor(activeBattle.stake * 2 * 0.95)
      : undefined,
  } : null;
  // ==========================================

  // ... existing handleChallenge, handleConfirmTransaction, etc. ...

  // No active battle - show challenge creation
  if (!activeBattle) {
    return (
      <>
        <TransactionModal
          isOpen={showTxModal}
          onClose={handleCancelTransaction}
          onConfirm={handleConfirmTransaction}
          request={pendingTxRequest}
          isLoading={isSigning}
        />

        {/* ===== ONBOARDING: Add data-tutorial attribute ===== */}
        <div className="space-y-8 animate-fade-in">
          <div className="text-center relative">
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

          {!isConnected && (
            <div className="max-w-md mx-auto">
              <div className="flex items-start gap-3 p-4 rounded-sm bg-ice-900/20 border-2 border-ice-700 animate-pulse-glow">
                <Wallet size={22} className="text-ice-600 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                <div>
                  <div className="text-ice-600 font-black text-sm uppercase tracking-wider mb-1">
                    Wallet Required
                  </div>
                  <div className="text-ice-800 text-xs font-bold leading-relaxed">
                    Connect your CheCko wallet to sign transactions and prove decentralization.
                  </div>
                  <button
                    onClick={() => connect()}
                    className="mt-3 px-4 py-2 rounded-sm bg-gradient-to-r from-ice-600 to-ice-700 hover:from-ice-500 hover:to-ice-600 text-black font-black text-xs uppercase tracking-wider transition-all transform hover:scale-105 shadow-lg"
                    data-tutorial="wallet-button"
                  >
                    Connect Wallet
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="max-w-md mx-auto space-y-6 combat-border rounded-lg p-8 shadow-2xl animate-strike">
            {/* ... existing difficulty, prediction, stake UI ... */}

            {/* ===== ONBOARDING: Add data-tutorial to prediction buttons ===== */}
            <div data-tutorial="prediction-buttons">
              <label className="block text-xs font-black text-ice-700 uppercase tracking-[0.15em] mb-3">
                🎯 Your Prediction
              </label>
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => setPrediction('Up')}
                  className={`/* existing styles */`}
                >
                  <TrendingUp size={32} strokeWidth={3} />
                  <span>UP</span>
                </button>
                <button
                  onClick={() => setPrediction('Down')}
                  className={`/* existing styles */`}
                >
                  <TrendingDown size={32} strokeWidth={3} />
                  <span>DOWN</span>
                </button>
              </div>
            </div>
            {/* =============================================================== */}

            {/* ... rest of form ... */}
          </div>
        </div>
      </>
    );
  }

  // ... existing battle status checks ...

  return (
    <div className="space-y-8">
      {/* ===== ONBOARDING: Victory Screen ===== */}
      {activeBattle && shareData && (
        <VictoryScreen
          battle={activeBattle}
          isOpen={showVictoryScreen}
          onClose={() => {
            setShowVictoryScreen(false);
            // Don't auto-clear battle - let user dismiss manually
          }}
          onShare={() => {
            setShowShareModal(true);
          }}
          onNewBattle={() => {
            setShowVictoryScreen(false);
            dismissedBattles.current.add(activeBattle.id);
            setActiveBattle(null);
          }}
        />
      )}

      {/* ===== ONBOARDING: Share Modal ===== */}
      {shareData && (
        <ShareModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          data={shareData}
        />
      )}
      {/* =================================== */}

      {/* Battle Header */}
      <div className="text-center">
        <h2 className="text-2xl font-bold text-cyan-400 mb-2">
          {isBlocking ? 'Cross-Chain Coordination' : isTerminal ? 'Battle Complete' : 'Battle in Progress'}
        </h2>
        <p className="text-gray-400">
          Battle #{activeBattle.id} - {activeBattle.stake} tokens staked
        </p>
      </div>

      {/* ... existing blocking state, message flow, countdown circle ... */}

      {/* ===== ONBOARDING: Price Chart during active battles ===== */}
      {statusMatches(activeBattle.status, 'ACTIVE') &&
       activeBattle.startPrice && (
        <PriceChart
          startPrice={activeBattle.startPrice / 100}
          currentPrice={currentPrice || activeBattle.startPrice / 100}
          endPrice={activeBattle.endPrice ? activeBattle.endPrice / 100 : undefined}
          prediction={activeBattle.challengerPrediction as 'Up' | 'Down'}
          className="mb-6"
        />
      )}
      {/* ========================================================= */}

      {/* ... existing price display, predictions, status indicators ... */}

      {/* Note: Keep existing Victory logic for confetti, but Victory Screen now handles UI */}

      {/* ... rest of battle UI ... */}
    </div>
  );
}

// Helper functions...
const statusMatches = (status: string, target: string): boolean => {
  const normalized = status.toUpperCase().replace(/_/g, '');
  const targetNormalized = target.toUpperCase().replace(/_/g, '');
  return normalized === targetNormalized || normalized.includes(targetNormalized);
};

const resultIs = (result: string | null | undefined, target: 'ChallengerWins' | 'OpponentWins' | 'Draw'): boolean => {
  if (!result) return false;
  const normalized = result.toUpperCase().replace(/_/g, '');
  const targetNormalized = target.toUpperCase();
  return normalized === targetNormalized;
};
