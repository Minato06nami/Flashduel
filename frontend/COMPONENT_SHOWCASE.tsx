/**
 * Component Showcase - Visual Demo of All New Components
 *
 * This file demonstrates all implemented components in action.
 * Use this to test individual components or as a visual reference.
 *
 * To use: Import this component into App.tsx temporarily for testing.
 */

import { useState } from 'react';
import { Button } from './src/components/ui/Button';
import { Modal } from './src/components/ui/Modal';
import { StatusBadge } from './src/components/ui/StatusBadge';
import { LoadingOverlay } from './src/components/ui/LoadingOverlay';
import { CreateBattleModal } from './src/components/modals/CreateBattleModal';
import { BattleResultModal } from './src/components/modals/BattleResultModal';
import { ConfirmationModal } from './src/components/modals/ConfirmationModal';
import { PriceTicker } from './src/components/PriceTicker';
import { PriceComparison } from './src/components/PriceComparison';
import { PriceProvider } from './src/contexts/PriceContext';
import { Play, Zap, Trophy } from 'lucide-react';

export function ComponentShowcase() {
  // Modal states
  const [showBasicModal, setShowBasicModal] = useState(false);
  const [showCreateBattle, setShowCreateBattle] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showLoading, setShowLoading] = useState(false);

  return (
    <PriceProvider>
      <div className="min-h-screen bg-black text-white p-8">
        <div className="max-w-6xl mx-auto space-y-12">
          {/* Header */}
          <div className="text-center space-y-2">
            <h1 className="text-4xl font-bold text-cyan-400">
              FlashDuel Component Showcase
            </h1>
            <p className="text-gray-400">
              Production-ready components for next-gen blockchain UX
            </p>
          </div>

          {/* Price Ticker */}
          <section>
            <h2 className="text-2xl font-bold mb-4 text-white flex items-center gap-2">
              <Zap className="text-cyan-400" />
              Live Price Ticker
            </h2>
            <div className="glass-dark rounded-lg border border-cyan-500/20 overflow-hidden">
              <PriceTicker />
            </div>
            <p className="text-sm text-gray-400 mt-2">
              Updates every 5 seconds from Binance/CoinGecko
            </p>
          </section>

          {/* Status Badges */}
          <section>
            <h2 className="text-2xl font-bold mb-4 text-white">Status Badges</h2>
            <div className="flex flex-wrap gap-3">
              <StatusBadge status="live" label="System Online" />
              <StatusBadge status="pending" label="Connecting..." />
              <StatusBadge status="error" label="Connection Failed" />
              <StatusBadge status="idle" label="Idle" />
              <StatusBadge status="success" label="Transaction Complete" />
              <StatusBadge status="warning" label="Low Balance" />
            </div>
          </section>

          {/* Buttons */}
          <section>
            <h2 className="text-2xl font-bold mb-4 text-white">Interactive Buttons</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Button
                variant="primary"
                onClick={() => setShowBasicModal(true)}
              >
                Open Basic Modal
              </Button>
              <Button
                variant="secondary"
                onClick={() => setShowCreateBattle(true)}
                leftIcon={<Play size={18} />}
              >
                Create Battle
              </Button>
              <Button
                variant="danger"
                onClick={() => setShowConfirm(true)}
              >
                Show Confirmation
              </Button>
              <Button
                variant="ghost"
                onClick={() => setShowResult(true)}
                leftIcon={<Trophy size={18} />}
              >
                Battle Result
              </Button>
            </div>
          </section>

          {/* Loading States */}
          <section>
            <h2 className="text-2xl font-bold mb-4 text-white">Loading States</h2>
            <div className="flex gap-4">
              <Button
                variant="primary"
                onClick={() => {
                  setShowLoading(true);
                  setTimeout(() => setShowLoading(false), 3000);
                }}
              >
                Show Loading (3s)
              </Button>
              <Button variant="primary" loading>
                Button Loading
              </Button>
            </div>
          </section>

          {/* Price Comparison */}
          <section>
            <h2 className="text-2xl font-bold mb-4 text-white">
              Market vs Oracle Price
            </h2>
            <PriceComparison
              symbol="BTC"
              oraclePrice={50000}
              showDifference
            />
          </section>

          {/* Modals Demo Section */}
          <section>
            <h2 className="text-2xl font-bold mb-4 text-white">Modal System</h2>
            <div className="glass-dark rounded-lg p-6 border border-cyan-500/20">
              <p className="text-gray-400 mb-4">
                Click the buttons above to see different modal types in action:
              </p>
              <ul className="space-y-2 text-sm text-gray-300">
                <li>• Basic Modal - Simple content container</li>
                <li>• Create Battle Modal - Complex form with validation</li>
                <li>• Battle Result Modal - Win/loss with confetti animation</li>
                <li>• Confirmation Modal - Dangerous action confirmation</li>
                <li>• Loading Overlay - Full-screen loading state</li>
              </ul>
            </div>
          </section>

          {/* Features List */}
          <section>
            <h2 className="text-2xl font-bold mb-4 text-white">
              Production Features
            </h2>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="glass rounded-lg p-4 border border-green-500/20">
                <h3 className="font-bold text-green-400 mb-2">✅ Security</h3>
                <ul className="text-sm text-gray-300 space-y-1">
                  <li>• Input validation with Zod</li>
                  <li>• XSS prevention</li>
                  <li>• No API keys in frontend</li>
                  <li>• Error boundaries</li>
                </ul>
              </div>

              <div className="glass rounded-lg p-4 border border-cyan-500/20">
                <h3 className="font-bold text-cyan-400 mb-2">✅ Accessibility</h3>
                <ul className="text-sm text-gray-300 space-y-1">
                  <li>• WCAG 2.1 AA compliant</li>
                  <li>• Keyboard navigation</li>
                  <li>• Screen reader support</li>
                  <li>• Focus management</li>
                </ul>
              </div>

              <div className="glass rounded-lg p-4 border border-purple-500/20">
                <h3 className="font-bold text-purple-400 mb-2">✅ Performance</h3>
                <ul className="text-sm text-gray-300 space-y-1">
                  <li>• React Portal rendering</li>
                  <li>• GPU-accelerated animations</li>
                  <li>• Optimized re-renders</li>
                  <li>• Lazy modal loading</li>
                </ul>
              </div>

              <div className="glass rounded-lg p-4 border border-yellow-500/20">
                <h3 className="font-bold text-yellow-400 mb-2">✅ UX Polish</h3>
                <ul className="text-sm text-gray-300 space-y-1">
                  <li>• Smooth animations</li>
                  <li>• Loading states</li>
                  <li>• Toast notifications</li>
                  <li>• Confetti celebrations</li>
                </ul>
              </div>
            </div>
          </section>

          {/* Footer */}
          <div className="text-center text-gray-500 text-sm py-8 border-t border-gray-800">
            <p>FlashDuel Wave 6 - Production-Grade Frontend Implementation</p>
            <p className="mt-1">Built with React 19 + TypeScript + Tailwind CSS</p>
          </div>
        </div>

        {/* All Modals */}
        <Modal
          isOpen={showBasicModal}
          onClose={() => setShowBasicModal(false)}
          title="Basic Modal Example"
          size="md"
        >
          <div className="space-y-4">
            <p className="text-gray-300">
              This is a basic modal with glassmorphism backdrop, smooth animations,
              and full accessibility support.
            </p>
            <ul className="text-sm text-gray-400 space-y-1">
              <li>• Press ESC to close</li>
              <li>• Click backdrop to close</li>
              <li>• Body scroll locked</li>
              <li>• ARIA attributes included</li>
            </ul>
            <Button
              variant="primary"
              fullWidth
              onClick={() => setShowBasicModal(false)}
            >
              Close
            </Button>
          </div>
        </Modal>

        <CreateBattleModal
          isOpen={showCreateBattle}
          onClose={() => setShowCreateBattle(false)}
          onSuccess={() => {
            setShowCreateBattle(false);
            console.log('Battle created!');
          }}
          defaultMarket="BtcUsd"
        />

        <BattleResultModal
          isOpen={showResult}
          onClose={() => setShowResult(false)}
          result="win"
          userPrediction="Up"
          actualMovement="Up"
          startPrice={50000}
          endPrice={50500}
          stake={100}
          profitLoss={180}
          market="BTC/USD"
          onPlayAgain={() => {
            setShowResult(false);
            setShowCreateBattle(true);
          }}
        />

        <ConfirmationModal
          isOpen={showConfirm}
          onClose={() => setShowConfirm(false)}
          onConfirm={() => {
            console.log('Confirmed!');
            setShowConfirm(false);
          }}
          type="danger"
          title="Cancel Battle?"
          message="This action cannot be undone. Your stake will be returned."
          confirmText="Yes, Cancel Battle"
          cancelText="Keep Battle"
        />

        <LoadingOverlay
          isVisible={showLoading}
          message="Creating Battle..."
          subMessage="Sending transaction to Linera blockchain"
          showDots
        />
      </div>
    </PriceProvider>
  );
}

/**
 * USAGE:
 *
 * 1. Temporarily replace App.tsx content with:
 *    ```tsx
 *    import { ComponentShowcase } from './COMPONENT_SHOWCASE';
 *    export default ComponentShowcase;
 *    ```
 *
 * 2. Run dev server:
 *    ```bash
 *    npm run dev
 *    ```
 *
 * 3. Open browser and test all components
 *
 * 4. Restore original App.tsx when done
 */
