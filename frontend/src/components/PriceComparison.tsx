import { Globe, Database, TrendingUp, TrendingDown } from 'lucide-react';
import { usePrices } from '../contexts/PriceContext';
import type { CryptoSymbol } from '../lib/priceService';

interface PriceComparisonProps {
  /**
   * Crypto symbol to display
   */
  symbol: CryptoSymbol;

  /**
   * Oracle price (on-chain authoritative price)
   */
  oraclePrice: number;

  /**
   * Show price difference calculation
   */
  showDifference?: boolean;
}

/**
 * PriceComparison - Side-by-side Market vs Oracle price display
 *
 * Features:
 * - Market Price card (blue theme, Globe icon, shows source)
 * - Oracle Price card (purple theme, Database icon, "on-chain authoritative")
 * - Price difference calculation (optional)
 * - Responsive layout (stacks on mobile)
 * - Loading states
 * - Visual distinction between market and oracle
 *
 * @example
 * ```tsx
 * <PriceComparison
 *   symbol="BTC"
 *   oraclePrice={50000}
 *   showDifference
 * />
 * ```
 */
export function PriceComparison({
  symbol,
  oraclePrice,
  showDifference = true,
}: PriceComparisonProps) {
  const { prices, isLoading } = usePrices();
  const marketPrice = prices[symbol];

  const priceDifference = marketPrice ? marketPrice.price - oraclePrice : 0;
  const percentDifference = oraclePrice > 0
    ? ((priceDifference / oraclePrice) * 100)
    : 0;

  return (
    <div className="space-y-4">
      {/* Price Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Market Price Card */}
        <div className="glass-dark rounded-lg p-5 border-2 border-blue-500/30 glow-blue">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-blue-500/20 rounded-lg">
                <Globe size={20} className="text-blue-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-blue-400">Market Price</h3>
                <p className="text-xs text-gray-500">Live Market Data</p>
              </div>
            </div>
          </div>

          {isLoading || !marketPrice ? (
            <div className="space-y-2">
              <div className="w-32 h-8 bg-gray-700 rounded animate-pulse" />
              <div className="w-20 h-4 bg-gray-700 rounded animate-pulse" />
            </div>
          ) : (
            <div>
              <div className="text-3xl font-bold text-white mb-2">
                ${marketPrice.price.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
              <div className="flex items-center gap-2 text-sm">
                {marketPrice.change24h >= 0 ? (
                  <TrendingUp size={16} className="text-green-400" />
                ) : (
                  <TrendingDown size={16} className="text-red-400" />
                )}
                <span className={marketPrice.change24h >= 0 ? 'text-green-400' : 'text-red-400'}>
                  {marketPrice.change24h >= 0 ? '+' : ''}
                  {marketPrice.change24h.toFixed(2)}% (24h)
                </span>
              </div>
              <div className="mt-2 text-xs text-gray-500">
                Source: {marketPrice.source === 'binance' ? 'Binance' : 'CoinGecko'}
              </div>
            </div>
          )}
        </div>

        {/* Oracle Price Card */}
        <div className="glass-dark rounded-lg p-5 border-2 border-purple-500/30 glow-purple">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-purple-500/20 rounded-lg">
                <Database size={20} className="text-purple-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-purple-400">Oracle Price</h3>
                <p className="text-xs text-gray-500">On-Chain Authoritative</p>
              </div>
            </div>
          </div>

          <div>
            <div className="text-3xl font-bold text-white mb-2">
              ${oraclePrice.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="text-sm text-gray-400">
              Battle Reference Price
            </div>
            <div className="mt-2 text-xs text-gray-500">
              Source: Linera Oracle Chain
            </div>
          </div>
        </div>
      </div>

      {/* Price Difference */}
      {showDifference && marketPrice && (
        <div className="glass rounded-lg p-4 border border-cyan-500/20">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-400">Price Difference</span>
            <div className="text-right">
              <div className={`text-lg font-bold ${
                priceDifference >= 0 ? 'text-green-400' : 'text-red-400'
              }`}>
                {priceDifference >= 0 ? '+' : ''}
                ${Math.abs(priceDifference).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
              <div className={`text-xs ${
                percentDifference >= 0 ? 'text-green-400' : 'text-red-400'
              }`}>
                {percentDifference >= 0 ? '+' : ''}
                {percentDifference.toFixed(3)}%
              </div>
            </div>
          </div>
          <div className="mt-2 text-xs text-gray-500">
            Market price is {Math.abs(percentDifference).toFixed(3)}% {priceDifference >= 0 ? 'higher' : 'lower'} than oracle price
          </div>
        </div>
      )}
    </div>
  );
}
