/**
 * Zod validation schemas for GraphQL subscription payloads
 * Ensures type safety and prevents injection attacks from malicious WebSocket messages
 */

import { z } from 'zod';

/**
 * Linera Notification Schema
 * Validates incoming notification messages from Linera service
 */
export const LineraNotificationSchema = z.object({
  reason: z.string(),
  chainId: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid chain ID format'),
  height: z.number().int().nonnegative(),
});

export type LineraNotification = z.infer<typeof LineraNotificationSchema>;

/**
 * Battle Status enum (matches Rust enum)
 */
export const BattleStatusSchema = z.enum([
  'Created',
  'Pending',
  'FullyStaked',
  'WaitingForStartPrice',
  'Active',
  'WaitingForFinalPrice',
  'WaitingForStatsAck',
  'FullySettled',
  'Settled',
  'Cancelled',
  'Expired',
  // Also accept uppercase variants
  'CREATED',
  'PENDING',
  'FULLYSTAKED',
  'WAITINGFORSTARTPRICE',
  'ACTIVE',
  'WAITINGFORFINALPRICE',
  'WAITINGFORSTATSACK',
  'FULLYSETTLED',
  'SETTLED',
  'CANCELLED',
  'EXPIRED',
]);

export type BattleStatus = z.infer<typeof BattleStatusSchema>;

/**
 * Battle Update Schema
 * Validates real-time battle state updates
 */
export const BattleUpdateSchema = z.object({
  id: z.number().int().nonnegative(),
  status: BattleStatusSchema,
  countdown: z.number().int().nonnegative().optional(),
  startPrice: z.number().nullable().optional(),
  currentPrice: z.number().nullable().optional(),
  endPrice: z.number().nullable().optional(),
  result: z.string().nullable().optional(),
  startedAt: z.number().nullable().optional(),
});

export type BattleUpdate = z.infer<typeof BattleUpdateSchema>;

/**
 * Price Update Schema
 * Validates real-time oracle price updates
 */
export const PriceUpdateSchema = z.object({
  market: z.string(),
  price: z.number().positive(),
  timestamp: z.number().int().positive(),
  source: z.string().optional(),
});

export type PriceUpdate = z.infer<typeof PriceUpdateSchema>;

/**
 * WebSocket Connection State
 */
export const ConnectionStateSchema = z.enum([
  'connecting',
  'connected',
  'disconnected',
  'reconnecting',
  'failed',
]);

export type ConnectionState = z.infer<typeof ConnectionStateSchema>;

/**
 * Subscription Error Schema
 */
export const SubscriptionErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.record(z.string(), z.unknown()).optional(),
});

export type SubscriptionError = z.infer<typeof SubscriptionErrorSchema>;

/**
 * Generic GraphQL Subscription Response
 */
export const GraphQLSubscriptionResponseSchema = z.object({
  data: z.record(z.string(), z.unknown()).nullable(),
  errors: z.array(z.object({
    message: z.string(),
    path: z.array(z.union([z.string(), z.number()])).optional(),
  })).optional(),
});

export type GraphQLSubscriptionResponse = z.infer<typeof GraphQLSubscriptionResponseSchema>;

/**
 * Validate incoming WebSocket message
 * Returns validated data or null if invalid
 */
export function validateSubscriptionMessage<T>(
  data: unknown,
  schema: z.ZodSchema<T>,
  context: string
): T | null {
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error(`[Subscription] Invalid ${context} data:`, error.issues);
    } else {
      console.error(`[Subscription] Validation error for ${context}:`, error);
    }
    return null;
  }
}

/**
 * Safe JSON parse with validation
 */
export function safeParseJSON<T>(
  json: string,
  schema: z.ZodSchema<T>,
  context: string
): T | null {
  try {
    const parsed = JSON.parse(json) as unknown;
    return validateSubscriptionMessage(parsed, schema, context);
  } catch (error) {
    console.error(`[Subscription] Failed to parse ${context} JSON:`, error);
    return null;
  }
}
