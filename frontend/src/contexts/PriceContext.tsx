import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { fetchAllPrices, type CryptoSymbol, type MarketPrice } from '../lib/priceService';

interface PriceContextType {
  prices: Record<CryptoSymbol, MarketPrice | null>;
  isLoading: boolean;
  lastUpdate: number | null;
  error: string | null;
  refetch: () => Promise<void>;
}

const PriceContext = createContext<PriceContextType | undefined>(undefined);

interface PriceProviderProps {
  children: ReactNode;
  /**
   * Fetch interval in milliseconds (default: 5000ms = 5s)
   */
  fetchInterval?: number;
}

/**
 * PriceProvider - Real-time crypto price updates
 *
 * Features:
 * - Fetches BTC, ETH, SOL prices every 5 seconds
 * - Automatic retry on failure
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
export function PriceProvider({ children, fetchInterval = 5000 }: PriceProviderProps) {
  const [prices, setPrices] = useState<Record<CryptoSymbol, MarketPrice | null>>({
    BTC: null,
    ETH: null,
    SOL: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchPrices = useCallback(async () => {
    try {
      setError(null);
      const newPrices = await fetchAllPrices();

      // Check if at least one price was fetched successfully
      const hasAnyPrice = Object.values(newPrices).some(price => price !== null);

      if (!hasAnyPrice) {
        setError('Failed to fetch prices from all sources');
      } else {
        setPrices(newPrices);
        setLastUpdate(Date.now());
      }
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch prices';
      console.error('Price fetch error:', err);
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial fetch on mount
  useEffect(() => {
    fetchPrices();
  }, [fetchPrices]);

  // Set up polling interval
  useEffect(() => {
    const intervalId = setInterval(() => {
      fetchPrices();
    }, fetchInterval);

    return () => clearInterval(intervalId);
  }, [fetchPrices, fetchInterval]);

  const value: PriceContextType = {
    prices,
    isLoading,
    lastUpdate,
    error,
    refetch: fetchPrices,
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
 * const { prices, isLoading, lastUpdate } = usePrices();
 *
 * if (isLoading) return <div>Loading prices...</div>;
 *
 * return (
 *   <div>
 *     BTC: ${prices.BTC?.price.toLocaleString()}
 *     Last update: {new Date(lastUpdate).toLocaleTimeString()}
 *   </div>
 * );
 * ```
 */
export function usePrices() {
  const context = useContext(PriceContext);
  if (!context) {
    throw new Error('usePrices must be used within a PriceProvider');
  }
  return context;
}
