import { useEffect, useState } from 'react';
import { fetchGraphQL } from '../lib/graphqlClient';
import { GET_PLAYER_STATS, GET_WIN_RATE } from '../lib/graphql';
import type { PlayerStats } from '../lib/graphql';
import { getPlayerEndpoint } from '../config';
import { TrendingUp, Trophy, Target, Flame, DollarSign, Award, AlertCircle, RefreshCw } from 'lucide-react';
import { Skeleton } from './ui/Skeleton';

export function StatsPanel() {
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [winRate, setWinRate] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = async () => {
    try {
      setError(null);
      const data = await fetchGraphQL<{ stats: PlayerStats }>(
        getPlayerEndpoint(),
        GET_PLAYER_STATS
      );
      const wrData = await fetchGraphQL<{ winRate: number }>(
        getPlayerEndpoint(),
        GET_WIN_RATE
      );

      setStats(data.stats || {
        totalBattles: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        totalProfit: 0,
        currentStreak: 0,
        bestStreak: 0,
      });
      setWinRate(wrData.winRate || 0);
    } catch (e) {
      console.error('Failed to fetch stats:', e);
      setError('Failed to load stats. Tap to retry.');
      // Keep existing stats if available, use defaults only on first load
      if (!stats) {
        setStats({
          totalBattles: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          totalProfit: 0,
          currentStreak: 0,
          bestStreak: 0,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();

    // Poll every 5 seconds
    const interval = setInterval(fetchStats, 5000);
    return () => clearInterval(interval);
  }, []);

  if (loading || !stats) {
    return (
      <div className="space-y-6">
        <div className="text-center">
          <Skeleton width="250px" height="32px" className="mx-auto mb-2" />
          <Skeleton width="300px" height="20px" className="mx-auto" />
        </div>

        {/* Main Stats Grid Skeleton */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-gray-900/50 border border-gray-700/30 rounded-lg p-6 text-center">
              <div className="flex justify-center mb-3">
                <Skeleton variant="circle" width="48px" height="48px" />
              </div>
              <Skeleton width="60px" height="36px" className="mx-auto mb-1" />
              <Skeleton width="80px" height="16px" className="mx-auto" />
            </div>
          ))}
        </div>

        {/* Battle Record Skeleton */}
        <div className="bg-gray-900/50 border border-gray-700/30 rounded-lg p-6">
          <Skeleton width="150px" height="24px" className="mb-4" />
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i}>
                <div className="flex justify-between mb-2">
                  <Skeleton width="60px" height="16px" />
                  <Skeleton width="80px" height="16px" />
                </div>
                <Skeleton width="100%" height="12px" />
              </div>
            ))}
          </div>
        </div>

        {/* Streaks Skeleton */}
        <div className="grid grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="bg-gray-900/50 border border-gray-700/30 rounded-lg p-6 text-center">
              <div className="flex justify-center mb-3">
                <Skeleton variant="circle" width="48px" height="48px" />
              </div>
              <Skeleton width="60px" height="36px" className="mx-auto mb-1" />
              <Skeleton width="100px" height="16px" className="mx-auto" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const getStreakStatus = () => {
    if (stats.currentStreak === 0) return 'neutral';
    return stats.currentStreak > 0 ? 'winning' : 'losing';
  };

  const streakStatus = getStreakStatus();

  return (
    <div className="space-y-6">
      {/* Error Banner - PRODUCTION FIX: Show visible errors */}
      {error && (
        <div
          onClick={fetchStats}
          className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 flex items-center gap-3 cursor-pointer hover:bg-red-500/20 transition-colors"
        >
          <AlertCircle size={20} className="text-red-400 flex-shrink-0" />
          <span className="text-red-400 text-sm flex-1">{error}</span>
          <RefreshCw size={16} className="text-red-400" />
        </div>
      )}

      <div className="text-center">
        <h2 className="text-2xl font-bold text-cyan-400 mb-2">
          Your Statistics
        </h2>
        <p className="text-gray-400">
          Track your battle performance and progress
        </p>
      </div>

      {/* Main Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Battles */}
        <div className="bg-gray-900/50 border border-cyan-500/20 rounded-lg p-6 text-center">
          <div className="flex justify-center mb-3">
            <div className="w-12 h-12 rounded-full bg-cyan-500/20 flex items-center justify-center">
              <Target size={24} className="text-cyan-400" />
            </div>
          </div>
          <div className="text-3xl font-bold text-white mb-1">
            {stats.totalBattles}
          </div>
          <div className="text-sm text-gray-400">
            Total Battles
          </div>
        </div>

        {/* Wins */}
        <div className="bg-gray-900/50 border border-green-500/20 rounded-lg p-6 text-center">
          <div className="flex justify-center mb-3">
            <div className="w-12 h-12 rounded-full bg-green-500/20 flex items-center justify-center">
              <Trophy size={24} className="text-green-400" />
            </div>
          </div>
          <div className="text-3xl font-bold text-green-400 mb-1">
            {stats.wins}
          </div>
          <div className="text-sm text-gray-400">
            Wins
          </div>
        </div>

        {/* Win Rate */}
        <div className="bg-gray-900/50 border border-purple-500/20 rounded-lg p-6 text-center">
          <div className="flex justify-center mb-3">
            <div className="w-12 h-12 rounded-full bg-purple-500/20 flex items-center justify-center">
              <TrendingUp size={24} className="text-purple-400" />
            </div>
          </div>
          <div className="text-3xl font-bold text-purple-400 mb-1">
            {(winRate * 100).toFixed(1)}%
          </div>
          <div className="text-sm text-gray-400">
            Win Rate
          </div>
        </div>

        {/* Profit */}
        <div className="bg-gray-900/50 border border-yellow-500/20 rounded-lg p-6 text-center">
          <div className="flex justify-center mb-3">
            <div className="w-12 h-12 rounded-full bg-yellow-500/20 flex items-center justify-center">
              <DollarSign size={24} className="text-yellow-400" />
            </div>
          </div>
          <div className={`text-3xl font-bold mb-1 ${stats.totalProfit >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {stats.totalProfit >= 0 ? '+' : ''}{stats.totalProfit}
          </div>
          <div className="text-sm text-gray-400">
            Total Profit
          </div>
        </div>
      </div>

      {/* Win/Loss/Draw Breakdown */}
      <div className="bg-gray-900/50 border border-cyan-500/20 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-white mb-4">Battle Record</h3>

        <div className="space-y-4">
          {/* Wins */}
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-green-400 font-medium">Wins</span>
              <span className="text-gray-400">{stats.wins} / {stats.totalBattles}</span>
            </div>
            <div className="w-full h-3 bg-gray-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-green-500 transition-all duration-500"
                style={{ width: stats.totalBattles > 0 ? `${(stats.wins / stats.totalBattles) * 100}%` : '0%' }}
              />
            </div>
          </div>

          {/* Losses */}
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-red-400 font-medium">Losses</span>
              <span className="text-gray-400">{stats.losses} / {stats.totalBattles}</span>
            </div>
            <div className="w-full h-3 bg-gray-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-red-500 transition-all duration-500"
                style={{ width: stats.totalBattles > 0 ? `${(stats.losses / stats.totalBattles) * 100}%` : '0%' }}
              />
            </div>
          </div>

          {/* Draws */}
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-gray-400 font-medium">Draws</span>
              <span className="text-gray-400">{stats.draws} / {stats.totalBattles}</span>
            </div>
            <div className="w-full h-3 bg-gray-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gray-500 transition-all duration-500"
                style={{ width: stats.totalBattles > 0 ? `${(stats.draws / stats.totalBattles) * 100}%` : '0%' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Streaks */}
      <div className="grid grid-cols-2 gap-4">
        {/* Current Streak */}
        <div className={`
          bg-gray-900/50 border rounded-lg p-6 text-center
          ${streakStatus === 'winning' ? 'border-green-500/30 bg-green-500/5' : ''}
          ${streakStatus === 'losing' ? 'border-red-500/30 bg-red-500/5' : ''}
          ${streakStatus === 'neutral' ? 'border-gray-500/30' : ''}
        `}>
          <div className="flex justify-center mb-3">
            <div className={`
              w-12 h-12 rounded-full flex items-center justify-center
              ${streakStatus === 'winning' ? 'bg-green-500/20' : ''}
              ${streakStatus === 'losing' ? 'bg-red-500/20' : ''}
              ${streakStatus === 'neutral' ? 'bg-gray-500/20' : ''}
            `}>
              <Flame size={24} className={`
                ${streakStatus === 'winning' ? 'text-green-400' : ''}
                ${streakStatus === 'losing' ? 'text-red-400' : ''}
                ${streakStatus === 'neutral' ? 'text-gray-400' : ''}
              `} />
            </div>
          </div>
          <div className={`text-3xl font-bold mb-1
            ${streakStatus === 'winning' ? 'text-green-400' : ''}
            ${streakStatus === 'losing' ? 'text-red-400' : ''}
            ${streakStatus === 'neutral' ? 'text-gray-400' : ''}
          `}>
            {Math.abs(stats.currentStreak)}
          </div>
          <div className="text-sm text-gray-400">
            Current Streak
            {streakStatus === 'winning' && <span className="text-green-400 ml-1">(Win)</span>}
            {streakStatus === 'losing' && <span className="text-red-400 ml-1">(Loss)</span>}
          </div>
        </div>

        {/* Best Streak */}
        <div className="bg-gray-900/50 border border-orange-500/30 rounded-lg p-6 text-center">
          <div className="flex justify-center mb-3">
            <div className="w-12 h-12 rounded-full bg-orange-500/20 flex items-center justify-center">
              <Award size={24} className="text-orange-400" />
            </div>
          </div>
          <div className="text-3xl font-bold text-orange-400 mb-1">
            {stats.bestStreak}
          </div>
          <div className="text-sm text-gray-400">
            Best Streak
          </div>
        </div>
      </div>

      {stats.totalBattles === 0 && (
        <div className="text-center py-8 bg-cyan-500/5 rounded-lg border border-cyan-500/20">
          <Trophy size={48} className="text-cyan-400 mx-auto mb-3 opacity-50" />
          <p className="text-gray-400">
            Start your first battle to see your stats!
          </p>
        </div>
      )}
    </div>
  );
}
