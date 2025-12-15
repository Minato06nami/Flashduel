/**
 * CheCko Wallet Client Library
 *
 * Low-level wrapper around CheCko wallet provider API.
 * Handles wallet detection, connection, and transaction signing with robust error handling.
 *
 * SECURITY NOTES:
 * - All private keys remain in CheCko wallet - never exposed to application
 * - All transactions are signed client-side in the wallet extension
 * - User must explicitly approve each signature in CheCko UI
 */

import type {
  LineraWalletProvider,
  TransactionRequest,
  SignedTransaction,
  WalletError,
  WalletErrorType,
} from '../types/wallet';

// ============================================================================
// CONSTANTS
// ============================================================================

const WALLET_DETECTION_TIMEOUT = 3000; // 3 seconds to detect wallet
const CONNECTION_TIMEOUT = 60000; // 60 seconds for user to approve connection
const SIGNATURE_TIMEOUT = 120000; // 2 minutes for user to approve signature

// ============================================================================
// ERROR HANDLING
// ============================================================================

/**
 * Create a structured wallet error from an exception
 */
function createWalletError(
  type: WalletErrorType,
  message: string,
  originalError?: Error,
  context?: Record<string, any>
): WalletError {
  return {
    type,
    message,
    originalError,
    context,
  };
}

/**
 * Parse error from CheCko wallet rejection or failure
 */
function parseWalletError(error: any): WalletError {
  // User rejected connection/signature
  if (error?.code === 4001 || error?.message?.toLowerCase().includes('user rejected')) {
    return createWalletError(
      'USER_REJECTED',
      'Connection or signature rejected by user',
      error
    );
  }

  // No accounts available
  if (error?.code === 4100 || error?.message?.toLowerCase().includes('no accounts')) {
    return createWalletError(
      'ACCOUNT_UNAVAILABLE',
      'No accounts available in wallet',
      error
    );
  }

  // Network/chain mismatch
  if (error?.message?.toLowerCase().includes('chain') || error?.message?.toLowerCase().includes('network')) {
    return createWalletError(
      'NETWORK_MISMATCH',
      'Wallet is connected to a different network',
      error
    );
  }

  // Generic signature failure
  if (error?.message?.toLowerCase().includes('signature') || error?.message?.toLowerCase().includes('sign')) {
    return createWalletError(
      'SIGNATURE_FAILED',
      'Failed to sign transaction',
      error
    );
  }

  // Unknown error
  return createWalletError(
    'UNKNOWN',
    error?.message || 'An unknown wallet error occurred',
    error
  );
}

// ============================================================================
// WALLET DETECTION
// ============================================================================

/**
 * Get CheCko wallet provider from window object
 * Returns null if not installed or not detected within timeout
 */
export function getWalletProvider(): LineraWalletProvider | null {
  if (typeof window === 'undefined') {
    return null;
  }

  return window.linera || null;
}

/**
 * Check if CheCko wallet is installed
 */
export function isWalletInstalled(): boolean {
  return getWalletProvider() !== null;
}

/**
 * Wait for CheCko wallet to be injected into page
 * Some wallets inject asynchronously after page load
 */
export async function detectWallet(timeout: number = WALLET_DETECTION_TIMEOUT): Promise<boolean> {
  if (isWalletInstalled()) {
    return true;
  }

  return new Promise((resolve) => {
    const startTime = Date.now();

    const checkInterval = setInterval(() => {
      if (isWalletInstalled()) {
        clearInterval(checkInterval);
        resolve(true);
      } else if (Date.now() - startTime > timeout) {
        clearInterval(checkInterval);
        resolve(false);
      }
    }, 100);
  });
}

// ============================================================================
// CONNECTION MANAGEMENT
// ============================================================================

/**
 * Request user to connect their CheCko wallet
 * Opens CheCko UI for user approval
 *
 * @throws {WalletError} If wallet not installed, user rejects, or connection fails
 */
export async function connectWallet(): Promise<string[]> {
  const provider = getWalletProvider();

  if (!provider) {
    throw createWalletError(
      'NOT_INSTALLED',
      'CheCko wallet is not installed. Please install the CheCko browser extension.'
    );
  }

  try {
    // Request accounts with timeout
    const accounts = await Promise.race([
      provider.request({ method: 'linera_requestAccounts' }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error('Connection timeout - user did not approve within 60 seconds')),
          CONNECTION_TIMEOUT
        )
      ),
    ]);

    if (!accounts || accounts.length === 0) {
      throw createWalletError(
        'ACCOUNT_UNAVAILABLE',
        'No accounts available. Please create an account in CheCko wallet.'
      );
    }

    // Validate account format (should be 64 hex characters)
    for (const account of accounts) {
      if (!/^[a-f0-9]{64}$/.test(account)) {
        console.warn(`Invalid account format: ${account}`);
      }
    }

    return accounts;
  } catch (error: any) {
    throw parseWalletError(error);
  }
}

/**
 * Get currently connected accounts
 * Does not trigger connection prompt
 */
export async function getConnectedAccounts(): Promise<string[]> {
  const provider = getWalletProvider();

  if (!provider) {
    return [];
  }

  try {
    const accounts = await provider.request({ method: 'linera_accounts' });
    return accounts || [];
  } catch (error) {
    console.error('Failed to get connected accounts:', error);
    return [];
  }
}

/**
 * Get current chain ID from wallet
 */
export async function getChainId(): Promise<string | null> {
  const provider = getWalletProvider();

  if (!provider) {
    return null;
  }

  try {
    const chainId = await provider.request({ method: 'linera_chainId' });
    return chainId;
  } catch (error) {
    console.error('Failed to get chain ID:', error);
    return null;
  }
}

/**
 * Check if wallet is currently connected
 */
export function isWalletConnected(): boolean {
  const provider = getWalletProvider();
  return provider?.isConnected() ?? false;
}

// ============================================================================
// TRANSACTION SIGNING
// ============================================================================

/**
 * Sign a transaction/operation with CheCko wallet
 * Opens CheCko UI for user to review and approve
 *
 * @throws {WalletError} If wallet not connected, user rejects, or signing fails
 */
export async function signTransaction(request: TransactionRequest): Promise<SignedTransaction> {
  const provider = getWalletProvider();

  if (!provider) {
    throw createWalletError(
      'NOT_INSTALLED',
      'CheCko wallet is not installed'
    );
  }

  // Validate request structure
  if (!request.chainId || !request.applicationId || !request.operation) {
    throw createWalletError(
      'SIGNATURE_FAILED',
      'Invalid transaction request - missing required fields',
      undefined,
      { request }
    );
  }

  try {
    // Request signature with timeout
    const signedTx = await Promise.race([
      provider.request({
        method: 'linera_signTransaction',
        params: [request],
      }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error('Signature timeout - user did not approve within 2 minutes')),
          SIGNATURE_TIMEOUT
        )
      ),
    ]);

    // Validate signature result
    if (!signedTx || !signedTx.signature) {
      throw new Error('Invalid signature response - no signature returned');
    }

    return signedTx;
  } catch (error: any) {
    throw parseWalletError(error);
  }
}

// ============================================================================
// EVENT LISTENERS
// ============================================================================

/**
 * Listen for account changes (user switches account in wallet)
 */
export function onAccountsChanged(handler: (accounts: string[]) => void): () => void {
  const provider = getWalletProvider();

  if (!provider) {
    return () => {}; // No-op cleanup
  }

  provider.on('accountsChanged', handler);

  // Return cleanup function
  return () => {
    provider.removeListener('accountsChanged', handler);
  };
}

/**
 * Listen for chain changes (user switches network in wallet)
 */
export function onChainChanged(handler: (chainId: string) => void): () => void {
  const provider = getWalletProvider();

  if (!provider) {
    return () => {}; // No-op cleanup
  }

  provider.on('chainChanged', handler);

  // Return cleanup function
  return () => {
    provider.removeListener('chainChanged', handler);
  };
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Format chain ID for display (truncated)
 * Example: 0x1234567890abcdef... → 0x1234...cdef
 */
export function formatAddress(address: string): string {
  if (!address || address.length < 12) {
    return address;
  }
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/**
 * Validate chain ID format
 */
export function isValidChainId(chainId: string): boolean {
  return /^[a-f0-9]{64}$/.test(chainId);
}

/**
 * Generate a unique transaction ID
 */
export function generateTransactionId(): string {
  return `tx_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
}
