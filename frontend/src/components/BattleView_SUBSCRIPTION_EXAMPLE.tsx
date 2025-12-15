/**
 * BattleView with GraphQL Subscriptions - EXAMPLE IMPLEMENTATION
 *
 * This is an example of how to integrate the subscription system into BattleView.
 * Key changes from original:
 *
 * 1. Replace polling with useBattleSubscription hook
 * 2. Add LIVE badge when subscriptions active
 * 3. Remove manual setInterval polling code
 * 4. Keep polling fallback for resilience
 *
 * To migrate BattleView.tsx:
 * - Replace battle polling with useBattleSubscription hook
 * - Replace price polling with usePriceSubscription hook (or use enhanced PriceContext.v2)
 * - Add LiveBadge component to show real-time status
 * - Test with Linera service WebSocket support
 */

import { useState, useEffect } from 'react';
import { useBattleSubscription } from '../hooks/useBattleSubscription';
import { usePriceSubscription } from '../hooks/usePriceSubscription';
import { LiveBadge } from './ConnectionIndicator';
import { Clock, Trophy } from 'lucide-react';

export function BattleViewSubscriptionExample() {
  const [battleId] = useState<number | null>(1); // Example battle ID

  // BEFORE (Polling):
  // const [battle, setBattle] = useState<Battle | null>(null);
  // useEffect(() => {
  //   const interval = setInterval(async () => {
  //     const data = await fetchBattleState(battleId);
  //     setBattle(data);
  //   }, 1000); // Poll every 1 second
  //   return () => clearInterval(interval);
  // }, [battleId]);

  // AFTER (Subscriptions with fallback):
  const {
    battle,
    isLive: isBattleLive,
    isLoading: isBattleLoading,
    error: battleError,
  } = useBattleSubscription(battleId, {
    enablePollingFallback: true,
    pollingInterval: 1000,
  });

  // BEFORE (Price polling):
  // const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  // useEffect(() => {
  //   const interval = setInterval(async () => {
  //     const data = await fetchPrice('BTC_USD');
  //     setCurrentPrice(data.price);
  //   }, 2000);
  //   return () => clearInterval(interval);
  // }, []);

  // AFTER (Price subscriptions with fallback):
  const {
    prices: oraclePrices,
    isLive: isPriceLive,
    isLoading: isPriceLoading,
  } = usePriceSubscription(['BTC_USD'], {
    enablePollingFallback: true,
    pollingInterval: 2000,
  });

  const currentPrice = oraclePrices['BTC_USD']?.price || null;

  // Countdown timer (still uses local state for smooth updates)
  const [countdown, setCountdown] = useState<number>(60);

  useEffect(() => {
    if (!battle || battle.status !== 'Active' || !battle.startedAt) {
      setCountdown(battle?.durationSeconds || 60);
      return;
    }

    const interval = setInterval(() => {
      const nowMicros = Date.now() * 1000;
      const elapsedMicros = nowMicros - battle.startedAt!;
      const elapsed = Math.floor(elapsedMicros / 1_000_000);
      const remaining = battle.durationSeconds - elapsed;

      setCountdown(remaining > 0 ? remaining : 0);
    }, 100);

    return () => clearInterval(interval);
  }, [battle]);

  // Loading state
  if (isBattleLoading || isPriceLoading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-ice-600 mx-auto mb-4"></div>
        <p className="text-ice-700">Loading battle...</p>
      </div>
    );
  }

  // Error state
  if (battleError) {
    return (
      <div className="text-center py-12">
        <p className="text-fire-600">Error: {battleError}</p>
      </div>
    );
  }

  // No battle
  if (!battle) {
    return (
      <div className="text-center py-12">
        <p className="text-ice-700">No active battle</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Battle Header with LIVE indicators */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-ice-600">Battle #{battle.id}</h2>

        <div className="flex items-center gap-3">
          {/* LIVE badge for battle updates */}
          {isBattleLive && (
            <div className="flex items-center gap-2">
              <LiveBadge />
              <span className="text-xs text-ice-700 font-bold">
                Battle Updates
              </span>
            </div>
          )}

          {/* LIVE badge for price updates */}
          {isPriceLive && (
            <div className="flex items-center gap-2">
              <LiveBadge />
              <span className="text-xs text-ice-700 font-bold">
                Price Feed
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Status indicator */}
      <div className="text-center">
        <div className="inline-flex items-center gap-2 px-6 py-3 bg-ice-900/20 border border-ice-600 rounded-sm">
          <span className="text-ice-600 font-bold uppercase tracking-wider">
            Status: {battle.status}
          </span>
        </div>
      </div>

      {/* Countdown (Active battles only) */}
      {battle.status === 'Active' && (
        <div className="flex justify-center">
          <div className="relative">
            {/* SVG Circle */}
            <svg className="transform -rotate-90" width="200" height="200">
              <circle
                cx="100"
                cy="100"
                r="90"
                stroke="rgba(55, 71, 79, 0.3)"
                strokeWidth="12"
                fill="none"
              />
              <circle
                cx="100"
                cy="100"
                r="90"
                stroke="url(#iceGradient)"
                strokeWidth="12"
                fill="none"
                strokeDasharray={`${(countdown / battle.durationSeconds) * 565} 565`}
                strokeLinecap="round"
                style={{ filter: 'drop-shadow(0 0 12px #00e5ff)' }}
              />
              <defs>
                <linearGradient id="iceGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" style={{ stopColor: '#00e5ff', stopOpacity: 1 }} />
                  <stop offset="100%" style={{ stopColor: '#00b8d4', stopOpacity: 1 }} />
                </linearGradient>
              </defs>
            </svg>

            {/* Center content */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <Clock size={32} className="text-ice-600 mb-2" />
              <div className="text-6xl font-black text-ice-600">
                {countdown}
              </div>
              <div className="text-xs text-ice-800 uppercase tracking-wider">
                seconds
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Current Price */}
      {currentPrice && (
        <div className="text-center">
          <div className="text-sm text-ice-700 mb-1 flex items-center justify-center gap-2">
            BTC/USD (Oracle)
            {isPriceLive && (
              <span className="text-xs text-ice-600 font-bold">(LIVE)</span>
            )}
          </div>
          <div className="text-4xl font-bold text-white">
            ${(currentPrice / 100).toLocaleString()}
          </div>
        </div>
      )}

      {/* Price Change */}
      {battle.startPrice && currentPrice && (
        <div className="text-center">
          <div className="text-sm text-ice-700 mb-1">Change from Start</div>
          <div className={`text-2xl font-bold ${
            currentPrice > battle.startPrice ? 'text-ice-600' : 'text-fire-600'
          }`}>
            {currentPrice > battle.startPrice ? '+' : ''}
            {(((currentPrice - battle.startPrice) / battle.startPrice) * 100).toFixed(2)}%
          </div>
        </div>
      )}

      {/* Battle Result (if settled) */}
      {battle.status === 'FullySettled' && battle.result && (
        <div className="text-center">
          <div className="inline-flex items-center gap-3 px-8 py-4 bg-combat-amber/20 border-2 border-combat-amber rounded-sm">
            <Trophy size={32} className="text-combat-amber" />
            <span className="text-2xl font-black text-combat-amber">
              {battle.result}
            </span>
          </div>
        </div>
      )}

      {/* Connection Status Info (Debug) */}
      <div className="text-center space-y-2">
        <div className="text-xs text-ice-800">
          Battle Updates: {isBattleLive ? 'WebSocket (LIVE)' : 'Polling Fallback'}
        </div>
        <div className="text-xs text-ice-800">
          Price Feed: {isPriceLive ? 'WebSocket (LIVE)' : 'Polling Fallback'}
        </div>
      </div>
    </div>
  );
}

/**
 * MIGRATION CHECKLIST for BattleView.tsx:
 *
 * 1. Import subscription hooks:
 *    import { useBattleSubscription } from '../hooks/useBattleSubscription';
 *    import { usePriceSubscription } from '../hooks/usePriceSubscription';
 *    import { LiveBadge } from './ConnectionIndicator';
 *
 * 2. Replace battle polling:
 *    const { battle, isLive } = useBattleSubscription(battleId);
 *
 * 3. Replace price polling:
 *    const { prices, isLive: isPriceLive } = usePriceSubscription(['BTC_USD']);
 *
 * 4. Add LIVE badges in UI:
 *    {isLive && <LiveBadge />}
 *
 * 5. Remove manual polling code:
 *    Delete all setInterval/clearInterval for battle/price polling
 *
 * 6. Test with Linera service:
 *    - Verify WebSocket connects (check ConnectionIndicator)
 *    - Verify real-time updates (no delay)
 *    - Test polling fallback (disconnect WebSocket)
 *    - Check browser console for errors
 *
 * 7. Performance validation:
 *    - Open React DevTools Profiler
 *    - Compare render count (subscriptions vs polling)
 *    - Check network tab (should see fewer requests)
 *    - Monitor CPU usage (should be lower)
 */
