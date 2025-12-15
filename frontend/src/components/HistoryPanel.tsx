import { useEffect, useState } from 'react';
import { fetchGraphQL } from '../lib/graphqlClient';
import { GET_PLAYER_HISTORY } from '../lib/graphql';
import type { BattleRecord } from '../lib/graphql';
import { getPlayerEndpoint } from '../config';
import { Trophy, X, Minus, AlertCircle, RefreshCw } from 'lucide-react';

export function HistoryPanel() {
  const [history, setHistory] = useState<BattleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHistory = async () => {
    try {
      setError(null);
      const data = await fetchGraphQL<{ history: BattleRecord[] }>(
        getPlayerEndpoint(),
        GET_PLAYER_HISTORY,
        { limit: 20 }
      );
      setHistory(data.history || []);
    } catch (e) {
      console.error('Failed to fetch history:', e);
      setError('Failed to load history. Tap to retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();

    // Poll every 5 seconds
    const interval = setInterval(fetchHistory, 5000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="text-center text-gray-400 py-12">
        Loading battle history...
      </div>
    );
  }

  if (history.length === 0 && !error) {
    return (
      <div className="text-center text-gray-400 py-12">
        <div className="text-6xl mb-4">⚔️</div>
        <p className="text-lg">No battles yet</p>
        <p className="text-sm mt-2">Start your first battle to see your history here</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Error Banner - PRODUCTION FIX: Show visible errors */}
      {error && (
        <div
          onClick={fetchHistory}
          className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 flex items-center gap-3 cursor-pointer hover:bg-red-500/20 transition-colors"
        >
          <AlertCircle size={20} className="text-red-400 flex-shrink-0" />
          <span className="text-red-400 text-sm flex-1">{error}</span>
          <RefreshCw size={16} className="text-red-400" />
        </div>
      )}

      <div className="text-center">
        <h2 className="text-2xl font-bold text-cyan-400 mb-2">
          Battle History
        </h2>
        <p className="text-gray-400">
          Your last {history.length} battles
        </p>
      </div>

      <div className="space-y-3">
        {[...history].reverse().map((record, idx) => {
          const isWin = record.result === 'Won';
          const isDraw = record.result === 'Draw';
          const isLoss = record.result === 'Lost';

          return (
            <div
              key={`${record.battleId}-${idx}`}
              className={`
                p-4 rounded-lg border
                ${isWin ? 'border-green-500/30 bg-green-500/5' : ''}
                ${isLoss ? 'border-red-500/30 bg-red-500/5' : ''}
                ${isDraw ? 'border-gray-500/30 bg-gray-500/5' : ''}
              `}
            >
              <div className="flex items-center justify-between">
                {/* Result Icon */}
                <div className="flex items-center gap-3">
                  {isWin && (
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-green-500/20">
                      <Trophy size={20} className="text-green-400" />
                    </div>
                  )}
                  {isLoss && (
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-red-500/20">
                      <X size={20} className="text-red-400" />
                    </div>
                  )}
                  {isDraw && (
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-gray-500/20">
                      <Minus size={20} className="text-gray-400" />
                    </div>
                  )}

                  <div>
                    <div className="font-semibold text-white">
                      Battle #{record.battleId}
                    </div>
                    <div className="text-sm text-gray-400">
                      vs {record.opponent.slice(0, 8)}...{record.opponent.slice(-6)}
                    </div>
                  </div>
                </div>

                {/* Stats */}
                <div className="flex items-center gap-6">
                  <div className="text-right">
                    <div className="text-xs text-gray-500 mb-1">Stake</div>
                    <div className="font-semibold text-gray-300">
                      {record.stake} tokens
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs text-gray-500 mb-1">Profit</div>
                    <div className={`
                      font-bold text-lg
                      ${record.profit > 0 ? 'text-green-400' : record.profit < 0 ? 'text-red-400' : 'text-gray-400'}
                    `}>
                      {record.profit > 0 ? '+' : ''}{record.profit}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs text-gray-500 mb-1">Result</div>
                    <div className={`
                      font-bold
                      ${isWin ? 'text-green-400' : isLoss ? 'text-red-400' : 'text-gray-400'}
                    `}>
                      {record.result}
                    </div>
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
