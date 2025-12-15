/**
 * CheCko Wallet Type Definitions
 *
 * Provides comprehensive TypeScript types for CheCko wallet integration.
 * CheCko is Linera's browser extension wallet, similar to MetaMask for Ethereum.
 */

import { z } from 'zod';

// ============================================================================
// WALLET PROVIDER TYPES
// ============================================================================

/**
 * CheCko wallet provider interface
 * Available at window.linera when extension is installed
 */
export interface LineraWalletProvider {
  /**
   * Request user to connect their wallet
   * Returns array of account addresses (chain IDs in Linera)
   */
  request(args: { method: 'linera_requestAccounts' }): Promise<string[]>;

  /**
   * Get currently connected accounts
   * Returns empty array if not connected
   */
  request(args: { method: 'linera_accounts' }): Promise<string[]>;

  /**
   * Sign a transaction/operation
   * User must approve in CheCko UI
   */
  request(args: {
    method: 'linera_signTransaction';
    params: [TransactionRequest];
  }): Promise<SignedTransaction>;

  /**
   * Get current chain ID
   */
  request(args: { method: 'linera_chainId' }): Promise<string>;

  /**
   * Listen to account changes
   */
  on(event: 'accountsChanged', handler: (accounts: string[]) => void): void;

  /**
   * Listen to chain changes
   */
  on(event: 'chainChanged', handler: (chainId: string) => void): void;

  /**
   * Remove event listener
   */
  removeListener(event: 'accountsChanged' | 'chainChanged', handler: (...args: any[]) => void): void;

  /**
   * Check if wallet is connected
   */
  isConnected(): boolean;
}

/**
 * Window augmentation for CheCko provider
 */
declare global {
  interface Window {
    linera?: LineraWalletProvider;
  }
}

// ============================================================================
// TRANSACTION TYPES
// ============================================================================

/**
 * Transaction request structure for CheCko signing
 */
export interface TransactionRequest {
  chainId: string;
  applicationId: string;
  operation: Record<string, any>;
  metadata?: {
    description?: string;
    icon?: string;
  };
}

/**
 * Signed transaction result from CheCko
 */
export interface SignedTransaction {
  chainId: string;
  applicationId: string;
  operation: Record<string, any>;
  signature: string;
  timestamp: number;
}

// ============================================================================
// WALLET STATE TYPES
// ============================================================================

/**
 * Wallet connection status
 */
export type WalletStatus =
  | 'disconnected'   // No wallet connected
  | 'connecting'     // Connection request in progress
  | 'connected'      // Wallet connected successfully
  | 'error';         // Connection or operation error

/**
 * Wallet error types for better error handling
 */
export type WalletErrorType =
  | 'NOT_INSTALLED'        // CheCko extension not detected
  | 'USER_REJECTED'        // User rejected connection/signature
  | 'ALREADY_CONNECTING'   // Connection already in progress
  | 'NETWORK_MISMATCH'     // Chain ID doesn't match expected
  | 'ACCOUNT_UNAVAILABLE'  // No accounts available
  | 'SIGNATURE_FAILED'     // Transaction signing failed
  | 'UNKNOWN';             // Unknown error

/**
 * Structured wallet error with context
 */
export interface WalletError {
  type: WalletErrorType;
  message: string;
  originalError?: Error;
  context?: Record<string, any>;
}

/**
 * Wallet account information
 */
export interface WalletAccount {
  address: string;           // Chain ID (64 hex characters)
  shortAddress: string;      // Truncated for display (0x1234...5678)
  connectedAt: number;       // Timestamp of connection
}

/**
 * Pending transaction state
 */
export interface PendingTransaction {
  id: string;
  chainId: string;
  applicationId: string;
  operation: Record<string, any>;
  description: string;
  createdAt: number;
  status: 'pending' | 'signing' | 'submitting' | 'confirmed' | 'failed';
}

// ============================================================================
// WALLET CONTEXT TYPES
// ============================================================================

/**
 * Wallet context state and methods
 */
export interface WalletContextType {
  // Connection state
  status: WalletStatus;
  account: WalletAccount | null;
  error: WalletError | null;
  isConnected: boolean;
  isConnecting: boolean;

  // Connection methods
  connect: () => Promise<void>;
  disconnect: () => void;

  // Transaction signing
  signTransaction: (request: TransactionRequest) => Promise<SignedTransaction>;

  // Pending transactions
  pendingTransactions: PendingTransaction[];
  clearPendingTransaction: (id: string) => void;

  // Utility methods
  clearError: () => void;
  isWalletInstalled: () => boolean;
}

// ============================================================================
// LOCAL STORAGE TYPES
// ============================================================================

/**
 * Persisted wallet connection data
 */
export interface PersistedWalletData {
  address: string;
  connectedAt: number;
  chainId?: string;
}

// ============================================================================
// ZOD SCHEMAS FOR RUNTIME VALIDATION
// ============================================================================

/**
 * Schema for validating Linera chain IDs (64 hex characters)
 */
export const ChainIdSchema = z.string().regex(/^[a-f0-9]{64}$/, { message: 'Invalid chain ID format' });

/**
 * Schema for validating application IDs (64 hex characters)
 */
export const ApplicationIdSchema = z.string().regex(/^[a-f0-9]{64}$/, { message: 'Invalid application ID format' });

/**
 * Schema for validating wallet account addresses
 */
export const WalletAccountSchema = z.object({
  address: ChainIdSchema,
  shortAddress: z.string(),
  connectedAt: z.number(),
});

/**
 * Schema for validating persisted wallet data
 */
export const PersistedWalletDataSchema = z.object({
  address: ChainIdSchema,
  connectedAt: z.number(),
  chainId: ChainIdSchema.optional(),
});

/**
 * Schema for validating transaction request
 */
export const TransactionRequestSchema = z.object({
  chainId: ChainIdSchema,
  applicationId: ApplicationIdSchema,
  operation: z.record(z.string(), z.any()),
  metadata: z.object({
    description: z.string().optional(),
    icon: z.string().optional(),
  }).optional(),
});

/**
 * Schema for validating signed transaction
 */
export const SignedTransactionSchema = z.object({
  chainId: ChainIdSchema,
  applicationId: ApplicationIdSchema,
  operation: z.record(z.string(), z.any()),
  signature: z.string().min(1),
  timestamp: z.number(),
});

// ============================================================================
// UTILITY TYPES
// ============================================================================

/**
 * Transaction description for UI display
 */
export interface TransactionDescription {
  title: string;
  operation: string;
  details: Array<{ label: string; value: string }>;
  icon?: React.ReactNode;
}

/**
 * Wallet configuration
 */
export interface WalletConfig {
  /** Auto-connect on mount if previously connected */
  autoConnect?: boolean;
  /** Show verbose logging for debugging */
  debug?: boolean;
  /** Custom storage key for persistence */
  storageKey?: string;
  /** Expected chain ID for network validation */
  expectedChainId?: string;
}
