/**
 * useBattleSubscription Hook
 *
 * Real-time battle state updates via WebSocket subscription.
 * Features:
 * - Automatic subscription to battle updates
 * - Graceful fallback to polling when WebSocket unavailable
 * - Type-safe battle state updates
 * - Automatic cleanup on unmount
 *
 * Usage:
 * ```tsx
 * const { battle, isLive, isLoading, error } = useBattleSubscription(battleId);
 * ```
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useSubscription } from '../contexts/SubscriptionContext';
import { createTopicKey } from '../lib/subscriptions/manager';
import {
  BattleUpdateSchema,
  validateSubscriptionMessage,
} from '../lib/subscriptions/schemas';
import { fetchGraphQL } from '../lib/graphqlClient';
import { getBattleEndpoint } from '../config';
import type { Battle } from '../lib/graphql';

const BATTLE_SUBSCRIPTION_QUERY = `
  subscription BattleUpdates($battleId: Int!) {
    battleUpdate(id: $battleId) {
      id
      status
      countdown
      startPrice
      currentPrice
      endPrice
      result
      startedAt
    }
  }
`;

const GET_BATTLE_QUERY = `
  query GetBattle($battleId: Int!) {
    battle(id: $battleId) {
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

export interface UseBattleSubscriptionOptions {
  /**
   * Enable polling fallback when WebSocket unavailable
   */
  enablePollingFallback?: boolean;

  /**
   * Polling interval in milliseconds (default: 1000ms)
   */
  pollingInterval?: number;

  /**
   * Auto-fetch initial battle state
   */
  autoFetch?: boolean;
}

export interface UseBattleSubscriptionResult {
  battle: Battle | null;
  isLive: boolean;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Subscribe to real-time battle state updates
 */
export function useBattleSubscription(
  battleId: number | null,
  options: UseBattleSubscriptionOptions = {}
): UseBattleSubscriptionResult {
  const {
    enablePollingFallback = true,
    pollingInterval = 1000,
    autoFetch = true,
  } = options;

  const { battleManager, battleConnectionState } = useSubscription();

  const [battle, setBattle] = useState<Battle | null>(null);
  const [isLoading, setIsLoading] = useState(autoFetch);
  const [error, setError] = useState<string | null>(null);

  const pollingTimerRef = useRef<number | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  // Check if WebSocket is connected and working
  const isWebSocketAvailable = battleConnectionState === 'connected' && battleManager !== null;

  /**
   * Fetch battle state from GraphQL API (polling fallback)
   */
  const fetchBattle = useCallback(async () => {
    if (battleId === null) {
      setBattle(null);
      setIsLoading(false);
      return;
    }

    try {
      setError(null);
      const data = await fetchGraphQL<{ battle: Battle }>(
        getBattleEndpoint(),
        GET_BATTLE_QUERY,
        { battleId }
      );

      if (data.battle) {
        setBattle(data.battle);
      } else {
        setError('Battle not found');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch battle';
      console.error('[useBattleSubscription] Fetch error:', err);
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [battleId]);

  /**
   * Handle subscription update
   */
  const handleSubscriptionUpdate = useCallback((data: unknown) => {
    // Extract battle update from GraphQL response
    const battleUpdateData = (data as any)?.battleUpdate;

    if (!battleUpdateData) {
      return;
    }

    // Validate update with Zod schema
    const validated = validateSubscriptionMessage(
      battleUpdateData,
      BattleUpdateSchema,
      'battle update'
    );

    if (!validated) {
      return;
    }

    // Merge update with existing battle state
    setBattle(prev => {
      if (!prev) return null;

      return {
        ...prev,
        status: validated.status,
        startPrice: validated.startPrice ?? prev.startPrice,
        endPrice: validated.endPrice ?? prev.endPrice,
        result: validated.result ?? prev.result,
        startedAt: validated.startedAt ?? prev.startedAt,
      };
    });
  }, []);

  /**
   * Handle subscription error
   */
  const handleSubscriptionError = useCallback((err: Error) => {
    console.error('[useBattleSubscription] Subscription error:', err);
    setError(err.message);
  }, []);

  // Initial fetch
  useEffect(() => {
    if (autoFetch && battleId !== null) {
      fetchBattle();
    }
  }, [autoFetch, battleId, fetchBattle]);

  // Setup WebSocket subscription
  useEffect(() => {
    if (battleId === null || !isWebSocketAvailable || !battleManager) {
      return;
    }

    const topic = createTopicKey('battleUpdate', { battleId });

    console.log(`[useBattleSubscription] Subscribing to battle ${battleId} updates`);

    // Subscribe to battle updates
    battleManager
      .subscribe(
        topic,
        BATTLE_SUBSCRIPTION_QUERY,
        { battleId },
        handleSubscriptionUpdate,
        handleSubscriptionError
      )
      .then(unsubscribe => {
        unsubscribeRef.current = unsubscribe;
      })
      .catch(err => {
        console.error('[useBattleSubscription] Failed to subscribe:', err);
        setError(err.message);
      });

    // Cleanup
    return () => {
      if (unsubscribeRef.current) {
        console.log(`[useBattleSubscription] Unsubscribing from battle ${battleId}`);
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
    };
  }, [battleId, isWebSocketAvailable, battleManager, handleSubscriptionUpdate, handleSubscriptionError]);

  // Setup polling fallback
  useEffect(() => {
    // Don't poll if WebSocket is available
    if (isWebSocketAvailable) {
      if (pollingTimerRef.current !== null) {
        clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
        console.log('[useBattleSubscription] Stopping polling (WebSocket available)');
      }
      return;
    }

    // Don't poll if not enabled
    if (!enablePollingFallback || battleId === null) {
      return;
    }

    console.log(`[useBattleSubscription] Starting polling fallback (interval: ${pollingInterval}ms)`);

    // Start polling
    pollingTimerRef.current = window.setInterval(() => {
      fetchBattle();
    }, pollingInterval);

    // Cleanup
    return () => {
      if (pollingTimerRef.current !== null) {
        clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
      }
    };
  }, [isWebSocketAvailable, enablePollingFallback, battleId, pollingInterval, fetchBattle]);

  return {
    battle,
    isLive: isWebSocketAvailable && battleId !== null,
    isLoading,
    error,
    refetch: fetchBattle,
  };
}
