/**
 * TutorialOverlay - Interactive 3-step tutorial with visual highlights
 * Steps: 1) Connect Wallet, 2) Choose Prediction, 3) Watch Battle
 * Uses spotlight effect to highlight relevant UI elements
 */

import { useEffect, useState } from 'react';
import { Wallet, TrendingUp, TrendingDown, Clock, X, CheckCircle2, ChevronRight } from 'lucide-react';
import type { TutorialStep } from '../../hooks/useOnboarding';

interface TutorialOverlayProps {
  step: TutorialStep;
  isWalletConnected: boolean;
  onNext: () => void;
  onSkip: () => void;
}

interface StepConfig {
  title: string;
  description: string;
  icon: React.ReactNode;
  highlightSelector?: string; // CSS selector for element to highlight
  position: 'top' | 'center' | 'bottom';
  canAdvance: boolean;
}

export function TutorialOverlay({ step, isWalletConnected, onNext, onSkip }: TutorialOverlayProps) {
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null);

  const steps: Record<Exclude<TutorialStep, null>, StepConfig> = {
    wallet: {
      title: 'Connect Your Wallet',
      description: 'Link your CheCko wallet to enter the arena. All battle operations require wallet signatures to prove true decentralization.',
      icon: <Wallet size={40} strokeWidth={2.5} />,
      highlightSelector: '[data-tutorial="wallet-button"]',
      position: 'top',
      canAdvance: isWalletConnected,
    },
    prediction: {
      title: 'Choose Your Prediction',
      description: 'Select UP or DOWN to predict BTC price movement. You have 60 seconds to prove your instincts. Winner takes 95% of the pot!',
      icon: (
        <div className="flex gap-2">
          <TrendingUp size={32} strokeWidth={2.5} />
          <TrendingDown size={32} strokeWidth={2.5} />
        </div>
      ),
      highlightSelector: '[data-tutorial="prediction-buttons"]',
      position: 'center',
      canAdvance: true,
    },
    countdown: {
      title: 'Watch the Battle Unfold',
      description: '60 seconds of pure adrenaline! Watch the countdown timer and live price updates. Oracle fetches real BTC prices from the Price chain every 2 seconds.',
      icon: <Clock size={40} strokeWidth={2.5} />,
      position: 'center',
      canAdvance: true,
    },
  };

  const currentStep = step ? steps[step] : null;

  // Update highlight rect when step changes
  useEffect(() => {
    if (!currentStep?.highlightSelector) {
      setHighlightRect(null);
      return;
    }

    const updateHighlight = () => {
      const element = document.querySelector(currentStep.highlightSelector!);
      if (element) {
        const rect = element.getBoundingClientRect();
        setHighlightRect(rect);
      }
    };

    updateHighlight();

    // Update on resize
    window.addEventListener('resize', updateHighlight);
    return () => window.removeEventListener('resize', updateHighlight);
  }, [currentStep]);

  // Auto-advance when conditions are met
  useEffect(() => {
    if (currentStep && currentStep.canAdvance && step === 'wallet' && isWalletConnected) {
      // Small delay for smooth transition
      const timer = setTimeout(onNext, 1000);
      return () => clearTimeout(timer);
    }
  }, [currentStep, step, isWalletConnected, onNext]);

  if (!step || !currentStep) return null;

  const stepNumber = step === 'wallet' ? 1 : step === 'prediction' ? 2 : 3;
  const totalSteps = 3;

  return (
    <div className="fixed inset-0 z-[9998] pointer-events-none">
      {/* Dimmed overlay with cutout for highlighted element */}
      <div className="absolute inset-0 pointer-events-auto">
        <svg className="w-full h-full">
          <defs>
            <mask id="tutorial-mask">
              <rect width="100%" height="100%" fill="white" />
              {highlightRect && (
                <rect
                  x={highlightRect.x - 8}
                  y={highlightRect.y - 8}
                  width={highlightRect.width + 16}
                  height={highlightRect.height + 16}
                  rx="8"
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect
            width="100%"
            height="100%"
            fill="rgba(0, 0, 0, 0.85)"
            mask="url(#tutorial-mask)"
          />
        </svg>
      </div>

      {/* Highlight pulse animation */}
      {highlightRect && (
        <div
          className="absolute border-4 border-ice-600 rounded-lg pointer-events-none animate-pulse-glow"
          style={{
            left: highlightRect.x - 8,
            top: highlightRect.y - 8,
            width: highlightRect.width + 16,
            height: highlightRect.height + 16,
            boxShadow: '0 0 30px rgba(0, 229, 255, 0.6), 0 0 60px rgba(0, 229, 255, 0.3)',
          }}
        />
      )}

      {/* Tutorial card */}
      <div
        className={`absolute left-1/2 transform -translate-x-1/2 pointer-events-auto ${
          currentStep.position === 'top'
            ? 'top-24'
            : currentStep.position === 'bottom'
            ? 'bottom-24'
            : 'top-1/2 -translate-y-1/2'
        }`}
      >
        <div className="max-w-lg mx-auto animate-zoom-in">
          <div className="arena-glass-strong rounded-lg border-2 border-ice-600 shadow-2xl p-8 space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex-shrink-0 w-16 h-16 bg-gradient-to-br from-ice-600 to-ice-800 rounded-lg flex items-center justify-center text-black">
                  {currentStep.icon}
                </div>
                <div>
                  <div className="text-xs font-bold text-ice-700 uppercase tracking-wider mb-1">
                    Step {stepNumber} of {totalSteps}
                  </div>
                  <h3 className="text-2xl font-black heading-combat text-white">
                    {currentStep.title}
                  </h3>
                </div>
              </div>

              {/* Skip button */}
              <button
                onClick={onSkip}
                className="flex-shrink-0 text-ice-700 hover:text-ice-600 transition-colors p-2 rounded-sm hover:bg-ice-900/20"
                aria-label="Skip tutorial"
              >
                <X size={24} strokeWidth={2.5} />
              </button>
            </div>

            {/* Description */}
            <p className="text-ice-300 text-base leading-relaxed font-semibold">
              {currentStep.description}
            </p>

            {/* Progress bar */}
            <div className="space-y-2">
              <div className="flex gap-2">
                {Array.from({ length: totalSteps }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-2 flex-1 rounded-full transition-all ${
                      i < stepNumber
                        ? 'bg-gradient-to-r from-ice-600 to-ice-700'
                        : 'bg-combat-steel/30'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-ice-700/20">
              {/* Completion indicator */}
              {currentStep.canAdvance ? (
                <div className="flex items-center gap-2 text-green-500 text-sm font-bold">
                  <CheckCircle2 size={18} strokeWidth={2.5} />
                  <span>Ready!</span>
                </div>
              ) : (
                <div className="text-ice-700 text-sm font-bold">
                  Complete this step to continue
                </div>
              )}

              {/* Next button */}
              {currentStep.canAdvance && step !== 'wallet' && (
                <button
                  onClick={onNext}
                  className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-ice-600 to-ice-700 hover:from-ice-500 hover:to-ice-600 text-black font-black text-sm uppercase tracking-wider rounded-sm transition-all transform hover:scale-105 shadow-lg"
                >
                  <span>{stepNumber === totalSteps ? 'Start Battle!' : 'Next'}</span>
                  <ChevronRight size={18} strokeWidth={3} />
                </button>
              )}
            </div>

            {/* Tutorial tips */}
            <div className="pt-4 border-t border-ice-700/20">
              <div className="text-xs text-ice-800 font-bold uppercase tracking-wider mb-2">
                Pro Tips:
              </div>
              <ul className="text-xs text-ice-700 space-y-1 font-semibold">
                {step === 'wallet' && (
                  <>
                    <li>• All transactions require wallet signature for security</li>
                    <li>• Your wallet proves you control your battle stakes</li>
                  </>
                )}
                {step === 'prediction' && (
                  <>
                    <li>• UP means you predict price will increase</li>
                    <li>• DOWN means you predict price will decrease</li>
                    <li>• Battle bot accepts your challenge instantly</li>
                  </>
                )}
                {step === 'countdown' && (
                  <>
                    <li>• Price updates every 2 seconds from Oracle chain</li>
                    <li>• Final price at 0:00 determines the winner</li>
                    <li>• Winner receives 95% of total pot (5% arena fee)</li>
                  </>
                )}
              </ul>
            </div>
          </div>

          {/* Arrow pointer to highlighted element */}
          {highlightRect && currentStep.position === 'top' && (
            <div
              className="absolute top-full left-1/2 transform -translate-x-1/2 mt-2"
              style={{
                left: highlightRect.x + highlightRect.width / 2,
              }}
            >
              <div className="w-0 h-0 border-l-8 border-r-8 border-t-8 border-transparent border-t-ice-600 animate-bounce-subtle" />
            </div>
          )}
        </div>
      </div>

      {/* Skip shortcut hint */}
      <div className="absolute bottom-8 right-8 pointer-events-auto animate-fade-in" style={{ animationDelay: '2s' }}>
        <button
          onClick={onSkip}
          className="text-ice-800 hover:text-ice-600 text-xs font-bold uppercase tracking-wider transition-all hover:scale-110"
        >
          Press ESC to skip
        </button>
      </div>
    </div>
  );
}

// Keyboard shortcut handler (to be used in parent component)
export function useTutorialKeyboard(onSkip: () => void, onNext: () => void) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSkip();
      } else if (e.key === 'Enter' || e.key === ' ') {
        onNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSkip, onNext]);
}
