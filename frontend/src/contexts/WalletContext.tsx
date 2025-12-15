/**
 * Wallet Context Provider
 *
 * Manages CheCko wallet connection state, account information, and transaction signing.
 * Provides wallet functionality throughout the application via React Context.
 *
 * FEATURES:
 * - Automatic wallet detection
 * - Connection persistence (localStorage)
 * - Account change listening
 * - Transaction signing with confirmation modal
 * - Comprehensive error handling
 * - Pending transaction tracking
 */

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';
import toast from 'react-hot-toast';
import type {
  WalletContextType,
  WalletStatus,
  WalletAccount,
  WalletError,
  TransactionRequest,
  SignedTransaction,
  PendingTransaction,
  PersistedWalletData,
  WalletConfig,
} from '../types/wallet';
import {
  isWalletInstalled,
  connectWallet as connectWalletClient,
  getConnectedAccounts,
  onAccountsChanged,
  signTransaction as signTransactionClient,
  formatAddress,
  generateTransactionId,
} from '../lib/walletClient';
import { PersistedWalletDataSchema } from '../types/wallet';

// ============================================================================
// CONSTANTS
// ============================================================================

const STORAGE_KEY = 'flashduel_wallet_connection';
const AUTO_RECONNECT_DELAY = 1000; // 1 second delay before auto-reconnect

// ============================================================================
// CONTEXT SETUP
// ============================================================================

const WalletContext = createContext<WalletContextType | null>(null);

// ============================================================================
// PROVIDER PROPS
// ============================================================================

interface WalletProviderProps {
  children: ReactNode;
  config?: WalletConfig;
}

// ============================================================================
// PROVIDER IMPLEMENTATION
// ============================================================================

export function WalletProvider({ children, config = {} }: WalletProviderProps) {
  const {
    autoConnect = true,
    debug = false,
    storageKey = STORAGE_KEY,
  } = config;

  // State
  const [status, setStatus] = useState<WalletStatus>('disconnected');
  const [account, setAccount] = useState<WalletAccount | null>(null);
  const [error, setError] = useState<WalletError | null>(null);
  const [pendingTransactions, setPendingTransactions] = useState<PendingTransaction[]>([]);

  // Refs for preventing race conditions
  const isConnectingRef = useRef(false);
  const cleanupFunctionsRef = useRef<Array<() => void>>([]);

  // Derived state
  const isConnected = status === 'connected' && account !== null;
  const isConnecting = status === 'connecting';

  // ============================================================================
  // LOGGING UTILITY
  // ============================================================================

  const log = useCallback(
    (...args: any[]) => {
      if (debug) {
        console.log('[WalletContext]', ...args);
      }
    },
    [debug]
  );

  // ============================================================================
  // LOCAL STORAGE HELPERS
  // ============================================================================

  const saveConnection = useCallback(
    (accountAddress: string) => {
      try {
        const data: PersistedWalletData = {
          address: accountAddress,
          connectedAt: Date.now(),
        };
        localStorage.setItem(storageKey, JSON.stringify(data));
        log('Saved connection to localStorage:', accountAddress);
      } catch (err) {
        console.error('Failed to save wallet connection:', err);
      }
    },
    [storageKey, log]
  );

  const loadConnection = useCallback((): PersistedWalletData | null => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (!stored) return null;

      const parsed = JSON.parse(stored);
      const validated = PersistedWalletDataSchema.parse(parsed);

      log('Loaded connection from localStorage:', validated.address);
      return validated;
    } catch (err) {
      log('Failed to load wallet connection:', err);
      // Clear invalid data
      localStorage.removeItem(storageKey);
      return null;
    }
  }, [storageKey, log]);

  const clearConnection = useCallback(() => {
    try {
      localStorage.removeItem(storageKey);
      log('Cleared connection from localStorage');
    } catch (err) {
      console.error('Failed to clear wallet connection:', err);
    }
  }, [storageKey, log]);

  // ============================================================================
  // CONNECTION MANAGEMENT
  // ============================================================================

  const connect = useCallback(async () => {
    // Prevent concurrent connection attempts
    if (isConnectingRef.current) {
      log('Connection already in progress, ignoring duplicate request');
      return;
    }

    // Already connected
    if (isConnected) {
      log('Already connected, ignoring connect request');
      return;
    }

    // Check if wallet is installed
    if (!isWalletInstalled()) {
      const error: WalletError = {
        type: 'NOT_INSTALLED',
        message: 'CheCko wallet is not installed. Please install the CheCko browser extension.',
      };
      setError(error);
      setStatus('error');
      toast.error(error.message, { duration: 5000 });
      return;
    }

    isConnectingRef.current = true;
    setStatus('connecting');
    setError(null);

    try {
      log('Requesting wallet connection...');

      // Request connection
      const accounts = await connectWalletClient();

      if (!accounts || accounts.length === 0) {
        throw new Error('No accounts returned from wallet');
      }

      // Use first account
      const primaryAccount = accounts[0];
      const walletAccount: WalletAccount = {
        address: primaryAccount,
        shortAddress: formatAddress(primaryAccount),
        connectedAt: Date.now(),
      };

      setAccount(walletAccount);
      setStatus('connected');
      saveConnection(primaryAccount);

      log('Connected successfully:', walletAccount);
      toast.success('Wallet connected successfully!', {
        icon: '🔗',
        duration: 3000,
      });
    } catch (err: any) {
      log('Connection failed:', err);

      const walletError: WalletError = err;
      setError(walletError);
      setStatus('error');

      // Show user-friendly error message
      if (walletError.type !== 'USER_REJECTED') {
        toast.error(walletError.message, { duration: 5000 });
      }
    } finally {
      isConnectingRef.current = false;
    }
  }, [isConnected, saveConnection, log]);

  const disconnect = useCallback(() => {
    log('Disconnecting wallet...');

    setAccount(null);
    setStatus('disconnected');
    setError(null);
    setPendingTransactions([]);
    clearConnection();

    toast('Wallet disconnected', {
      icon: '🔌',
      duration: 2000,
    });

    log('Disconnected successfully');
  }, [clearConnection, log]);

  // ============================================================================
  // AUTO-RECONNECT ON MOUNT
  // ============================================================================

  useEffect(() => {
    if (!autoConnect) return;

    const attemptReconnect = async () => {
      log('Checking for previous connection...');

      const persisted = loadConnection();
      if (!persisted) {
        log('No previous connection found');
        return;
      }

      // Check if wallet is still installed
      if (!isWalletInstalled()) {
        log('Wallet not installed, clearing persisted connection');
        clearConnection();
        return;
      }

      try {
        // Check if account is still connected
        const accounts = await getConnectedAccounts();

        if (accounts.includes(persisted.address)) {
          log('Reconnecting to previous account:', persisted.address);

          const walletAccount: WalletAccount = {
            address: persisted.address,
            shortAddress: formatAddress(persisted.address),
            connectedAt: persisted.connectedAt,
          };

          setAccount(walletAccount);
          setStatus('connected');

          toast('Wallet reconnected', {
            icon: '🔗',
            duration: 2000,
          });
        } else {
          log('Previous account no longer connected, clearing');
          clearConnection();
        }
      } catch (err) {
        log('Failed to reconnect:', err);
        clearConnection();
      }
    };

    // Delay reconnect to avoid flash of disconnected state
    const timer = setTimeout(attemptReconnect, AUTO_RECONNECT_DELAY);

    return () => clearTimeout(timer);
  }, [autoConnect, loadConnection, clearConnection, log]);

  // ============================================================================
  // ACCOUNT CHANGE LISTENER
  // ============================================================================

  useEffect(() => {
    if (!isWalletInstalled()) return;

    log('Setting up account change listener');

    const cleanup = onAccountsChanged((accounts) => {
      log('Accounts changed:', accounts);

      if (!accounts || accounts.length === 0) {
        // User disconnected in wallet
        log('No accounts, disconnecting');
        disconnect();
      } else if (account && !accounts.includes(account.address)) {
        // Current account no longer available, switch to new account
        log('Current account removed, switching to:', accounts[0]);

        const newAccount: WalletAccount = {
          address: accounts[0],
          shortAddress: formatAddress(accounts[0]),
          connectedAt: Date.now(),
        };

        setAccount(newAccount);
        saveConnection(accounts[0]);

        toast('Switched to different account', {
          icon: '🔄',
          duration: 3000,
        });
      }
    });

    cleanupFunctionsRef.current.push(cleanup);

    return () => {
      cleanup();
    };
  }, [account, disconnect, saveConnection, log]);

  // ============================================================================
  // TRANSACTION SIGNING
  // ============================================================================

  const signTransaction = useCallback(
    async (request: TransactionRequest): Promise<SignedTransaction> => {
      if (!isConnected || !account) {
        throw new Error('Wallet not connected. Please connect your wallet first.');
      }

      log('Signing transaction:', request);

      // Create pending transaction
      const txId = generateTransactionId();
      const pendingTx: PendingTransaction = {
        id: txId,
        chainId: request.chainId,
        applicationId: request.applicationId,
        operation: request.operation,
        description: request.metadata?.description || 'Transaction',
        createdAt: Date.now(),
        status: 'signing',
      };

      setPendingTransactions((prev) => [...prev, pendingTx]);

      try {
        // Request signature from wallet
        const signedTx = await signTransactionClient(request);

        // Update pending transaction status
        setPendingTransactions((prev) =>
          prev.map((tx) =>
            tx.id === txId ? { ...tx, status: 'confirmed' as const } : tx
          )
        );

        log('Transaction signed successfully:', signedTx);

        toast.success('Transaction signed successfully!', {
          icon: '✍️',
          duration: 3000,
        });

        // Remove from pending after short delay
        setTimeout(() => {
          setPendingTransactions((prev) => prev.filter((tx) => tx.id !== txId));
        }, 3000);

        return signedTx;
      } catch (err: any) {
        log('Transaction signing failed:', err);

        // Update pending transaction status
        setPendingTransactions((prev) =>
          prev.map((tx) =>
            tx.id === txId ? { ...tx, status: 'failed' as const } : tx
          )
        );

        // Remove from pending after delay
        setTimeout(() => {
          setPendingTransactions((prev) => prev.filter((tx) => tx.id !== txId));
        }, 5000);

        // Handle user rejection gracefully
        if (err.type === 'USER_REJECTED') {
          toast('Signature cancelled', {
            icon: '🚫',
            duration: 2000,
          });
        } else {
          toast.error(err.message || 'Failed to sign transaction', {
            duration: 5000,
          });
        }

        throw err;
      }
    },
    [isConnected, account, log]
  );

  // ============================================================================
  // UTILITY METHODS
  // ============================================================================

  const clearError = useCallback(() => {
    setError(null);
    if (status === 'error') {
      setStatus('disconnected');
    }
  }, [status]);

  const clearPendingTransaction = useCallback((id: string) => {
    setPendingTransactions((prev) => prev.filter((tx) => tx.id !== id));
  }, []);

  const isWalletInstalledCheck = useCallback(() => {
    return isWalletInstalled();
  }, []);

  // ============================================================================
  // CLEANUP ON UNMOUNT
  // ============================================================================

  useEffect(() => {
    return () => {
      log('Cleaning up wallet context');
      cleanupFunctionsRef.current.forEach((cleanup) => cleanup());
      cleanupFunctionsRef.current = [];
    };
  }, [log]);

  // ============================================================================
  // CONTEXT VALUE
  // ============================================================================

  const value: WalletContextType = {
    status,
    account,
    error,
    isConnected,
    isConnecting,
    connect,
    disconnect,
    signTransaction,
    pendingTransactions,
    clearPendingTransaction,
    clearError,
    isWalletInstalled: isWalletInstalledCheck,
  };

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

// ============================================================================
// HOOK
// ============================================================================

/**
 * Hook to access wallet context
 * @throws {Error} If used outside WalletProvider
 */
export function useWallet(): WalletContextType {
  const context = useContext(WalletContext);

  if (!context) {
    throw new Error('useWallet must be used within a WalletProvider');
  }

  return context;
}

// ============================================================================
// EXPORTS
// ============================================================================

export { WalletContext };
export type { WalletProviderProps };
