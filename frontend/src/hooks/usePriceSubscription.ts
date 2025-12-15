/**
 * usePriceSubscription Hook
 *
 * Real-time oracle price updates via WebSocket subscription.
 * Features:
 * - Automatic subscription to price updates for multiple markets
 * - Graceful fallback to polling when WebSocket unavailable
 * - Type-safe price update validation
 * - Automatic cleanup on unmount
 *
 * Usage:
 * ```tsx
 * const { prices, isLive, lastUpdate } = usePriceSubscription(['BTC_USD', 'ETH_USD']);
 * ```
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useSubscription } from '../contexts/SubscriptionContext';
import { createTopicKey } from '../lib/subscriptions/manager';
import {
  PriceUpdateSchema,
  validateSubscriptionMessage,
} from '../lib/subscriptions/schemas';
import { fetchGraphQL } from '../lib/graphqlClient';
import { getOracleEndpoint } from '../config';

const PRICE_SUBSCRIPTION_QUERY = `
  subscription PriceUpdates($market: String!) {
    priceUpdate(market: $market) {
      market
      price
      timestamp
      source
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

export interface PriceData {
  market: string;
  price: number;
  timestamp: number;
  source?: string;
}

export interface UsePriceSubscriptionOptions {
  /**
   * Enable polling fallback when WebSocket unavailable
   */
  enablePollingFallback?: boolean;

  /**
   * Polling interval in milliseconds (default: 2000ms)
   */
  pollingInterval?: number;

  /**
   * Auto-fetch initial prices
   */
  autoFetch?: boolean;
}

export interface UsePriceSubscriptionResult {
  prices: Record<string, PriceData>;
  isLive: boolean;
  isLoading: boolean;
  lastUpdate: number | null;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Subscribe to real-time oracle price updates
 */
export function usePriceSubscription(
  markets: string[] = ['BTC_USD'],
  options: UsePriceSubscriptionOptions = {}
): UsePriceSubscriptionResult {
  const {
    enablePollingFallback = true,
    pollingInterval = 2000,
    autoFetch = true,
  } = options;

  const { oracleManager, oracleConnectionState } = useSubscription();

  const [prices, setPrices] = useState<Record<string, PriceData>>({});
  const [isLoading, setIsLoading] = useState(autoFetch);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pollingTimerRef = useRef<number | null>(null);
  const unsubscribeFnsRef = useRef<Map<string, () => void>>(new Map());

  // Check if WebSocket is connected and working
  const isWebSocketAvailable = oracleConnectionState === 'connected' && oracleManager !== null;

  /**
   * Fetch price from Oracle GraphQL API (polling fallback)
   */
  const fetchPrice = useCallback(async (market: string) => {
    try {
      const data = await fetchGraphQL<{ price: PriceData }>(
        getOracleEndpoint(),
        GET_PRICE_QUERY,
        { market }
      );

      if (data.price) {
        setPrices(prev => ({
          ...prev,
          [market]: data.price,
        }));
        setLastUpdate(Date.now());
      }
    } catch (err) {
      console.error(`[usePriceSubscription] Failed to fetch price for ${market}:`, err);
    }
  }, []);

  /**
   * Fetch all prices
   */
  const fetchAllPrices = useCallback(async () => {
    try {
      setError(null);
      await Promise.all(markets.map(market => fetchPrice(market)));
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch prices';
      console.error('[usePriceSubscription] Fetch error:', err);
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [markets, fetchPrice]);

  /**
   * Create subscription update handler for a specific market
   */
  const createSubscriptionHandler = useCallback((market: string) => {
    return (data: unknown) => {
      // Extract price update from GraphQL response
      const priceUpdateData = (data as any)?.priceUpdate;

      if (!priceUpdateData) {
        return;
      }

      // Validate update with Zod schema
      const validated = validateSubscriptionMessage(
        priceUpdateData,
        PriceUpdateSchema,
        `price update for ${market}`
      );

      if (!validated) {
        return;
      }

      // Update price state
      setPrices(prev => ({
        ...prev,
        [market]: {
          market: validated.market,
          price: validated.price,
          timestamp: validated.timestamp,
          source: validated.source,
        },
      }));
      setLastUpdate(Date.now());
    };
  }, []);

  /**
   * Handle subscription error
   */
  const handleSubscriptionError = useCallback((market: string) => {
    return (err: Error) => {
      console.error(`[usePriceSubscription] Subscription error for ${market}:`, err);
      setError(err.message);
    };
  }, []);

  // Initial fetch
  useEffect(() => {
    if (autoFetch && markets.length > 0) {
      fetchAllPrices();
    }
  }, [autoFetch, markets.length, fetchAllPrices]);

  // Setup WebSocket subscriptions for each market
  useEffect(() => {
    if (markets.length === 0 || !isWebSocketAvailable || !oracleManager) {
      return;
    }

    console.log('[usePriceSubscription] Subscribing to price updates:', markets);

    // Subscribe to each market
    markets.forEach(market => {
      const topic = createTopicKey('priceUpdate', { market });

      oracleManager
        .subscribe(
          topic,
          PRICE_SUBSCRIPTION_QUERY,
          { market },
          createSubscriptionHandler(market),
          handleSubscriptionError(market)
        )
        .then(unsubscribe => {
          unsubscribeFnsRef.current.set(market, unsubscribe);
        })
        .catch(err => {
          console.error(`[usePriceSubscription] Failed to subscribe to ${market}:`, err);
        });
    });

    // Cleanup
    return () => {
      console.log('[usePriceSubscription] Unsubscribing from price updates');
      unsubscribeFnsRef.current.forEach((unsubscribe, market) => {
        console.log(`[usePriceSubscription] Unsubscribing from ${market}`);
        unsubscribe();
      });
      unsubscribeFnsRef.current.clear();
    };
  }, [markets, isWebSocketAvailable, oracleManager, createSubscriptionHandler, handleSubscriptionError]);

  // Setup polling fallback
  useEffect(() => {
    // Don't poll if WebSocket is available
    if (isWebSocketAvailable) {
      if (pollingTimerRef.current !== null) {
        clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
        console.log('[usePriceSubscription] Stopping polling (WebSocket available)');
      }
      return;
    }

    // Don't poll if not enabled
    if (!enablePollingFallback || markets.length === 0) {
      return;
    }

    console.log(`[usePriceSubscription] Starting polling fallback (interval: ${pollingInterval}ms)`);

    // Start polling
    pollingTimerRef.current = window.setInterval(() => {
      fetchAllPrices();
    }, pollingInterval);

    // Cleanup
    return () => {
      if (pollingTimerRef.current !== null) {
        clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
      }
    };
  }, [isWebSocketAvailable, enablePollingFallback, markets.length, pollingInterval, fetchAllPrices]);

  return {
    prices,
    isLive: isWebSocketAvailable && markets.length > 0,
    isLoading,
    lastUpdate,
    error,
    refetch: fetchAllPrices,
  };
}
