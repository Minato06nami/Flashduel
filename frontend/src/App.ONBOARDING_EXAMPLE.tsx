/**
 * App.tsx - EXAMPLE INTEGRATION
 * This file shows how to integrate all onboarding components into FlashDuel
 *
 * Copy the relevant sections into your actual App.tsx
 */

import { useState } from 'react';
import { Header } from './components/Header';
import DarkVeil from './components/DarkVeil';
import { BattleView } from './components/BattleView';
import { StatsPanel } from './components/StatsPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { ChainStatus } from './components/ChainStatus';
import { TxFeed } from './components/TxFeed';
import { PriceTicker } from './components/PriceTicker';
import { TxLogProvider } from './contexts/TxLogContext';
import { PriceProvider } from './contexts/PriceContext';
import { LineraContextProvider } from './contexts/LineraContext';
import { WalletProvider } from './contexts/WalletContext';
import { WalletErrorBoundary } from './components/WalletErrorBoundary';
import { SubscriptionProvider } from './contexts/SubscriptionContext';
import { Swords, TrendingUp, History, HelpCircle } from 'lucide-react';
import { validateConfig, isMultiChainMode } from './config';
import { Toaster } from 'react-hot-toast';

// ===== ONBOARDING IMPORTS =====
import { useOnboarding } from './hooks/useOnboarding';
import { useAutoDemo } from './hooks/useAutoDemo';
import { SplashScreen } from './components/onboarding/SplashScreen';
import { TutorialOverlay, useTutorialKeyboard } from './components/onboarding/TutorialOverlay';
import { AutoDemoMode } from './components/onboarding/AutoDemoMode';
import { BattleHistory } from './components/battle/BattleHistory';
import { HowItWorksModal } from './components/modals/HowItWorksModal';
// ==============================

import './App.css';

type Tab = 'battle' | 'stats' | 'history';

function AppContent() {
  const [activeTab, setActiveTab] = useState<Tab>('battle');

  // ===== ONBOARDING STATE =====
  const {
    showSplash,
    showTutorial,
    tutorialStep,
    completeSplash,
    nextTutorialStep,
    skipTutorial,
  } = useOnboarding();

  // Auto-demo mode (only if tutorial is not showing)
  const autoDemo = useAutoDemo(
    false, // Replace with: isWalletConnected from useWallet()
    {
      timeoutMs: 10000,
      enabled: !showTutorial,
    }
  );

  // Tutorial keyboard shortcuts
  useTutorialKeyboard(skipTutorial, nextTutorialStep);

  // How It Works modal
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  // ============================

  // Config Guard - validate all required chain/app IDs
  const configValidation = validateConfig();

  if (!configValidation.valid) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <div className="max-w-2xl p-8 border border-red-500/30 rounded-lg bg-red-950/20">
          <h1 className="text-2xl font-bold text-red-500 mb-4">Configuration Error</h1>
          <p className="text-gray-300 mb-4">
            FlashDuel requires proper Conway Testnet deployment configuration.
          </p>
          <div className="bg-black/50 p-4 rounded mb-4 font-mono text-sm">
            {configValidation.errors.map((error, idx) => (
              <div key={idx} className="text-red-400">- {error}</div>
            ))}
          </div>
          <p className="text-sm text-gray-400 mb-2">
            <strong>To fix:</strong> Run the multi-chain deployment script
          </p>
          <pre className="bg-black/70 p-3 rounded text-cyan-400 text-xs">
            cd your_project_directory{'\n'}
            ./run_multichain.bash
          </pre>
          <p className="text-xs text-gray-500 mt-4">
            This deploys to 3 separate chains and auto-generates frontend/.env
          </p>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: 'battle' as Tab, label: 'Battle', icon: Swords },
    { id: 'stats' as Tab, label: 'Stats', icon: TrendingUp },
    { id: 'history' as Tab, label: 'History', icon: History },
  ];

  return (
    <div className="relative min-h-screen text-white overflow-hidden">
      {/* ===== ONBOARDING OVERLAYS ===== */}
      {/* Splash Screen - Shows first */}
      {showSplash && (
        <SplashScreen
          onComplete={completeSplash}
          duration={3000}
        />
      )}

      {/* Tutorial Overlay - Shows after splash if first-time user */}
      {showTutorial && (
        <TutorialOverlay
          step={tutorialStep}
          isWalletConnected={false} // Replace with actual wallet state
          onNext={nextTutorialStep}
          onSkip={skipTutorial}
        />
      )}

      {/* Auto-Demo Mode - Shows if no wallet after timeout */}
      {autoDemo.isActive && !showTutorial && (
        <AutoDemoMode
          timeRemaining={autoDemo.timeRemaining}
          onExit={autoDemo.exitDemo}
          onConnect={() => {
            // Trigger wallet connection
            console.log('Connect wallet clicked from auto-demo');
            autoDemo.exitDemo();
          }}
        />
      )}

      {/* How It Works Modal */}
      <HowItWorksModal
        isOpen={showHowItWorks}
        onClose={() => setShowHowItWorks(false)}
      />
      {/* =============================== */}

      {/* Background Effects */}
      <DarkVeil resolutionScale={typeof window !== 'undefined' && window.innerWidth < 768 ? 0.5 : 1} />

      {/* Animated scanline overlay */}
      <div className="scanline"></div>

      {/* Content */}
      <div className="relative z-10">
        <Header title="FlashDuel" subtitle="60-Second Prediction Battles" />

        {/* Price Ticker */}
        <PriceTicker />

        {/* Multi-Chain Status Bar */}
        <ChainStatus />

        {/* Tab Navigation - COMBAT STYLE */}
        <div className="max-w-6xl mx-auto px-4 mt-8">
          <div className="flex gap-3 border-b-2 border-ice-700/20">
            {tabs.map((tab, idx) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`
                    relative flex items-center gap-3 px-8 py-4 rounded-t-sm transition-all
                    font-black uppercase text-sm tracking-wider border-2 border-b-0
                    transform hover:translate-y-[-2px]
                    ${isActive
                      ? 'bg-gradient-to-br from-ice-600/20 to-ice-800/10 text-ice-600 border-ice-600 shadow-lg'
                      : 'bg-gradient-to-br from-combat-charcoal/80 to-combat-steel/40 text-ice-900 border-ice-900/20 hover:text-ice-700 hover:border-ice-800/40'
                    }
                  `}
                  style={{ animationDelay: `${idx * 0.05}s` }}
                >
                  {isActive && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-ice-600 to-transparent"></div>
                  )}
                  <Icon size={20} strokeWidth={2.5} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Content Area - COMBAT ARENA */}
        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Tab Content - Takes 2 columns on large screens */}
            <div className="lg:col-span-2 arena-glass rounded-lg p-6 shadow-2xl border-2 border-ice-700/10 animate-fade-in">
              {activeTab === 'battle' && <BattleView />}
              {activeTab === 'stats' && <StatsPanel />}
              {activeTab === 'history' && <HistoryPanel />}
            </div>

            {/* Sidebar - Takes 1 column on large screens */}
            <div className="lg:col-span-1 space-y-6 animate-fade-in" style={{ animationDelay: '0.1s' }}>
              {/* Transaction Feed */}
              <TxFeed maxItems={10} collapsible={false} title="Cross-Chain Activity" />

              {/* ===== BATTLE HISTORY (NEW) ===== */}
              <BattleHistory maxItems={10} />
              {/* ================================= */}
            </div>
          </div>
        </div>

        {/* Footer - COMBAT BRANDING */}
        <div className="max-w-6xl mx-auto px-4 py-8 text-center border-t-2 border-ice-700/20 mt-12">
          <div className="space-y-3">
            <p className="font-black text-ice-700 text-sm uppercase tracking-[0.2em] heading-combat">
              FlashDuel: 60-Second Battles Today / Cross-Chain Tournaments Tomorrow
            </p>
            <div className="flex items-center justify-center gap-4 text-xs">
              <span className="text-ice-900 font-bold uppercase tracking-wider">
                Built for Linera Wave 6 Buildathon
              </span>
              {isMultiChainMode() && (
                <span className="px-3 py-1.5 bg-gradient-to-r from-fire-700 to-ice-700 text-white rounded-sm font-black uppercase text-[10px] tracking-wider shadow-lg">
                  ⛓ 3-Chain Architecture
                </span>
              )}
            </div>

            {/* Decorative bottom slash */}
            <div className="flex justify-center mt-4">
              <div className="w-32 h-1 bg-gradient-to-r from-transparent via-ice-600 to-transparent transform skew-x-[-20deg]"></div>
            </div>
          </div>
        </div>
      </div>

      {/* ===== "HOW IT WORKS" BUTTON ===== */}
      <button
        onClick={() => setShowHowItWorks(true)}
        className="fixed bottom-6 left-6 z-50 flex items-center gap-2 px-4 py-3 bg-ice-900/80 hover:bg-ice-900/90 backdrop-blur-sm border-2 border-ice-700 rounded-sm text-ice-600 hover:text-ice-500 font-black text-sm uppercase tracking-wider transition-all transform hover:scale-105 shadow-lg"
        data-tutorial="how-it-works-button"
      >
        <HelpCircle size={18} strokeWidth={2.5} />
        <span>How It Works</span>
      </button>
      {/* ================================== */}
    </div>
  );
}

function App() {
  return (
    <WalletErrorBoundary>
      <LineraContextProvider autoConnect={false}>
        <WalletProvider config={{ autoConnect: true, debug: false }}>
          <SubscriptionProvider autoConnect={true}>
            <TxLogProvider>
              <PriceProvider>
                <AppContent />
                <Toaster
                  position="bottom-right"
                  toastOptions={{
                    duration: 4000,
                    style: {
                      background: '#1a1a1a',
                      color: '#fff',
                      border: '1px solid rgba(6, 182, 212, 0.3)',
                    },
                    success: {
                      iconTheme: {
                        primary: '#22c55e',
                        secondary: '#fff',
                      },
                    },
                    error: {
                      iconTheme: {
                        primary: '#ef4444',
                        secondary: '#fff',
                      },
                    },
                  }}
                />
              </PriceProvider>
            </TxLogProvider>
          </SubscriptionProvider>
        </WalletProvider>
      </LineraContextProvider>
    </WalletErrorBoundary>
  );
}

export default App;
