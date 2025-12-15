/**
 * Linera Context Provider for FlashDuel
 * Provides wallet connection and application interaction throughout the app
 * NOTE: Simplified version using HTTP-based GraphQL (no WASM required)
 */

import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { CONFIG } from '../config';

// Simple provider type (no WASM dependency)
interface LineraProvider {
  chainId: string;
  address: string;
}

interface LineraContextType {
  provider: LineraProvider | null;
  isConnected: boolean;
  isConnecting: boolean;
  error: string | null;
  chainId: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  query: <T = any>(query: string, appId?: string) => Promise<T | null>;
  mutate: (mutation: string, appId?: string) => Promise<any>;
}

const LineraContext = createContext<LineraContextType | null>(null);

interface LineraProviderProps {
  children: ReactNode;
  autoConnect?: boolean;
}

export function LineraContextProvider({ children, autoConnect: _autoConnect = false }: LineraProviderProps) {
  const [provider, setProvider] = useState<LineraProvider | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Simple connect - just use chain ID from config (no WASM wallet)
  const connect = useCallback(async () => {
    if (isConnecting || provider) return;

    setIsConnecting(true);
    setError(null);

    try {
      // Use chain ID from config as the "connected" identity
      const chainId = CONFIG.BATTLE_CHAIN_ID || '';
      setProvider({ chainId, address: chainId });
    } catch (e: any) {
      const errorMsg = e.message || 'Failed to connect';
      setError(errorMsg);
      console.error('[LineraContext] Connection error:', e);
    } finally {
      setIsConnecting(false);
    }
  }, [isConnecting, provider]);

  const disconnect = useCallback(() => {
    setProvider(null);
    setError(null);
  }, []);

  // HTTP-based GraphQL query
  const query = useCallback(async <T = any>(queryStr: string, appId?: string): Promise<T | null> => {
    try {
      const targetAppId = appId || CONFIG.BATTLE_APP_ID;
      const chainId = CONFIG.BATTLE_CHAIN_ID;
      if (!targetAppId || !chainId) {
        throw new Error('No application ID or chain ID provided');
      }
      const url = `${CONFIG.SERVICE_URL}/chains/${chainId}/applications/${targetAppId}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: queryStr }),
      });
      const json = await response.json();
      return json.data as T;
    } catch (e: any) {
      console.error('[LineraContext] Query failed:', e);
      return null;
    }
  }, []);

  // HTTP-based GraphQL mutation
  const mutate = useCallback(async (mutation: string, appId?: string): Promise<any> => {
    const targetAppId = appId || CONFIG.BATTLE_APP_ID;
    const chainId = CONFIG.BATTLE_CHAIN_ID;
    if (!targetAppId || !chainId) {
      throw new Error('No application ID or chain ID provided');
    }
    const url = `${CONFIG.SERVICE_URL}/chains/${chainId}/applications/${targetAppId}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: mutation }),
    });
    return response.json();
  }, []);

  const value: LineraContextType = {
    provider,
    isConnected: !!provider,
    isConnecting,
    error,
    chainId: provider?.chainId || null,
    connect,
    disconnect,
    query,
    mutate,
  };

  return (
    <LineraContext.Provider value={value}>
      {children}
    </LineraContext.Provider>
  );
}

export function useLinera(): LineraContextType {
  const context = useContext(LineraContext);
  if (!context) {
    throw new Error('useLinera must be used within a LineraContextProvider');
  }
  return context;
}

export { LineraContext };
