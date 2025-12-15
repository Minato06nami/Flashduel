/**
 * useAutoDemo - Manages auto-demo mode for judges
 * Shows demo battle if user doesn't connect wallet within timeout
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { demoMode } from '../lib/localStorage';

interface AutoDemoConfig {
  timeoutMs: number; // Time to wait before showing demo
  enabled: boolean; // Whether auto-demo is enabled
}

interface AutoDemoState {
  isActive: boolean;
  timeRemaining: number;
  hasTriggered: boolean;
}

export function useAutoDemo(
  isWalletConnected: boolean,
  config: AutoDemoConfig = { timeoutMs: 10000, enabled: true }
) {
  const [state, setState] = useState<AutoDemoState>({
    isActive: false,
    timeRemaining: config.timeoutMs / 1000,
    hasTriggered: false,
  });

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Start demo countdown
  const startDemo = useCallback(() => {
    if (!config.enabled || state.hasTriggered) return;

    // Countdown interval
    intervalRef.current = setInterval(() => {
      setState(prev => ({
        ...prev,
        timeRemaining: Math.max(0, prev.timeRemaining - 1),
      }));
    }, 1000);

    // Trigger demo after timeout
    timerRef.current = setTimeout(() => {
      setState(prev => ({
        ...prev,
        isActive: true,
        hasTriggered: true,
      }));
      demoMode.setDemoShown(true);
    }, config.timeoutMs);
  }, [config.enabled, config.timeoutMs, state.hasTriggered]);

  // Stop demo countdown
  const stopDemo = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  // Exit demo mode
  const exitDemo = useCallback(() => {
    setState(prev => ({
      ...prev,
      isActive: false,
    }));
    stopDemo();
  }, [stopDemo]);

  // Reset demo state
  const resetDemo = useCallback(() => {
    stopDemo();
    setState({
      isActive: false,
      timeRemaining: config.timeoutMs / 1000,
      hasTriggered: false,
    });
    demoMode.reset();
  }, [config.timeoutMs, stopDemo]);

  // Effect: Start demo if wallet not connected
  useEffect(() => {
    if (isWalletConnected) {
      // Wallet connected - cancel demo
      stopDemo();
      return;
    }

    if (!config.enabled || state.hasTriggered) return;

    // Start demo countdown
    startDemo();

    return () => stopDemo();
  }, [isWalletConnected, config.enabled, state.hasTriggered, startDemo, stopDemo]);

  return {
    ...state,
    exitDemo,
    resetDemo,
  };
}
