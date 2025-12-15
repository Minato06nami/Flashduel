import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { CONFIG } from '../config';

// Cross-chain message types - matches the 8-message flow architecture
export type TxType =
  // Battle lifecycle
  | 'battle_create'
  | 'battle_start'
  | 'battle_resolve'
  | 'battle_result'

  // Challenge flow (Battle <-> Bot)
  | 'challenge_request'   // Battle -> Bot: ChallengeRequest
  | 'challenge_accepted'  // Bot -> Battle: ChallengeAccepted
  | 'challenge_rejected'  // Bot -> Battle: ChallengeRejected

  // Price flow (Battle <-> Oracle)
  | 'price_request'       // Battle -> Oracle: PriceRequest
  | 'price_response'      // Oracle -> Battle: PriceResponse
  | 'price_update'        // Oracle price updated (via SubmitPrice operation)

  // Stats flow (Battle <-> Player)
  | 'stats_notification'  // Battle -> Player: BattleResultNotification
  | 'stats_ack'           // Player -> Battle: StatsAcknowledged
  | 'stats_record'

  // Legacy / general
  | 'price_fetch'
  | 'chain_connect'
  | 'chain_error';

export interface TxLogEntry {
  id: string;
  timestamp: Date;
  type: TxType;
  chain: 'battle' | 'oracle' | 'player';
  chainId: string;
  message: string;
  status: 'pending' | 'success' | 'error';
  latencyMs?: number;
  details?: string;
}

interface TxLogContextType {
  logs: TxLogEntry[];
  addLog: (entry: Omit<TxLogEntry, 'id' | 'timestamp'>) => string;
  updateLog: (id: string, updates: Partial<TxLogEntry>) => void;
  clearLogs: () => void;
  chainStatus: Record<'battle' | 'oracle' | 'player', 'live' | 'connecting' | 'error'>;
  setChainStatus: (chain: 'battle' | 'oracle' | 'player', status: 'live' | 'connecting' | 'error') => void;
}

const TxLogContext = createContext<TxLogContextType | undefined>(undefined);

export function TxLogProvider({ children }: { children: ReactNode }) {
  const [logs, setLogs] = useState<TxLogEntry[]>([]);
  const [chainStatus, setChainStatusState] = useState<Record<'battle' | 'oracle' | 'player', 'live' | 'connecting' | 'error'>>({
    battle: 'connecting',
    oracle: 'connecting',
    player: 'connecting',
  });

  const addLog = useCallback((entry: Omit<TxLogEntry, 'id' | 'timestamp'>): string => {
    const id = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const newEntry: TxLogEntry = {
      ...entry,
      id,
      timestamp: new Date(),
    };

    setLogs(prev => {
      // Keep only last 50 logs
      const updated = [newEntry, ...prev].slice(0, 50);
      return updated;
    });

    return id;
  }, []);

  const updateLog = useCallback((id: string, updates: Partial<TxLogEntry>) => {
    setLogs(prev => prev.map(log =>
      log.id === id ? { ...log, ...updates } : log
    ));
  }, []);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  const setChainStatus = useCallback((chain: 'battle' | 'oracle' | 'player', status: 'live' | 'connecting' | 'error') => {
    setChainStatusState(prev => ({ ...prev, [chain]: status }));
  }, []);

  return (
    <TxLogContext.Provider value={{ logs, addLog, updateLog, clearLogs, chainStatus, setChainStatus }}>
      {children}
    </TxLogContext.Provider>
  );
}

export function useTxLog() {
  const context = useContext(TxLogContext);
  if (!context) {
    throw new Error('useTxLog must be used within a TxLogProvider');
  }
  return context;
}

// Helper to get chain ID based on chain type
export function getChainIdForType(chain: 'battle' | 'oracle' | 'player'): string {
  switch (chain) {
    case 'battle':
      return CONFIG.BATTLE_CHAIN_ID;
    case 'oracle':
      return CONFIG.ORACLE_CHAIN_ID;
    case 'player':
      return CONFIG.PLAYER_CHAIN_ID;
  }
}

// Helper to format chain ID for display
export function formatChainId(chainId: string): string {
  if (!chainId || chainId.length < 12) return 'N/A';
  return `${chainId.slice(0, 6)}...${chainId.slice(-4)}`;
}
