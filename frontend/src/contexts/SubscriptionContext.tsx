/**
 * Subscription Context Provider
 *
 * Provides centralized WebSocket subscription management for the entire app.
 * Features:
 * - Automatic connection on mount
 * - Graceful cleanup on unmount
 * - Connection state monitoring
 * - Subscription manager access
 */

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from 'react';
import { CONFIG } from '../config';
import {
  SubscriptionClient,
  createLineraSubscriptionClient,
} from '../lib/subscriptions/client';
import { SubscriptionManager } from '../lib/subscriptions/manager';
import type { ConnectionState } from '../lib/subscriptions/schemas';

interface SubscriptionContextType {
  // Battle chain subscription manager
  battleManager: SubscriptionManager | null;
  battleConnectionState: ConnectionState;

  // Oracle chain subscription manager
  oracleManager: SubscriptionManager | null;
  oracleConnectionState: ConnectionState;

  // Player chain subscription manager
  playerManager: SubscriptionManager | null;
  playerConnectionState: ConnectionState;

  // Overall readiness
  isReady: boolean;
}

const SubscriptionContext = createContext<SubscriptionContextType | null>(null);

interface SubscriptionProviderProps {
  children: ReactNode;
  autoConnect?: boolean;
}

/**
 * SubscriptionProvider - Manages WebSocket connections for all chains
 *
 * Establishes WebSocket connections to:
 * - Battle chain (battle state updates)
 * - Oracle chain (price updates)
 * - Player chain (stats updates)
 *
 * Automatically reconnects on disconnect and provides subscription managers
 * for custom hooks to use.
 */
export function SubscriptionProvider({
  children,
  autoConnect = true,
}: SubscriptionProviderProps) {
  // Battle chain
  const [battleClient] = useState<SubscriptionClient | null>(() => {
    if (!CONFIG.BATTLE_CHAIN_ID || !CONFIG.BATTLE_APP_ID) {
      console.warn('[SubscriptionProvider] Battle chain not configured');
      return null;
    }
    return createLineraSubscriptionClient(
      CONFIG.BATTLE_CHAIN_ID,
      CONFIG.BATTLE_APP_ID
    );
  });
  const [battleManager] = useState<SubscriptionManager | null>(() =>
    battleClient ? new SubscriptionManager(battleClient) : null
  );
  const [battleConnectionState, setBattleConnectionState] = useState<ConnectionState>('disconnected');

  // Oracle chain
  const [oracleClient] = useState<SubscriptionClient | null>(() => {
    if (!CONFIG.ORACLE_CHAIN_ID || !CONFIG.ORACLE_APP_ID) {
      console.warn('[SubscriptionProvider] Oracle chain not configured');
      return null;
    }
    return createLineraSubscriptionClient(
      CONFIG.ORACLE_CHAIN_ID,
      CONFIG.ORACLE_APP_ID
    );
  });
  const [oracleManager] = useState<SubscriptionManager | null>(() =>
    oracleClient ? new SubscriptionManager(oracleClient) : null
  );
  const [oracleConnectionState, setOracleConnectionState] = useState<ConnectionState>('disconnected');

  // Player chain
  const [playerClient] = useState<SubscriptionClient | null>(() => {
    if (!CONFIG.PLAYER_CHAIN_ID || !CONFIG.PLAYER_APP_ID) {
      console.warn('[SubscriptionProvider] Player chain not configured');
      return null;
    }
    return createLineraSubscriptionClient(
      CONFIG.PLAYER_CHAIN_ID,
      CONFIG.PLAYER_APP_ID
    );
  });
  const [playerManager] = useState<SubscriptionManager | null>(() =>
    playerClient ? new SubscriptionManager(playerClient) : null
  );
  const [playerConnectionState, setPlayerConnectionState] = useState<ConnectionState>('disconnected');

  // Track if initial connection attempted
  const initialConnectionAttempted = useRef(false);

  // Auto-connect on mount
  useEffect(() => {
    if (!autoConnect || initialConnectionAttempted.current) {
      return;
    }

    initialConnectionAttempted.current = true;

    console.log('[SubscriptionProvider] Auto-connecting to WebSocket services...');

    // Connect to battle chain
    if (battleClient) {
      battleClient.connect().catch(error => {
        console.error('[SubscriptionProvider] Battle chain connection failed:', error);
      });
    }

    // Connect to oracle chain
    if (oracleClient) {
      oracleClient.connect().catch(error => {
        console.error('[SubscriptionProvider] Oracle chain connection failed:', error);
      });
    }

    // Connect to player chain
    if (playerClient) {
      playerClient.connect().catch(error => {
        console.error('[SubscriptionProvider] Player chain connection failed:', error);
      });
    }
  }, [autoConnect, battleClient, oracleClient, playerClient]);

  // Listen to connection state changes
  useEffect(() => {
    if (!battleClient) return;

    const unsubscribe = battleClient.onStateChange(setBattleConnectionState);
    setBattleConnectionState(battleClient.getState());

    return unsubscribe;
  }, [battleClient]);

  useEffect(() => {
    if (!oracleClient) return;

    const unsubscribe = oracleClient.onStateChange(setOracleConnectionState);
    setOracleConnectionState(oracleClient.getState());

    return unsubscribe;
  }, [oracleClient]);

  useEffect(() => {
    if (!playerClient) return;

    const unsubscribe = playerClient.onStateChange(setPlayerConnectionState);
    setPlayerConnectionState(playerClient.getState());

    return unsubscribe;
  }, [playerClient]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      console.log('[SubscriptionProvider] Cleaning up...');

      if (battleManager) {
        battleManager.unsubscribeAll();
      }
      if (battleClient) {
        battleClient.disconnect();
      }

      if (oracleManager) {
        oracleManager.unsubscribeAll();
      }
      if (oracleClient) {
        oracleClient.disconnect();
      }

      if (playerManager) {
        playerManager.unsubscribeAll();
      }
      if (playerClient) {
        playerClient.disconnect();
      }
    };
  }, [battleManager, battleClient, oracleManager, oracleClient, playerManager, playerClient]);

  // Calculate overall readiness (at least battle or oracle connected)
  const isReady =
    battleConnectionState === 'connected' ||
    oracleConnectionState === 'connected' ||
    playerConnectionState === 'connected';

  const value: SubscriptionContextType = {
    battleManager,
    battleConnectionState,
    oracleManager,
    oracleConnectionState,
    playerManager,
    playerConnectionState,
    isReady,
  };

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

/**
 * useSubscription - Hook to access subscription managers
 */
export function useSubscription(): SubscriptionContextType {
  const context = useContext(SubscriptionContext);
  if (!context) {
    throw new Error('useSubscription must be used within a SubscriptionProvider');
  }
  return context;
}
