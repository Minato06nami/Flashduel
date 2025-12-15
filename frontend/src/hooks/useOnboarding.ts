/**
 * useOnboarding - Manages tutorial and onboarding flow state
 * Handles splash screen, tutorial steps, and first-time user experience
 */

import { useState, useEffect, useCallback } from 'react';
import { tutorial, visits } from '../lib/localStorage';

export type TutorialStep = 'wallet' | 'prediction' | 'countdown' | null;

interface OnboardingState {
  showSplash: boolean;
  showTutorial: boolean;
  tutorialStep: TutorialStep;
  isFirstVisit: boolean;
}

export function useOnboarding() {
  const [state, setState] = useState<OnboardingState>(() => ({
    showSplash: visits.isFirstVisit() || tutorial.shouldShow(),
    showTutorial: false, // Will be set after splash
    tutorialStep: tutorial.shouldShow() ? 'wallet' : null,
    isFirstVisit: visits.isFirstVisit(),
  }));

  useEffect(() => {
    // Update last visit timestamp
    visits.updateLastVisit();
  }, []);

  const completeSplash = useCallback(() => {
    setState(prev => ({
      ...prev,
      showSplash: false,
      showTutorial: tutorial.shouldShow(),
    }));
  }, []);

  const nextTutorialStep = useCallback(() => {
    setState(prev => {
      const steps: TutorialStep[] = ['wallet', 'prediction', 'countdown', null];
      const currentIndex = steps.indexOf(prev.tutorialStep);
      const nextStep = steps[currentIndex + 1] || null;

      if (nextStep === null) {
        // Tutorial complete
        tutorial.setCompleted(true);
        return {
          ...prev,
          showTutorial: false,
          tutorialStep: null,
        };
      }

      return {
        ...prev,
        tutorialStep: nextStep,
      };
    });
  }, []);

  const skipTutorial = useCallback(() => {
    tutorial.setSkipped(true);
    setState(prev => ({
      ...prev,
      showTutorial: false,
      tutorialStep: null,
    }));
  }, []);

  const resetOnboarding = useCallback(() => {
    tutorial.reset();
    setState({
      showSplash: true,
      showTutorial: false,
      tutorialStep: 'wallet',
      isFirstVisit: true,
    });
  }, []);

  return {
    ...state,
    completeSplash,
    nextTutorialStep,
    skipTutorial,
    resetOnboarding,
  };
}
