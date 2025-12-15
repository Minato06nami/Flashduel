/**
 * BattleHistory - Recent battles mini-feed
 * Shows thumbnail results with win/loss and price delta
 */

import { useEffect, useState } from 'react';
import { Trophy, TrendingUp, TrendingDown, Clock } from 'lucide-react';
import { fetchGraphQL } from '../../lib/graphqlClient';
import { getBattleEndpoint } from '../../config';
import type { Battle } from '../../lib/graphql';

const GET_RECENT_BATTLES = `
  query GetRecentBattles {
    battles {
      id
      challenger
      result
      startPrice
      endPrice
      stake
      challengerPrediction
      status
      createdAt
    }
  }
`;

interface BattleHistoryProps {
  maxItems?: number;
  className?: string;
}

export function BattleHistory({ maxItems = 10, className = '' }: BattleHistoryProps) {
  const [battles, setBattles] = useState<Battle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchBattles = async () => {
      try {
        const data = await fetchGraphQL<{ battles: Battle[] }>(
          getBattleEndpoint(),
          GET_RECENT_BATTLES
        );

        // Filter completed battles, sort by newest first
        const completed = (data.battles || [])
          .filter(b => {
            const status = b.status.toUpperCase().replace(/_/g, '');
            return status === 'FULLYSETTLED' || status === 'SETTLED';
          })
          .sort((a, b) => b.id - a.id)
          .slice(0, maxItems);

        setBattles(completed);
      } catch (error) {
        console.error('Failed to fetch battle history:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchBattles();

    // Refresh every 5 seconds
    const interval = setInterval(fetchBattles, 5000);
    return () => clearInterval(interval);
  }, [maxItems]);

  if (loading) {
    return (
      <div className={`combat-border rounded-lg p-6 ${className}`}>
        <div className="text-center text-ice-700 text-sm font-bold">
          Loading battle history...
        </div>
      </div>
    );
  }

  if (battles.length === 0) {
    return (
      <div className={`combat-border rounded-lg p-6 ${className}`}>
        <h3 className="text-lg font-black heading-combat text-ice-600 mb-2">
          Battle History
        </h3>
        <div className="text-center text-ice-700 text-sm">
          No completed battles yet. Be the first!
        </div>
      </div>
    );
  }

  const resultIs = (result: string | null | undefined, target: string): boolean => {
    if (!result) return false;
    const normalized = result.toUpperCase().replace(/_/g, '');
    const targetNormalized = target.toUpperCase();
    return normalized === targetNormalized;
  };

  return (
    <div className={`combat-border rounded-lg p-4 ${className}`}>
      <h3 className="text-lg font-black heading-combat text-ice-600 mb-4 flex items-center gap-2">
        <Clock size={20} strokeWidth={2.5} />
        <span>Recent Battles</span>
      </h3>

      <div className="space-y-2 max-h-96 overflow-y-auto">
        {battles.map((battle, idx) => {
          const isVictory = resultIs(battle.result, 'ChallengerWins');
          const isDefeat = resultIs(battle.result, 'OpponentWins');
          const isDraw = resultIs(battle.result, 'Draw');

          const startPrice = battle.startPrice ? battle.startPrice / 100 : 0;
          const endPrice = battle.endPrice ? battle.endPrice / 100 : 0;
          const priceChange = endPrice - startPrice;
          const priceChangePercent = startPrice ? (priceChange / startPrice) * 100 : 0;

          return (
            <div
              key={battle.id}
              className={`p-3 rounded-sm border-2 transition-all hover:scale-102 cursor-pointer ${
                isVictory
                  ? 'bg-combat-amber/10 border-combat-amber/30 hover:border-combat-amber/50'
                  : isDefeat
                  ? 'bg-fire-900/10 border-fire-700/30 hover:border-fire-700/50'
                  : 'bg-ice-900/10 border-ice-700/30 hover:border-ice-700/50'
              } animate-fade-in`}
              style={{ animationDelay: `${idx * 0.05}s` }}
            >
              <div className="flex items-center justify-between gap-3">
                {/* Result icon */}
                <div className="flex-shrink-0">
                  {isVictory && <Trophy size={20} className="text-combat-amber" strokeWidth={2.5} />}
                  {isDefeat && <TrendingDown size={20} className="text-fire-600" strokeWidth={2.5} />}
                  {isDraw && <TrendingUp size={20} className="text-ice-600" strokeWidth={2.5} />}
                </div>

                {/* Battle info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-black text-white truncate">
                      Battle #{battle.id}
                    </span>
                    <span className={`text-xs font-bold ${
                      isVictory ? 'text-combat-amber' : isDefeat ? 'text-fire-600' : 'text-ice-600'
                    }`}>
                      {isVictory ? 'WIN' : isDefeat ? 'LOSS' : 'DRAW'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="text-ice-700 font-semibold">
                      {battle.challengerPrediction} • {battle.stake} tokens
                    </span>
                    <span className={`font-bold ${
                      priceChange >= 0 ? 'text-green-400' : 'text-red-400'
                    }`}>
                      {priceChange >= 0 ? '+' : ''}{priceChangePercent.toFixed(2)}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
