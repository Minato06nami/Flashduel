# CheCko Wallet Integration - FlashDuel

Production-ready CheCko wallet integration for FlashDuel, proving decentralization through wallet-signed transactions for Linera Wave 6.

## Overview

This implementation provides complete CheCko wallet integration with:

- **Wallet Detection & Connection**: Automatic detection of CheCko browser extension
- **Transaction Signing**: All battle operations require wallet signatures
- **Connection Persistence**: Wallet stays connected across page reloads
- **Error Handling**: Comprehensive error handling with user-friendly messages
- **Combat-Themed UI**: Matches FlashDuel's aggressive arena aesthetic
- **Production-Ready**: Type-safe, validated, with error boundaries

## Architecture

### File Structure

```
src/
├── types/
│   └── wallet.ts                 # TypeScript type definitions + Zod schemas
├── lib/
│   └── walletClient.ts           # Low-level CheCko API wrapper
├── contexts/
│   └── WalletContext.tsx         # React Context provider for wallet state
├── hooks/
│   └── useWallet.ts              # Convenience hook
├── components/
│   ├── WalletButton.tsx          # Main connect/disconnect button
│   ├── WalletAddress.tsx         # Address display with copy functionality
│   ├── TransactionModal.tsx      # Transaction confirmation modal
│   └── WalletErrorBoundary.tsx   # Error boundary for wallet errors
└── ...
```

### Data Flow

```
User Action
    ↓
WalletButton (UI)
    ↓
WalletContext (State Management)
    ↓
walletClient (API Wrapper)
    ↓
window.linera (CheCko Provider)
    ↓
CheCko Extension (User Approval)
    ↓
Signed Transaction
    ↓
Linera Network
```

## Key Components

### 1. WalletContext

**Location**: `src/contexts/WalletContext.tsx`

Manages all wallet state and operations:

```typescript
const {
  status,            // 'disconnected' | 'connecting' | 'connected' | 'error'
  account,           // WalletAccount | null
  error,             // WalletError | null
  isConnected,       // boolean
  isConnecting,      // boolean
  connect,           // () => Promise<void>
  disconnect,        // () => void
  signTransaction,   // (request: TransactionRequest) => Promise<SignedTransaction>
} = useWallet();
```

**Features**:
- Auto-reconnect on page load (if previously connected)
- Account change detection
- Connection persistence via localStorage
- Pending transaction tracking

### 2. WalletButton

**Location**: `src/components/WalletButton.tsx`

Main UI component for wallet interaction:

```tsx
import { WalletButton } from './components/WalletButton';

<WalletButton />
```

**States**:
- **Not Installed**: Shows "Install CheCko" with link
- **Disconnected**: Shows "Connect Wallet" (gradient fire/ice button)
- **Connecting**: Shows loading spinner
- **Connected**: Shows wallet address with dropdown menu
- **Error**: Shows error state with tooltip

### 3. TransactionModal

**Location**: `src/components/TransactionModal.tsx`

Confirmation modal before signing transactions:

```tsx
<TransactionModal
  isOpen={showTxModal}
  onClose={handleCancel}
  onConfirm={handleConfirm}
  request={txRequest}
  isLoading={isSigning}
/>
```

**Features**:
- Displays full operation details
- Shows chain and application IDs
- Security notice before signing
- Aggressive combat styling

### 4. walletClient

**Location**: `src/lib/walletClient.ts`

Low-level API wrapper with error handling:

```typescript
// Wallet detection
isWalletInstalled(): boolean
detectWallet(timeout?: number): Promise<boolean>

// Connection
connectWallet(): Promise<string[]>
getConnectedAccounts(): Promise<string[]>
getChainId(): Promise<string | null>

// Signing
signTransaction(request: TransactionRequest): Promise<SignedTransaction>

// Event listeners
onAccountsChanged(handler: (accounts: string[]) => void): () => void
onChainChanged(handler: (chainId: string) => void): () => void
```

## Usage Examples

### Basic Connection

```typescript
import { useWallet } from '../hooks/useWallet';

function MyComponent() {
  const { isConnected, account, connect } = useWallet();

  if (!isConnected) {
    return <button onClick={connect}>Connect Wallet</button>;
  }

  return <div>Connected: {account.shortAddress}</div>;
}
```

### Transaction Signing

```typescript
import { useWallet } from '../hooks/useWallet';
import type { TransactionRequest } from '../types/wallet';

function CreateBattle() {
  const { signTransaction } = useWallet();

  const handleCreate = async () => {
    const request: TransactionRequest = {
      chainId: CONFIG.BATTLE_CHAIN_ID,
      applicationId: CONFIG.BATTLE_APP_ID,
      operation: {
        CreateBattle: {
          opponent: CONFIG.BOT_CHAIN_ID,
          market: 'BTC_USD',
          stake: { inner: '100' },
          prediction: 'UP',
          duration_seconds: 60,
        },
      },
      metadata: {
        description: 'Create UP battle with 100 tokens',
      },
    };

    try {
      const signed = await signTransaction(request);
      console.log('Signed:', signed);
      // Submit signed transaction...
    } catch (error) {
      // Handle error (user rejection, etc.)
    }
  };

  return <button onClick={handleCreate}>Create Battle</button>;
}
```

### Custom Transaction Modal

```typescript
const [showModal, setShowModal] = useState(false);
const [txRequest, setTxRequest] = useState<TransactionRequest | null>(null);

const handlePrepareTransaction = () => {
  setTxRequest({
    chainId: '...',
    applicationId: '...',
    operation: { /* ... */ },
  });
  setShowModal(true);
};

const handleConfirm = async () => {
  if (!txRequest) return;
  await signTransaction(txRequest);
  setShowModal(false);
};

<TransactionModal
  isOpen={showModal}
  onClose={() => setShowModal(false)}
  onConfirm={handleConfirm}
  request={txRequest}
/>
```

## Integration in FlashDuel

### App.tsx Provider Hierarchy

```tsx
<WalletErrorBoundary>
  <LineraContextProvider>
    <WalletProvider config={{ autoConnect: true, debug: false }}>
      <TxLogProvider>
        <PriceProvider>
          <AppContent />
        </PriceProvider>
      </TxLogProvider>
    </WalletProvider>
  </LineraContextProvider>
</WalletErrorBoundary>
```

### Header Integration

The Header component includes the WalletButton:

```tsx
<Header title="FlashDuel" subtitle="60-Second Prediction Battles">
  <WalletButton />
  <StatusBadge ... />
</Header>
```

### BattleView Integration

Battle creation requires wallet connection:

```typescript
const handleChallenge = async () => {
  // Check wallet connection
  if (!isConnected) {
    toast.error('Please connect your wallet first');
    connect();
    return;
  }

  // Prepare transaction
  const txRequest = { /* ... */ };
  setPendingTxRequest(txRequest);
  setShowTxModal(true);
};

const handleConfirmTransaction = async () => {
  await signTransaction(pendingTxRequest);
  // Create battle...
};
```

## Security Features

### 1. Input Validation

All wallet responses are validated using Zod schemas:

```typescript
import { ChainIdSchema, SignedTransactionSchema } from '../types/wallet';

const validated = SignedTransactionSchema.parse(response);
```

### 2. Error Handling

Comprehensive error types with user-friendly messages:

```typescript
type WalletErrorType =
  | 'NOT_INSTALLED'        // CheCko not installed
  | 'USER_REJECTED'        // User rejected connection/signature
  | 'ALREADY_CONNECTING'   // Connection in progress
  | 'NETWORK_MISMATCH'     // Wrong chain/network
  | 'ACCOUNT_UNAVAILABLE'  // No accounts available
  | 'SIGNATURE_FAILED'     // Signature failed
  | 'UNKNOWN';             // Unknown error
```

### 3. Connection State Guards

Prevents race conditions and duplicate connections:

```typescript
const isConnectingRef = useRef(false);

const connect = async () => {
  if (isConnectingRef.current) return;
  isConnectingRef.current = true;
  try {
    // Connect...
  } finally {
    isConnectingRef.current = false;
  }
};
```

### 4. Transaction Timeouts

All wallet operations have timeouts to prevent hanging:

```typescript
const WALLET_DETECTION_TIMEOUT = 3000;    // 3 seconds
const CONNECTION_TIMEOUT = 60000;         // 60 seconds
const SIGNATURE_TIMEOUT = 120000;         // 2 minutes
```

### 5. LocalStorage Validation

Stored connection data is validated on load:

```typescript
const loadConnection = (): PersistedWalletData | null => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    const parsed = JSON.parse(stored);
    return PersistedWalletDataSchema.parse(parsed);
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
};
```

## Testing Scenarios

### Manual Testing Checklist

- [ ] **Wallet Not Installed**
  - Button shows "Install CheCko"
  - Clicking opens CheCko website

- [ ] **Connection Flow**
  - Button shows "Connect Wallet"
  - Clicking opens CheCko extension
  - Approving connection shows wallet address
  - Address persists after page reload

- [ ] **Connection Rejection**
  - User rejects connection in CheCko
  - No error toast shown (graceful handling)
  - Button returns to "Connect Wallet"

- [ ] **Disconnection**
  - Clicking wallet address opens dropdown
  - "Disconnect" button works
  - Connection cleared from localStorage

- [ ] **Account Switching**
  - Switching account in CheCko triggers update
  - New address shown in UI
  - Toast notification shown

- [ ] **Transaction Signing**
  - Creating battle opens TransactionModal
  - Operation details displayed correctly
  - "Sign Transaction" button opens CheCko
  - Approving signature creates battle
  - Rejecting signature closes modal

- [ ] **Error Handling**
  - Network errors show toast
  - Error boundary catches React errors
  - Recovery button works

## Performance Considerations

### 1. Connection Persistence

Wallet connection is persisted to localStorage to avoid re-connecting on every page load:

```typescript
// Save on connect
localStorage.setItem('flashduel_wallet_connection', JSON.stringify({
  address: account.address,
  connectedAt: Date.now(),
}));

// Auto-reconnect on mount
useEffect(() => {
  const persisted = loadConnection();
  if (persisted) {
    reconnect(persisted.address);
  }
}, []);
```

### 2. Event Listener Cleanup

All event listeners are properly cleaned up:

```typescript
useEffect(() => {
  const cleanup = onAccountsChanged(handleAccountChange);
  return cleanup; // Removes listener on unmount
}, []);
```

### 3. Pending Transaction Tracking

Pending transactions are tracked and automatically cleared:

```typescript
// Add pending transaction
setPendingTransactions([...prev, { id, status: 'signing', ... }]);

// Auto-remove after completion
setTimeout(() => {
  setPendingTransactions(prev => prev.filter(tx => tx.id !== id));
}, 3000);
```

## Styling & Theme

All wallet components use FlashDuel's combat theme:

### Colors

- **Fire**: `#ff6f00`, `#ff3d00` (red/orange gradients)
- **Ice**: `#00e5ff`, `#00b8d4` (cyan/blue gradients)
- **Combat Amber**: `#ffab00` (victory gold)
- **Combat Steel**: `#37474f` (metallic gray)
- **Combat Charcoal**: `#0a0e12` (dark background)

### Typography

- **Headings**: Bebas Neue (bold, condensed, uppercase)
- **Display**: Teko (numbers, counters)
- **Body**: Barlow Condensed (600-900 weight)

### Animations

- `animate-slash-in`: Diagonal slide-in
- `animate-strike`: Scale-up entrance
- `animate-impact`: Shake effect
- `animate-pulse-glow`: Pulsing glow effect
- `glow-fire`: Fire shadow glow
- `glow-ice`: Ice shadow glow
- `glow-victory`: Gold victory glow

## Troubleshooting

### CheCko Not Detected

**Problem**: `window.linera` is undefined

**Solutions**:
1. Ensure CheCko extension is installed
2. Reload page after installing extension
3. Check browser console for extension errors
4. Try `detectWallet()` with longer timeout

### Connection Fails

**Problem**: `connectWallet()` throws error

**Solutions**:
1. Check if user has accounts in CheCko
2. Verify CheCko is unlocked
3. Try disconnecting and reconnecting
4. Check browser console for details

### Signature Timeout

**Problem**: Signature request times out

**Solutions**:
1. User has 2 minutes to approve (increase if needed)
2. Check if CheCko UI is hidden behind other windows
3. Refresh page and try again

### Wrong Network

**Problem**: Chain ID mismatch

**Solutions**:
1. Verify `BATTLE_CHAIN_ID` in .env matches network
2. Check CheCko is connected to correct network
3. Add network validation in `walletClient.ts`

## Future Enhancements

### Potential Improvements

1. **Multi-Account Support**: Allow user to select from multiple accounts
2. **Transaction History**: Show all signed transactions in UI
3. **Network Switching**: Prompt user to switch networks if mismatch
4. **Wallet Provider Abstraction**: Support multiple wallet types
5. **Hardware Wallet Support**: Integration with Ledger, Trezor
6. **ENS/Linera Name Service**: Resolve addresses to human-readable names
7. **Gas Estimation**: Show estimated transaction costs
8. **Batch Signing**: Sign multiple transactions at once

## API Reference

See type definitions in `src/types/wallet.ts` for complete API documentation.

## Contributing

When modifying wallet integration:

1. Update TypeScript types in `wallet.ts`
2. Add Zod schemas for runtime validation
3. Update error handling in `walletClient.ts`
4. Add UI feedback in components
5. Test all error paths
6. Update this documentation

## License

Part of FlashDuel - Linera Wave 6 Buildathon submission.
