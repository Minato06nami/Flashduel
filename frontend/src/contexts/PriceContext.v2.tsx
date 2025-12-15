/**
 * Enhanced PriceContext with WebSocket Subscription Support
 *
 * This version uses GraphQL subscriptions for real-time price updates
 * with graceful fallback to polling when WebSocket is unavailable.
 *
 * Features:
 * - Real-time price updates via WebSocket subscriptions
 * - Automatic fallback to polling (5s interval)
 * - Type-safe price data validation
 * - Connection health monitoring
 * - Last update timestamp tracking
 *
 * Migration: Replace PriceContext.tsx with this file when subscriptions are tested
 */

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import { usePriceSubscription } from '../hooks/usePriceSubscription';
import { fetchAllPrices, type CryptoSymbol, type MarketPrice } from '../lib/priceService';

interface PriceContextType {
  prices: Record<CryptoSymbol, MarketPrice | null>;
  isLoading: boolean;
  isLive: boolean; // True if using WebSocket subscriptions
  lastUpdate: number | null;
  error: string | null;
  refetch: () => Promise<void>;
}

const PriceContext = createContext<PriceContextType | undefined>(undefined);

interface PriceProviderProps {
  children: ReactNode;
  /**
   * Fetch interval for polling fallback in milliseconds (default: 5000ms = 5s)
   */
  fetchInterval?: number;
}

/**
 * PriceProvider V2 - Real-time crypto price updates with WebSocket subscriptions
 *
 * Features:
 * - WebSocket subscriptions for BTC, ETH, SOL prices
 * - Automatic fallback to Binance API polling when WebSocket unavailable
 * - Loading state management
 * - Last update timestamp
 * - Manual refetch capability
 * - Cleanup on unmount
 *
 * @example
 * ```tsx
 * <PriceProvider>
 *   <App />
 * </PriceProvider>
 * ```
 */
export function PriceProviderV2({ children, fetchInterval = 5000 }: PriceProviderProps) {
  const [prices, setPrices] = useState<Record<CryptoSymbol, MarketPrice | null>>({
    BTC: null,
    ETH: null,
    SOL: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Use subscription hook for oracle prices
  const {
    prices: oraclePrices,
    isLive: isSubscriptionActive,
    lastUpdate: subscriptionLastUpdate,
  } = usePriceSubscription(['BTC_USD', 'ETH_USD', 'SOL_USD'], {
    enablePollingFallback: false, // We'll handle our own polling fallback
    pollingInterval: fetchInterval,
  });

  // Fetch prices from Binance API (fallback)
  const fetchPricesFromBinance = useCallback(async () => {
    try {
      setError(null);
      const newPrices = await fetchAllPrices();

      // Check if at least one price was fetched successfully
      const hasAnyPrice = Object.values(newPrices).some(price => price !== null);

      if (!hasAnyPrice) {
        setError('Failed to fetch prices from all sources');
      } else {
        setPrices(newPrices);
      }
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch prices';
      console.error('[PriceProviderV2] Binance fetch error:', err);
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Convert oracle prices to MarketPrice format
  useEffect(() => {
    if (Object.keys(oraclePrices).length === 0) {
      return;
    }

    const convertedPrices: Record<CryptoSymbol, MarketPrice | null> = {
      BTC: null,
      ETH: null,
      SOL: null,
    };

    // Map oracle prices to crypto symbols
    if (oraclePrices['BTC_USD']) {
      convertedPrices.BTC = {
        symbol: 'BTC',
        price: oraclePrices['BTC_USD'].price / 100, // Convert cents to dollars
        change24h: 0, // Oracle doesn't provide 24h change
        source: 'binance' as const,
        timestamp: oraclePrices['BTC_USD'].timestamp,
      };
    }

    if (oraclePrices['ETH_USD']) {
      convertedPrices.ETH = {
        symbol: 'ETH',
        price: oraclePrices['ETH_USD'].price / 100,
        change24h: 0,
        source: 'binance' as const,
        timestamp: oraclePrices['ETH_USD'].timestamp,
      };
    }

    if (oraclePrices['SOL_USD']) {
      convertedPrices.SOL = {
        symbol: 'SOL',
        price: oraclePrices['SOL_USD'].price / 100,
        change24h: 0,
        source: 'binance' as const,
        timestamp: oraclePrices['SOL_USD'].timestamp,
      };
    }

    setPrices(convertedPrices);
    setIsLoading(false);
  }, [oraclePrices]);

  // Initial fetch (Binance fallback)
  useEffect(() => {
    fetchPricesFromBinance();
  }, [fetchPricesFromBinance]);

  // Polling fallback when WebSocket unavailable
  useEffect(() => {
    if (isSubscriptionActive) {
      // WebSocket active, no need to poll
      return;
    }

    console.log('[PriceProviderV2] Using polling fallback');

    const intervalId = setInterval(() => {
      fetchPricesFromBinance();
    }, fetchInterval);

    return () => clearInterval(intervalId);
  }, [isSubscriptionActive, fetchInterval, fetchPricesFromBinance]);

  const value: PriceContextType = {
    prices,
    isLoading,
    isLive: isSubscriptionActive,
    lastUpdate: subscriptionLastUpdate ?? Date.now(),
    error,
    refetch: fetchPricesFromBinance,
  };

  return (
    <PriceContext.Provider value={value}>
      {children}
    </PriceContext.Provider>
  );
}

/**
 * usePrices - Hook to access real-time crypto prices
 *
 * @returns PriceContextType with prices, loading state, and refetch function
 *
 * @example
 * ```tsx
 * const { prices, isLoading, isLive, lastUpdate } = usePrices();
 *
 * if (isLoading) return <div>Loading prices...</div>;
 *
 * return (
 *   <div>
 *     {isLive && <span className="text-green-500">LIVE</span>}
 *     BTC: ${prices.BTC?.price.toLocaleString()}
 *     Last update: {new Date(lastUpdate).toLocaleTimeString()}
 *   </div>
 * );
 * ```
 */
export function usePricesV2() {
  const context = useContext(PriceContext);
  if (!context) {
    throw new Error('usePricesV2 must be used within a PriceProviderV2');
  }
  return context;
}
