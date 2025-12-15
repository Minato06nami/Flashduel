import { Trophy } from 'lucide-react';

export function LeaderboardPanel() {

  // Leaderboard requires multi-chain aggregation
  // Player contract only exposes per-chain stats
  // Global leaderboard needs indexer or aggregator service

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-cyan-400 mb-2">
          Leaderboard
        </h2>
        <p className="text-gray-400">
          Top players ranked by win rate and total profit
        </p>
      </div>

      {/* Empty State */}
      <div className="max-w-2xl mx-auto bg-gray-900/30 border border-cyan-500/20 rounded-lg p-12 text-center">
        <Trophy size={64} className="text-cyan-400/30 mx-auto mb-6" />
        <h3 className="text-xl font-bold text-gray-300 mb-3">
          Global Leaderboard Coming Soon
        </h3>
        <p className="text-gray-400 mb-4">
          Cross-chain player ranking requires multi-chain aggregation infrastructure.
        </p>
        <div className="text-sm text-gray-500 space-y-2">
          <p>Current implementation: Per-chain stats available via Player contract</p>
          <p>Required for global leaderboard: Indexer service or aggregator chain</p>
        </div>
      </div>

      <div className="text-center text-sm text-gray-500">
        Check the Stats tab to view your personal performance
      </div>
    </div>
  );
}
