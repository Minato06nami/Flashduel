# FlashDuel Frontend - Quick Reference Card

## 📦 Installation

```bash
cd frontend
npm install
npm run dev  # Development server
npm run build  # Production build
```

---

## 🎨 Component Usage

### Modal System

```tsx
import { Modal } from './components/ui/Modal';

<Modal isOpen={open} onClose={() => setOpen(false)} title="Title">
  <p>Content here</p>
</Modal>
```

### Status Badge

```tsx
import { StatusBadge } from './components/ui/StatusBadge';

<StatusBadge status="live" label="Online" />
// status: 'live' | 'pending' | 'error' | 'idle' | 'success' | 'warning'
```

### Loading Overlay

```tsx
import { LoadingOverlay } from './components/ui/LoadingOverlay';

<LoadingOverlay
  isVisible={loading}
  message="Creating Battle..."
  subMessage="Please wait"
  showDots
/>
```

### Create Battle Modal

```tsx
import { CreateBattleModal } from './components/modals/CreateBattleModal';

<CreateBattleModal
  isOpen={show}
  onClose={() => setShow(false)}
  onSuccess={() => refetch()}
  defaultMarket="BtcUsd"
  botAddress={CONFIG.BOT_CHAIN_ID}
/>
```

### Battle Result Modal

```tsx
import { BattleResultModal } from './components/modals/BattleResultModal';

<BattleResultModal
  isOpen={show}
  onClose={() => setShow(false)}
  result="win"  // 'win' | 'loss' | 'draw'
  userPrediction="Up"
  actualMovement="Up"
  startPrice={50000}
  endPrice={50500}
  stake={100}
  profitLoss={180}
  market="BTC/USD"
  onPlayAgain={() => setShowCreate(true)}
/>
```

### Confirmation Modal

```tsx
import { ConfirmationModal } from './components/modals/ConfirmationModal';

<ConfirmationModal
  isOpen={show}
  onClose={() => setShow(false)}
  onConfirm={handleConfirm}
  type="danger"  // 'warning' | 'danger' | 'success' | 'info'
  title="Confirm Action"
  message="Are you sure?"
  confirmText="Yes"
  cancelText="No"
/>
```

### Price Ticker

```tsx
import { PriceTicker } from './components/PriceTicker';

<PriceTicker />
// Automatically fetches and displays BTC, ETH, SOL prices
```

### Price Comparison

```tsx
import { PriceComparison } from './components/PriceComparison';

<PriceComparison
  symbol="BTC"
  oraclePrice={50000}
  showDifference
/>
```

---

## 🔌 Context Providers

### Price Context

```tsx
import { PriceProvider, usePrices } from './contexts/PriceContext';

// Wrap app
<PriceProvider>
  <App />
</PriceProvider>

// Use in components
const { prices, isLoading, lastUpdate, refetch } = usePrices();
const btcPrice = prices.BTC?.price;
```

---

## 🎨 Tailwind Utilities

### Glassmorphism

```tsx
<div className="glass">...</div>
<div className="glass-dark">...</div>
```

### Glow Effects

```tsx
<div className="glow-cyan">...</div>
<div className="glow-green">...</div>
<div className="glow-red">...</div>
<div className="glow-purple">...</div>
<div className="glow-blue">...</div>
```

### Animations

```tsx
<div className="animate-fade-in">...</div>
<div className="animate-slide-up">...</div>
<div className="animate-zoom-in">...</div>
<div className="animate-bounce-subtle">...</div>
```

---

## 🌐 Real Market Prices

### Fetch Single Price

```tsx
import { fetchMarketPrice } from './lib/priceService';

const price = await fetchMarketPrice('BTC');
// Returns: { symbol, price, change24h, source, timestamp }
```

### Fetch All Prices

```tsx
import { fetchAllPrices } from './lib/priceService';

const prices = await fetchAllPrices();
// Returns: { BTC: {...}, ETH: {...}, SOL: {...} }
```

---

## 🎯 Common Patterns

### Modal with Button

```tsx
const [show, setShow] = useState(false);

<Button onClick={() => setShow(true)}>Open</Button>
<Modal isOpen={show} onClose={() => setShow(false)}>
  Content
</Modal>
```

### Toast Notification

```tsx
import toast from 'react-hot-toast';

toast.success('Battle created!');
toast.error('Failed to create battle');
toast('Custom message');
```

### Conditional Rendering

```tsx
{activeBattle && (
  <PriceComparison
    symbol={getSymbol(activeBattle.market)}
    oraclePrice={activeBattle.startPrice}
  />
)}
```

---

## 🐛 Troubleshooting

### Build Errors

```bash
rm -rf node_modules
npm install
npm run build
```

### Prices Not Loading

```tsx
// Check browser console
// Verify network tab for API calls
// Try manual refetch
const { refetch } = usePrices();
refetch();
```

### Modal Not Closing

```tsx
// Ensure onClose is provided
// Check closeOnEscape={true}
// Check closeOnBackdropClick={true}
```

---

## 📁 File Locations

```
src/
├── components/
│   ├── ui/           # Reusable UI components
│   ├── modals/       # Modal dialogs
│   └── *.tsx         # Feature components
├── contexts/         # React contexts
├── lib/              # Utilities and services
└── App.tsx           # Main app
```

---

## 🔗 Important Links

- Full Docs: `/FRONTEND_IMPROVEMENTS.md`
- Integration Guide: `/BattleView_INTEGRATION_EXAMPLE.tsx`
- Component Showcase: `/COMPONENT_SHOWCASE.tsx`
- Implementation Summary: `/IMPLEMENTATION_SUMMARY.md`

---

## ⌨️ Keyboard Shortcuts

- `ESC` - Close modal
- `Tab` - Navigate focus
- `Enter` - Activate button/link
- `Space` - Toggle checkbox/button

---

## 📊 API Endpoints

### Binance (Primary)
```
GET https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT
```

### CoinGecko (Fallback)
```
GET https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true
```

---

## 🎨 Color Palette

```css
--cyan-400: #22d3ee    /* Primary actions */
--green-400: #4ade80   /* Success/Up */
--red-400: #f87171     /* Error/Down */
--purple-400: #c084fc  /* Oracle */
--blue-400: #60a5fa    /* Market */
--yellow-400: #facc15  /* Warning */
```

---

## ✅ Production Checklist

- [ ] All TypeScript errors resolved
- [ ] Production build successful (`npm run build`)
- [ ] Test all modals
- [ ] Test price ticker
- [ ] Test on mobile
- [ ] Check accessibility
- [ ] Verify API calls work
- [ ] Test error states

---

**Quick Start: Copy-paste the component examples above and customize!**
