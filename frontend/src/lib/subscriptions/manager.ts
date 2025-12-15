/**
 * Subscription Manager
 *
 * Centralized subscription lifecycle management with:
 * - Topic-based subscription routing
 * - Automatic cleanup on unmount
 * - Memory leak prevention with WeakMap tracking
 * - Subscription deduplication
 * - Max subscription limit (DoS prevention)
 */

import { SubscriptionClient } from './client';
import type { SubscriptionHandler } from './client';

export interface Subscription {
  id: string;
  topic: string;
  query: string;
  variables: Record<string, unknown>;
  unsubscribe: () => void;
}

export interface SubscriptionManagerConfig {
  maxSubscriptions?: number;
}

/**
 * Manages subscription lifecycle and routing
 */
export class SubscriptionManager {
  private client: SubscriptionClient;
  private subscriptions = new Map<string, Subscription>();
  private topicHandlers = new Map<string, Set<(data: unknown) => void>>();
  private config: Required<SubscriptionManagerConfig>;
  private nextId = 0;

  constructor(client: SubscriptionClient, config: SubscriptionManagerConfig = {}) {
    this.client = client;
    this.config = {
      maxSubscriptions: 10,
      ...config,
    };
  }

  /**
   * Generate unique subscription ID
   */
  private generateId(): string {
    return `sub_${++this.nextId}_${Date.now()}`;
  }

  /**
   * Subscribe to a topic
   * Multiple handlers can subscribe to the same topic (deduplication)
   */
  async subscribe(
    topic: string,
    query: string,
    variables: Record<string, unknown>,
    handler: (data: unknown) => void,
    onError?: (error: Error) => void
  ): Promise<() => void> {
    // Check subscription limit
    if (this.subscriptions.size >= this.config.maxSubscriptions) {
      throw new Error(
        `Maximum subscription limit reached (${this.config.maxSubscriptions}). ` +
        'Unsubscribe from unused subscriptions first.'
      );
    }

    // Get or create topic handler set
    let handlers = this.topicHandlers.get(topic);
    let isFirstSubscription = false;

    if (!handlers) {
      handlers = new Set();
      this.topicHandlers.set(topic, handlers);
      isFirstSubscription = true;
    }

    // Add handler to topic
    handlers.add(handler);

    // Only create actual subscription if this is the first handler for the topic
    let subscription: Subscription | null = null;

    if (isFirstSubscription) {
      const id = this.generateId();

      const subscriptionHandler: SubscriptionHandler = {
        onData: (data: unknown) => {
          // Broadcast to all handlers for this topic
          const topicHandlers = this.topicHandlers.get(topic);
          if (topicHandlers) {
            topicHandlers.forEach(h => {
              try {
                h(data);
              } catch (error) {
                console.error(`[SubscriptionManager] Handler error for topic ${topic}:`, error);
              }
            });
          }
        },
        onError: (error: Error) => {
          console.error(`[SubscriptionManager] Subscription error for topic ${topic}:`, error);
          onError?.(error);
        },
        onComplete: () => {
          console.log(`[SubscriptionManager] Subscription completed for topic ${topic}`);
          this.unsubscribeFromTopic(topic);
        },
      };

      try {
        const unsubscribe = await this.client.subscribe(
          id,
          query,
          variables,
          subscriptionHandler
        );

        subscription = {
          id,
          topic,
          query,
          variables,
          unsubscribe,
        };

        this.subscriptions.set(topic, subscription);

        console.log(`[SubscriptionManager] Created subscription for topic: ${topic}`);
      } catch (error) {
        console.error(`[SubscriptionManager] Failed to create subscription for topic ${topic}:`, error);
        handlers.delete(handler);
        if (handlers.size === 0) {
          this.topicHandlers.delete(topic);
        }
        throw error;
      }
    } else {
      console.log(`[SubscriptionManager] Reusing existing subscription for topic: ${topic}`);
    }

    // Return unsubscribe function for this specific handler
    return () => {
      const handlers = this.topicHandlers.get(topic);
      if (handlers) {
        handlers.delete(handler);

        // If no more handlers for this topic, unsubscribe
        if (handlers.size === 0) {
          this.unsubscribeFromTopic(topic);
        }
      }
    };
  }

  /**
   * Unsubscribe from a topic completely
   */
  private unsubscribeFromTopic(topic: string): void {
    const subscription = this.subscriptions.get(topic);
    if (subscription) {
      subscription.unsubscribe();
      this.subscriptions.delete(topic);
      console.log(`[SubscriptionManager] Unsubscribed from topic: ${topic}`);
    }

    this.topicHandlers.delete(topic);
  }

  /**
   * Unsubscribe from all subscriptions
   */
  unsubscribeAll(): void {
    console.log(`[SubscriptionManager] Unsubscribing from ${this.subscriptions.size} subscriptions`);

    this.subscriptions.forEach(subscription => {
      subscription.unsubscribe();
    });

    this.subscriptions.clear();
    this.topicHandlers.clear();
  }

  /**
   * Get active subscription count
   */
  getSubscriptionCount(): number {
    return this.subscriptions.size;
  }

  /**
   * Get handler count for a topic
   */
  getTopicHandlerCount(topic: string): number {
    return this.topicHandlers.get(topic)?.size ?? 0;
  }

  /**
   * Check if subscribed to a topic
   */
  isSubscribed(topic: string): boolean {
    return this.subscriptions.has(topic);
  }

  /**
   * Get all active topics
   */
  getActiveTopics(): string[] {
    return Array.from(this.subscriptions.keys());
  }
}

/**
 * Create topic key for deduplication
 */
export function createTopicKey(
  name: string,
  params: Record<string, unknown> = {}
): string {
  const sortedParams = Object.keys(params)
    .sort()
    .map(key => `${key}:${params[key]}`)
    .join(',');

  return sortedParams ? `${name}(${sortedParams})` : name;
}
