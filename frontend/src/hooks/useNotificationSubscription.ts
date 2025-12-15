/**
 * useNotificationSubscription Hook
 *
 * Real-time Linera notification updates via WebSocket subscription.
 * Features:
 * - Automatic subscription to Linera chain notifications
 * - Cross-chain message event tracking
 * - Type-safe notification validation
 * - Automatic cleanup on unmount
 *
 * Usage:
 * ```tsx
 * const { notifications, isLive } = useNotificationSubscription(chainId);
 * ```
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useSubscription } from '../contexts/SubscriptionContext';
import { createTopicKey } from '../lib/subscriptions/manager';
import {
  LineraNotificationSchema,
  validateSubscriptionMessage,
  type LineraNotification,
} from '../lib/subscriptions/schemas';

const NOTIFICATION_SUBSCRIPTION_QUERY = `
  subscription Notifications($chainId: String!) {
    notifications(chainId: $chainId) {
      reason
      chainId
      height
    }
  }
`;

export interface UseNotificationSubscriptionOptions {
  /**
   * Maximum number of notifications to keep in history
   */
  maxHistory?: number;

  /**
   * Callback when new notification received
   */
  onNotification?: (notification: LineraNotification) => void;
}

export interface UseNotificationSubscriptionResult {
  notifications: LineraNotification[];
  latestNotification: LineraNotification | null;
  isLive: boolean;
  error: string | null;
  clear: () => void;
}

/**
 * Subscribe to real-time Linera notifications for a chain
 */
export function useNotificationSubscription(
  chainId: string | null,
  options: UseNotificationSubscriptionOptions = {}
): UseNotificationSubscriptionResult {
  const {
    maxHistory = 50,
    onNotification,
  } = options;

  const { battleManager, battleConnectionState } = useSubscription();

  const [notifications, setNotifications] = useState<LineraNotification[]>([]);
  const [latestNotification, setLatestNotification] = useState<LineraNotification | null>(null);
  const [error, setError] = useState<string | null>(null);

  const unsubscribeRef = useRef<(() => void) | null>(null);

  // Check if WebSocket is connected and working
  const isWebSocketAvailable = battleConnectionState === 'connected' && battleManager !== null;

  /**
   * Handle subscription update
   */
  const handleSubscriptionUpdate = useCallback((data: unknown) => {
    // Extract notification from GraphQL response
    const notificationData = (data as any)?.notifications;

    if (!notificationData) {
      return;
    }

    // Validate notification with Zod schema
    const validated = validateSubscriptionMessage(
      notificationData,
      LineraNotificationSchema,
      'notification'
    );

    if (!validated) {
      return;
    }

    // Add to notification history (keep only maxHistory)
    setNotifications(prev => {
      const updated = [validated, ...prev];
      return updated.slice(0, maxHistory);
    });

    setLatestNotification(validated);

    // Call callback if provided
    if (onNotification) {
      try {
        onNotification(validated);
      } catch (err) {
        console.error('[useNotificationSubscription] Callback error:', err);
      }
    }
  }, [maxHistory, onNotification]);

  /**
   * Handle subscription error
   */
  const handleSubscriptionError = useCallback((err: Error) => {
    console.error('[useNotificationSubscription] Subscription error:', err);
    setError(err.message);
  }, []);

  /**
   * Clear notification history
   */
  const clear = useCallback(() => {
    setNotifications([]);
    setLatestNotification(null);
  }, []);

  // Setup WebSocket subscription
  useEffect(() => {
    if (chainId === null || !isWebSocketAvailable || !battleManager) {
      return;
    }

    const topic = createTopicKey('notifications', { chainId });

    console.log(`[useNotificationSubscription] Subscribing to notifications for chain ${chainId}`);

    // Subscribe to notifications
    battleManager
      .subscribe(
        topic,
        NOTIFICATION_SUBSCRIPTION_QUERY,
        { chainId },
        handleSubscriptionUpdate,
        handleSubscriptionError
      )
      .then(unsubscribe => {
        unsubscribeRef.current = unsubscribe;
      })
      .catch(err => {
        console.error('[useNotificationSubscription] Failed to subscribe:', err);
        setError(err.message);
      });

    // Cleanup
    return () => {
      if (unsubscribeRef.current) {
        console.log(`[useNotificationSubscription] Unsubscribing from chain ${chainId}`);
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
    };
  }, [chainId, isWebSocketAvailable, battleManager, handleSubscriptionUpdate, handleSubscriptionError]);

  return {
    notifications,
    latestNotification,
    isLive: isWebSocketAvailable && chainId !== null,
    error,
    clear,
  };
}
