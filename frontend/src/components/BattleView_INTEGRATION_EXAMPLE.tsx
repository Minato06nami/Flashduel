/**
 * INTEGRATION EXAMPLE: How to integrate new modal system into BattleView.tsx
 *
 * This file shows the key integration points. Copy these patterns into your existing BattleView.tsx:
 *
 * 1. Import the modals
 * 2. Add state for modal visibility
 * 3. Replace inline battle creation with CreateBattleModal
 * 4. Add BattleResultModal for completed battles
 * 5. Add PriceComparison during active battles
 */

import { useState } from 'react';
import { Button } from './ui/Button';
import { CreateBattleModal } from './modals/CreateBattleModal';
import { BattleResultModal, type BattleResult } from './modals/BattleResultModal';
import { PriceComparison } from './PriceComparison';
import { LoadingOverlay } from './ui/LoadingOverlay';
import { Plus } from 'lucide-react';
import { CONFIG } from '../config';

/**
 * STEP 1: Add modal state variables to your existing BattleView component
 */
export function BattleViewExample() {
  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [isCreatingBattle] = useState(false); // Remove setIsCreatingBattle if not used

  // Mock battle result data (replace with your actual battle data)
  const mockBattleResult: {
    result: BattleResult;
    userPrediction: 'Up' | 'Down';
    actualMovement: 'Up' | 'Down' | 'Flat';
    startPrice: number;
    endPrice: number;
    stake: number;
    profitLoss: number;
    market: string;
  } = {
    result: 'win',
    userPrediction: 'Up',
    actualMovement: 'Up',
    startPrice: 50000,
    endPrice: 50500,
    stake: 100,
    profitLoss: 180,
    market: 'BTC/USD',
  };

  /**
   * STEP 2: Handle battle creation success
   */
  const handleBattleCreated = () => {
    // Refresh your battles list here
    console.log('Battle created successfully');
    // Example: refetchBattles();
  };

  /**
   * STEP 3: Handle battle completion (when a battle finishes)
   * Uncomment and use this when integrating with real battle data
   */
  // const handleBattleCompleted = () => {
  //   // When a battle finishes, show the result modal
  //   setShowResultModal(true);
  // };

  return (
    <div className="space-y-6">
      {/* STEP 4: Replace your old "Create Battle" button with this */}
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-white">Active Battles</h2>
        <Button
          variant="primary"
          onClick={() => setShowCreateModal(true)}
          leftIcon={<Plus size={20} />}
        >
          Create Battle
        </Button>
      </div>

      {/* STEP 5: During active battle, show PriceComparison */}
      {/* Replace this condition with your actual active battle check */}
      {true && (
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-cyan-400 mb-3">Live Price Data</h3>
          <PriceComparison
            symbol="BTC"
            oraclePrice={50000} // Replace with actual oracle price from your battle data
            showDifference
          />
        </div>
      )}

      {/* STEP 6: Add the CreateBattleModal */}
      <CreateBattleModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={handleBattleCreated}
        defaultMarket="BtcUsd"
        botAddress={CONFIG.BOT_CHAIN_ID}
      />

      {/* STEP 7: Add the BattleResultModal (show when battle completes) */}
      <BattleResultModal
        isOpen={showResultModal}
        onClose={() => setShowResultModal(false)}
        result={mockBattleResult.result}
        userPrediction={mockBattleResult.userPrediction}
        actualMovement={mockBattleResult.actualMovement}
        startPrice={mockBattleResult.startPrice}
        endPrice={mockBattleResult.endPrice}
        stake={mockBattleResult.stake}
        profitLoss={mockBattleResult.profitLoss}
        market={mockBattleResult.market}
        onPlayAgain={() => setShowCreateModal(true)}
      />

      {/* STEP 8: Add LoadingOverlay for creation state */}
      <LoadingOverlay
        isVisible={isCreatingBattle}
        message="Creating Battle..."
        subMessage="Sending transaction to blockchain"
        showDots
      />

      {/* Your existing battle display code goes here */}
      <div className="glass-dark rounded-lg p-6 border border-cyan-500/20">
        <p className="text-gray-400">
          Your existing battle list and display code goes here.
          Check the modals above for integration examples.
        </p>
      </div>
    </div>
  );
}

/**
 * INTEGRATION CHECKLIST:
 *
 * [ ] Import all modal components at the top of BattleView.tsx
 * [ ] Add state variables: showCreateModal, showResultModal
 * [ ] Replace inline battle creation form with CreateBattleModal
 * [ ] Add BattleResultModal that shows when battle.status === 'FullySettled'
 * [ ] Add PriceComparison component when there's an active battle
 * [ ] Add LoadingOverlay for loading states
 * [ ] Connect onSuccess callbacks to refresh battle data
 * [ ] Map your battle data to modal props (result, prediction, prices, etc.)
 */
