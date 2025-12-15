import { TrendingUp, TrendingDown, RefreshCw } from 'lucide-react';
import { usePrices } from '../contexts/PriceContext';
import { getCoinGeckoLogoUrl, type CryptoSymbol } from '../lib/priceService';
import { formatDistanceToNow } from 'date-fns';
import { LiveBadge } from './ConnectionIndicator';
import { useSubscription } from '../contexts/SubscriptionContext';

/**
 * PriceTicker - Horizontal bar showing live crypto prices
 *
 * Features:
 * - Shows BTC, ETH, SOL with logos
 * - Real-time price updates every 5s
 * - 24h change with green/red colors and arrows
 * - Last update timestamp
 * - Responsive horizontal scroll on mobile
 * - Loading skeleton state
 * - Error state with retry
 *
 * @example
 * ```tsx
 * <PriceTicker />
 * ```
 */
export function PriceTicker() {
  const { prices, isLoading, lastUpdate, error, refetch } = usePrices();
  const { oracleConnectionState } = useSubscription();

  const symbols: CryptoSymbol[] = ['BTC', 'ETH', 'SOL'];
  const isSubscriptionActive = oracleConnectionState === 'connected';

  if (error) {
    return (
      <div className="bg-fire-900/20 border-b-2 border-fire-700/40 px-4 py-2.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <span className="text-sm text-fire-600 font-bold uppercase tracking-wide">⚠ Failed to load market data</span>
          <button
            onClick={refetch}
            className="text-xs text-fire-600 hover:text-fire-500 flex items-center gap-1.5 font-bold uppercase tracking-wide transition-colors"
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-r from-combat-charcoal/80 via-combat-steel/20 to-combat-charcoal/80 border-b-2 border-ice-700/30 backdrop-blur-sm shadow-lg">
      <div className="max-w-7xl mx-auto px-4 py-3">
        <div className="flex items-center gap-8 overflow-x-auto scrollbar-hide">
          {/* Price Cards */}
          <div className="flex items-center gap-8 flex-shrink-0">
            {symbols.map((symbol, idx) => {
              const price = prices[symbol];

              if (isLoading || !price) {
                return (
                  <div key={symbol} className="flex items-center gap-3 px-4 py-2 rounded-sm bg-combat-steel/30">
                    <div className="w-8 h-8 bg-ice-700/20 rounded-full animate-pulse" />
                    <div className="space-y-1.5">
                      <div className="w-20 h-4 bg-ice-700/20 rounded animate-pulse" />
                      <div className="w-16 h-3 bg-ice-700/20 rounded animate-pulse" />
                    </div>
                  </div>
                );
              }

              const isPositive = price.change24h >= 0;

              return (
                <div
                  key={symbol}
                  className={`
                    flex items-center gap-4 px-5 py-2.5 rounded-sm
                    bg-gradient-to-br from-combat-charcoal to-combat-steel/50
                    border-2 transform hover:scale-105 transition-all duration-300
                    ${isPositive ? 'border-ice-600/40 hover:border-ice-600' : 'border-fire-600/40 hover:border-fire-600'}
                    animate-strike
                  `}
                  style={{ animationDelay: `${idx * 0.1}s` }}
                >
                  {/* Logo with glow */}
                  <div className="relative">
                    <div className={`absolute inset-0 rounded-full blur-md ${isPositive ? 'bg-ice-600/40' : 'bg-fire-600/40'}`}></div>
                    <img
                      src={getCoinGeckoLogoUrl(symbol)}
                      alt={symbol}
                      className="relative w-8 h-8 rounded-full ring-2 ring-white/10"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        target.style.display = 'none';
                      }}
                    />
                  </div>

                  {/* Price Info */}
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-black text-ice-600 uppercase tracking-wider">{symbol}</span>
                      <span className="text-lg font-bold text-white display-combat">
                        ${price.price.toLocaleString(undefined, {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 0,
                        })}
                      </span>
                    </div>

                    {/* 24h Change - Aggressive styling */}
                    <div className="flex items-center gap-1.5">
                      {isPositive ? (
                        <TrendingUp size={14} className="text-ice-600" strokeWidth={3} />
                      ) : (
                        <TrendingDown size={14} className="text-fire-600" strokeWidth={3} />
                      )}
                      <span
                        className={`text-sm font-black ${
                          isPositive ? 'text-ice-600' : 'text-fire-600'
                        }`}
                      >
                        {isPositive ? '+' : ''}
                        {price.change24h.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* LIVE indicator or Last Update */}
          <div className="flex items-center gap-3 ml-auto flex-shrink-0">
            {isSubscriptionActive && <LiveBadge />}

            {lastUpdate && !isSubscriptionActive && (
              <div className="flex items-center gap-2 text-xs text-ice-700 font-bold uppercase tracking-wider">
                <RefreshCw size={13} className="animate-spin-slow text-combat-amber" />
                <span>
                  {formatDistanceToNow(lastUpdate, { addSuffix: true })}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{`
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        @keyframes spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin-slow {
          animation: spin-slow 3s linear infinite;
        }
      `}</style>
    </div>
  );
}
