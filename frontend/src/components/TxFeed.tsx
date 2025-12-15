import { useTxLog, type TxLogEntry, formatChainId } from '../contexts/TxLogContext';
import {
  Swords,
  Activity,
  TrendingUp,
  CheckCircle,
  XCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Bot,
  Database,
  MessageSquare,
  Send,
  Inbox,
  ExternalLink,
} from 'lucide-react';

// Conway testnet explorer URL
const EXPLORER_BASE_URL = 'https://linera.dev/explorer';

// Generate explorer link for a chain/transaction
function getExplorerLink(chainId?: string): string | null {
  if (!chainId) return null;
  return `${EXPLORER_BASE_URL}/chain/${chainId}`;
}
import { useState } from 'react';

// Get icon for cross-chain message types
function getIcon(type: TxLogEntry['type']) {
  switch (type) {
    // Battle lifecycle
    case 'battle_create':
      return <Swords className="w-3.5 h-3.5" />;
    case 'battle_start':
      return <Swords className="w-3.5 h-3.5" />;
    case 'battle_resolve':
      return <Swords className="w-3.5 h-3.5" />;
    case 'battle_result':
      return <TrendingUp className="w-3.5 h-3.5" />;

    // Challenge flow (Battle <-> Bot)
    case 'challenge_request':
      return <Send className="w-3.5 h-3.5" />;
    case 'challenge_accepted':
      return <Bot className="w-3.5 h-3.5" />;
    case 'challenge_rejected':
      return <XCircle className="w-3.5 h-3.5" />;

    // Price flow (Battle <-> Oracle)
    case 'price_request':
      return <Send className="w-3.5 h-3.5" />;
    case 'price_response':
      return <Database className="w-3.5 h-3.5" />;
    case 'price_fetch':
    case 'price_update':
      return <Database className="w-3.5 h-3.5" />;

    // Stats flow (Battle <-> Player)
    case 'stats_notification':
      return <Send className="w-3.5 h-3.5" />;
    case 'stats_ack':
      return <Inbox className="w-3.5 h-3.5" />;
    case 'stats_record':
      return <TrendingUp className="w-3.5 h-3.5" />;

    // General
    case 'chain_connect':
    case 'chain_error':
      return <Activity className="w-3.5 h-3.5" />;

    default:
      return <MessageSquare className="w-3.5 h-3.5" />;
  }
}

function getChainColor(chain: TxLogEntry['chain']) {
  switch (chain) {
    case 'battle':
      return 'text-cyan-400';
    case 'oracle':
      return 'text-purple-400';
    case 'player':
      return 'text-green-400';
  }
}

function getStatusIcon(status: TxLogEntry['status']) {
  switch (status) {
    case 'pending':
      return <Loader2 className="w-3 h-3 animate-spin text-yellow-400" />;
    case 'success':
      return <CheckCircle className="w-3 h-3 text-green-400" />;
    case 'error':
      return <XCircle className="w-3 h-3 text-red-400" />;
  }
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function TxLogItem({ log }: { log: TxLogEntry }) {
  const explorerLink = getExplorerLink(log.chainId);

  return (
    <div className="flex items-start gap-2 py-1.5 border-b border-gray-800/50 last:border-0">
      {/* Timestamp */}
      <span className="text-[10px] font-mono text-gray-600 w-16 flex-shrink-0">
        [{formatTime(log.timestamp)}]
      </span>

      {/* Status icon */}
      <div className="flex-shrink-0 mt-0.5">
        {getStatusIcon(log.status)}
      </div>

      {/* Icon */}
      <div className={`flex-shrink-0 mt-0.5 ${getChainColor(log.chain)}`}>
        {getIcon(log.type)}
      </div>

      {/* Message */}
      <div className="flex-1 min-w-0">
        <span className="text-xs text-gray-300">{log.message}</span>
        {log.chainId && (
          <span className={`text-[10px] ml-1 ${getChainColor(log.chain)}`}>
            ({formatChainId(log.chainId)})
          </span>
        )}
        {log.latencyMs !== undefined && log.status === 'success' && (
          <span className="text-[10px] text-gray-500 ml-1">
            {log.latencyMs}ms
          </span>
        )}
      </div>

      {/* Explorer link - Verify on-chain */}
      {explorerLink && log.status === 'success' && (
        <a
          href={explorerLink}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-shrink-0 text-cyan-500 hover:text-cyan-400 transition-colors"
          title="Verify on Explorer"
          onClick={(e) => e.stopPropagation()}
        >
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );
}

interface TxFeedProps {
  maxItems?: number;
  collapsible?: boolean;
  title?: string;
}

export function TxFeed({ maxItems = 10, collapsible = true, title = "Cross-Chain Activity" }: TxFeedProps) {
  const { logs } = useTxLog();
  const [collapsed, setCollapsed] = useState(false);

  const displayLogs = logs.slice(0, maxItems);
  const hasLogs = displayLogs.length > 0;

  return (
    <div className="border border-cyan-900/30 rounded-lg bg-black/40 backdrop-blur-sm overflow-hidden">
      {/* Header */}
      <div
        className={`
          flex items-center justify-between px-3 py-2 border-b border-cyan-900/30
          ${collapsible ? 'cursor-pointer hover:bg-cyan-900/10' : ''}
        `}
        onClick={() => collapsible && setCollapsed(!collapsed)}
      >
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-cyan-400" />
          <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider">
            {title}
          </span>
          {hasLogs && (
            <span className="text-[10px] px-1.5 py-0.5 bg-cyan-500/20 rounded text-cyan-300">
              {logs.length}
            </span>
          )}
        </div>

        {collapsible && (
          <div className="text-gray-500">
            {collapsed ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </div>
        )}
      </div>

      {/* Content */}
      {!collapsed && (
        <div className="px-3 py-2 max-h-48 overflow-y-auto">
          {hasLogs ? (
            displayLogs.map(log => (
              <TxLogItem key={log.id} log={log} />
            ))
          ) : (
            <div className="text-center text-xs text-gray-500 py-4">
              <Activity className="w-5 h-5 mx-auto mb-2 opacity-50" />
              Waiting for cross-chain activity...
              <div className="mt-1 text-[10px]">
                Start a battle to see transactions flow between chains
              </div>
            </div>
          )}
        </div>
      )}

      {/* Footer - Chain legend */}
      {!collapsed && hasLogs && (
        <div className="px-3 py-1.5 border-t border-cyan-900/30 flex items-center justify-center gap-4 text-[10px]">
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-cyan-400" />
            <span className="text-gray-500">Battle</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-purple-400" />
            <span className="text-gray-500">Oracle</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-green-400" />
            <span className="text-gray-500">Player</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-orange-400" />
            <span className="text-gray-500">Bot</span>
          </div>
        </div>
      )}
    </div>
  );
}

// Compact inline version for battle view
export function TxFeedInline() {
  const { logs } = useTxLog();
  const recentLogs = logs.slice(0, 5);

  if (recentLogs.length === 0) return null;

  return (
    <div className="space-y-1 text-xs">
      {recentLogs.map(log => (
        <div key={log.id} className="flex items-center gap-2">
          {getStatusIcon(log.status)}
          <span className={getChainColor(log.chain)}>{getIcon(log.type)}</span>
          <span className="text-gray-400">{log.message}</span>
          {log.latencyMs !== undefined && log.status === 'success' && (
            <span className="text-gray-600">({log.latencyMs}ms)</span>
          )}
        </div>
      ))}
    </div>
  );
}
