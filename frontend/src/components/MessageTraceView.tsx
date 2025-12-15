import { useState, useEffect } from 'react';
import {
  ArrowRight,
  CheckCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  Send,
  Inbox,
  Database,
  Bot,
  Swords,
  Activity
} from 'lucide-react';
import { fetchGraphQL } from '../lib/graphqlClient';
import { GET_BATTLE } from '../lib/graphql';
import type { Battle } from '../lib/graphql';
import { getBattleEndpoint } from '../config';

export interface MessageEvent {
  timestamp: Date;
  from: string;
  to: string;
  type: string;
  data: Record<string, any>;
  status: 'sent' | 'received' | 'pending';
}

interface MessageTraceItemProps {
  event: MessageEvent;
  index: number;
}

function MessageTraceItem({ event, index }: MessageTraceItemProps) {
  const getIcon = (type: string) => {
    if (type.includes('Challenge')) return <Send className="w-3 h-3" />;
    if (type.includes('Price')) return <Database className="w-3 h-3" />;
    if (type.includes('Result') || type.includes('Stats')) return <Inbox className="w-3 h-3" />;
    if (type.includes('Bot')) return <Bot className="w-3 h-3" />;
    return <Activity className="w-3 h-3" />;
  };

  const getChainColor = (chain: string) => {
    const chainLower = chain.toLowerCase();
    if (chainLower.includes('battle')) return 'bg-cyan-500 text-black';
    if (chainLower.includes('oracle')) return 'bg-purple-500 text-black';
    if (chainLower.includes('player')) return 'bg-green-500 text-black';
    if (chainLower.includes('bot')) return 'bg-orange-500 text-black';
    return 'bg-gray-500 text-black';
  };

  const getStatusIcon = () => {
    switch (event.status) {
      case 'received':
        return <CheckCircle className="w-3.5 h-3.5 text-green-400" />;
      case 'pending':
        return <Clock className="w-3.5 h-3.5 text-yellow-400 animate-pulse" />;
      case 'sent':
        return <Send className="w-3.5 h-3.5 text-cyan-400" />;
    }
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
    });
  };

  return (
    <div className={`
      flex items-start gap-2 py-2 px-3 rounded-lg transition-all
      ${event.status === 'received' ? 'bg-green-900/10 border border-green-500/20' : ''}
      ${event.status === 'pending' ? 'bg-yellow-900/10 border border-yellow-500/20 animate-pulse' : ''}
      ${event.status === 'sent' ? 'bg-cyan-900/10 border border-cyan-500/20' : ''}
    `}>
      {/* Step number */}
      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-[10px] font-bold text-gray-400">
        {index + 1}
      </div>

      {/* Timestamp */}
      <div className="flex-shrink-0 text-[10px] font-mono text-gray-600 w-20">
        {formatTime(event.timestamp)}
      </div>

      {/* Status icon */}
      <div className="flex-shrink-0 mt-0.5">
        {getStatusIcon()}
      </div>

      {/* Message flow */}
      <div className="flex-1 flex items-center gap-2 min-w-0">
        {/* From chain */}
        <div className={`px-2 py-0.5 rounded text-[10px] font-semibold ${getChainColor(event.from)} flex-shrink-0`}>
          {event.from}
        </div>

        {/* Arrow */}
        <ArrowRight className="w-3 h-3 text-gray-600 flex-shrink-0" />

        {/* To chain */}
        <div className={`px-2 py-0.5 rounded text-[10px] font-semibold ${getChainColor(event.to)} flex-shrink-0`}>
          {event.to}
        </div>

        {/* Message type */}
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <div className="text-gray-400 flex-shrink-0">
            {getIcon(event.type)}
          </div>
          <div className="text-xs text-gray-300 font-medium truncate">
            {event.type}
          </div>
        </div>
      </div>

      {/* Data preview */}
      {Object.keys(event.data).length > 0 && (
        <div className="flex-shrink-0">
          <div className="text-[10px] text-gray-500 font-mono">
            {Object.entries(event.data).slice(0, 2).map(([key, value]) => (
              <span key={key} className="mr-2">
                {key}={String(value).substring(0, 10)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface MessageTraceViewProps {
  battleId: number;
  className?: string;
}

/**
 * MessageTraceView - Shows cross-chain message flow timeline
 *
 * Displays a chronological timeline of all cross-chain messages for a battle:
 * - Challenge flow (Battle <-> Bot)
 * - Price flow (Battle <-> Oracle)
 * - Stats flow (Battle <-> Players)
 *
 * This component demonstrates that FlashDuel requires cross-chain messaging
 * to function. The timeline shows when each message was sent/received and
 * the current status of the message flow.
 */
export function MessageTraceView({ battleId, className = '' }: MessageTraceViewProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [messages, setMessages] = useState<MessageEvent[]>([]);
  const [, setBattle] = useState<Battle | null>(null);

  // Fetch battle data and reconstruct message flow
  useEffect(() => {
    const fetchBattle = async () => {
      try {
        const data = await fetchGraphQL<{ battle: Battle }>(
          getBattleEndpoint(),
          GET_BATTLE,
          { id: battleId }
        );
        if (data.battle) {
          setBattle(data.battle);

          // Reconstruct message timeline from battle state
          const reconstructedMessages: MessageEvent[] = [];
          const baseTime = data.battle.createdAt ? new Date(data.battle.createdAt / 1000) : new Date();

          // 1. ChallengeRequest (Battle -> Bot)
          reconstructedMessages.push({
            timestamp: new Date(baseTime.getTime()),
            from: 'Battle',
            to: 'Bot',
            type: 'ChallengeRequest',
            data: {
              battle_id: battleId,
              stake: data.battle.stake,
              prediction: data.battle.challengerPrediction
            },
            status: 'received', // Always received if battle exists
          });

          // 2. ChallengeAccepted (Bot -> Battle)
          if (data.battle.opponentPrediction) {
            reconstructedMessages.push({
              timestamp: new Date(baseTime.getTime() + 500),
              from: 'Bot',
              to: 'Battle',
              type: 'ChallengeAccepted',
              data: {
                battle_id: battleId,
                prediction: data.battle.opponentPrediction
              },
              status: 'received',
            });

            // 3. PriceRequest Start (Battle -> Oracle)
            reconstructedMessages.push({
              timestamp: new Date(baseTime.getTime() + 1000),
              from: 'Battle',
              to: 'Oracle',
              type: 'PriceRequest(Start)',
              data: {
                battle_id: battleId,
                market: data.battle.market
              },
              status: data.battle.startPrice ? 'received' : 'pending',
            });

            // 4. PriceResponse Start (Oracle -> Battle)
            if (data.battle.startPrice) {
              reconstructedMessages.push({
                timestamp: new Date(baseTime.getTime() + 1500),
                from: 'Oracle',
                to: 'Battle',
                type: 'PriceResponse(Start)',
                data: {
                  battle_id: battleId,
                  price: data.battle.startPrice
                },
                status: 'received',
              });
            }
          }

          // 5. PriceRequest Final (Battle -> Oracle) - if battle active/completed
          if (data.battle.status !== 'PENDING' && data.battle.status !== 'WAITING_FOR_START_PRICE') {
            const timeOffset = data.battle.startedAt
              ? (data.battle.startedAt / 1000) + (data.battle.durationSeconds * 1000)
              : baseTime.getTime() + 65000;

            reconstructedMessages.push({
              timestamp: new Date(timeOffset),
              from: 'Battle',
              to: 'Oracle',
              type: 'PriceRequest(Final)',
              data: {
                battle_id: battleId,
                market: data.battle.market
              },
              status: data.battle.endPrice ? 'received' : 'pending',
            });

            // 6. PriceResponse Final (Oracle -> Battle)
            if (data.battle.endPrice) {
              reconstructedMessages.push({
                timestamp: new Date(timeOffset + 500),
                from: 'Oracle',
                to: 'Battle',
                type: 'PriceResponse(Final)',
                data: {
                  battle_id: battleId,
                  price: data.battle.endPrice
                },
                status: 'received',
              });

              // 7. BattleResultNotification (Battle -> Players)
              if (data.battle.result) {
                reconstructedMessages.push({
                  timestamp: new Date(timeOffset + 1000),
                  from: 'Battle',
                  to: 'Players',
                  type: 'BattleResultNotification',
                  data: {
                    battle_id: battleId,
                    result: data.battle.result
                  },
                  status: 'received',
                });

                // 8. StatsAcknowledged (Players -> Battle)
                if (data.battle.acks?.challengerAcked && data.battle.acks?.opponentAcked) {
                  reconstructedMessages.push({
                    timestamp: new Date(timeOffset + 1500),
                    from: 'Players',
                    to: 'Battle',
                    type: 'StatsAcknowledged',
                    data: {
                      battle_id: battleId,
                      both_acked: true
                    },
                    status: 'received',
                  });
                }
              }
            }
          }

          setMessages(reconstructedMessages);
        }
      } catch (error) {
        console.error('Failed to fetch battle for message trace:', error);
      }
    };

    fetchBattle();

    // Poll every 2 seconds to update message status
    const interval = setInterval(fetchBattle, 2000);
    return () => clearInterval(interval);
  }, [battleId]);

  const completedMessages = messages.filter(m => m.status === 'received').length;
  const totalMessages = Math.max(messages.length, 8); // Expected 8 messages total

  return (
    <div className={`border border-cyan-900/30 rounded-lg bg-black/40 backdrop-blur-sm overflow-hidden ${className}`}>
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3 border-b border-cyan-900/30 cursor-pointer hover:bg-cyan-900/10"
        onClick={() => setCollapsed(!collapsed)}
      >
        <div className="flex items-center gap-3">
          <Swords className="w-5 h-5 text-cyan-400" />
          <div>
            <h3 className="text-sm font-bold text-cyan-400 uppercase tracking-wider">
              Message Trace - Battle #{battleId}
            </h3>
            <p className="text-[10px] text-gray-500 mt-0.5">
              Cross-chain message timeline
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-gray-400 font-mono">
            {completedMessages}/{totalMessages} messages
          </div>
          <div className="h-2 w-24 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 via-purple-500 to-green-500 transition-all duration-500"
              style={{ width: `${(completedMessages / totalMessages) * 100}%` }}
            />
          </div>
          <div className="text-gray-500">
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </div>
        </div>
      </div>

      {/* Content */}
      {!collapsed && (
        <div className="p-4">
          {messages.length > 0 ? (
            <div className="space-y-2">
              {messages.map((event, index) => (
                <MessageTraceItem key={index} event={event} index={index} />
              ))}

              {/* Footer */}
              <div className="mt-4 pt-3 border-t border-gray-800">
                <div className="text-xs text-gray-400 leading-relaxed">
                  <span className="text-cyan-400 font-semibold">Message Flow Status:</span>{' '}
                  {completedMessages === 8 ? (
                    <span className="text-green-400">Full 8-message flow completed! Battle fully settled across all chains.</span>
                  ) : (
                    <span>Waiting for cross-chain messages to complete the battle lifecycle.</span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8">
              <Clock className="w-8 h-8 text-gray-600 mx-auto mb-3" />
              <div className="text-sm text-gray-400">
                No messages yet
              </div>
              <div className="text-xs text-gray-600 mt-1">
                Messages will appear as the battle progresses
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * MessageTraceCompact - Minimal inline version
 */
export function MessageTraceCompact({ battleId }: { battleId: number }) {
  const [messageCount, setMessageCount] = useState(0);

  useEffect(() => {
    const fetchCount = async () => {
      try {
        const data = await fetchGraphQL<{ battle: Battle }>(
          getBattleEndpoint(),
          GET_BATTLE,
          { id: battleId }
        );
        if (data.battle) {
          let count = 1; // ChallengeRequest always sent
          if (data.battle.opponentPrediction) count += 1; // ChallengeAccepted
          if (data.battle.startPrice) count += 2; // PriceRequest/Response Start
          if (data.battle.endPrice) count += 2; // PriceRequest/Response Final
          if (data.battle.result) count += 1; // BattleResultNotification
          if (data.battle.acks?.challengerAcked && data.battle.acks?.opponentAcked) count += 1; // StatsAcknowledged
          setMessageCount(count);
        }
      } catch (error) {
        console.error('Failed to fetch message count:', error);
      }
    };

    fetchCount();
    const interval = setInterval(fetchCount, 2000);
    return () => clearInterval(interval);
  }, [battleId]);

  return (
    <div className="flex items-center gap-2 text-xs text-gray-400">
      <Activity className="w-3 h-3" />
      <span className="font-mono">{messageCount}/8 messages</span>
      <div className="flex gap-0.5">
        {[...Array(8)].map((_, i) => (
          <div
            key={i}
            className={`w-1 h-3 rounded-full ${i < messageCount ? 'bg-green-500' : 'bg-gray-700'}`}
          />
        ))}
      </div>
    </div>
  );
}
