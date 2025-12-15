/**
 * Linera HTTP Client for FlashDuel
 *
 * Handles operation submission to Linera microchain applications.
 * Operations are submitted via HTTP POST (not GraphQL mutations).
 *
 * IMPORTANT: Cross-chain architecture notes:
 * - Battle contract sends ChallengeRequest to Bot -> Bot sends ChallengeAccepted back
 * - Battle contract sends PriceRequest to Oracle -> Oracle sends PriceResponse back
 * - NO price parameters are passed from frontend - Oracle is the ONLY price source
 * - Frontend cannot start battles or resolve them - it just triggers the cross-chain flow
 */

import { CONFIG } from '../config';

// Linera Amount type (microunits)
export interface Amount {
  inner: string;
}

// Convert number to Linera Amount
export function toAmount(value: number): Amount {
  return { inner: value.toString() };
}

// Market and Prediction types
export type Market = 'BtcUsd' | 'EthUsd' | 'SolUsd';
export type Prediction = 'Up' | 'Down';

// Operation types matching Rust contract definitions
// NOTE: These match the new cross-chain architecture

export interface CreateBattleOperation {
  CreateBattle: {
    opponent: string;
    market: Market;
    stake: Amount;
    prediction: Prediction;
    duration_seconds: number;
  };
}

export interface CancelBattleOperation {
  CancelBattle: {
    battle_id: number;
  };
}

// Configure operation - set Oracle and Bot chain IDs
export interface ConfigureOperation {
  Configure: {
    oracle_chain_id?: string;
    bot_chain_id?: string;
  };
}

// Bot operations
export interface SetDifficultyOperation {
  SetDifficulty: {
    difficulty: 'Easy' | 'Medium' | 'Hard';
  };
}

export type BattleOperation =
  | CreateBattleOperation
  | CancelBattleOperation
  | ConfigureOperation;

export type BotOperation = SetDifficultyOperation;

/**
 * Submit an operation to a Linera application via HTTP POST
 */
export async function submitOperation(
  chainId: string,
  appId: string,
  operation: BattleOperation | BotOperation
): Promise<{ success: boolean; error?: string }> {
  const url = `${CONFIG.SERVICE_URL}/chains/${chainId}/applications/${appId}`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ operation }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      console.error('Operation failed:', response.status, errorText);
      return { success: false, error: `HTTP ${response.status}: ${errorText}` };
    }

    // Wait briefly for operation to be processed
    await new Promise(resolve => setTimeout(resolve, 300));

    return { success: true };
  } catch (error: any) {
    console.error('Operation submission error:', error);
    return { success: false, error: error.message || 'Network error' };
  }
}

/**
 * Create a new battle challenge via GraphQL mutation
 *
 * CROSS-CHAIN FLOW:
 * 1. Frontend calls createBattle mutation
 * 2. Battle contract creates battle in Pending state
 * 3. Battle contract sends ChallengeRequest to opponent (Bot) chain
 * 4. Bot receives ChallengeRequest, sends ChallengeAccepted back
 * 5. Battle receives ChallengeAccepted, sends PriceRequest to Oracle
 * 6. Oracle sends PriceResponse with start price
 * 7. Battle transitions to Active state
 *
 * Frontend does NOT provide prices - Oracle is the only price source
 */
export async function createBattle(
  opponent: string,
  market: Market,
  stake: number,
  prediction: Prediction,
  durationSeconds: number = 60
): Promise<{ success: boolean; error?: string }> {
  const url = `${CONFIG.SERVICE_URL}/chains/${CONFIG.BATTLE_CHAIN_ID}/applications/${CONFIG.BATTLE_APP_ID}`;

  // GraphQL mutation format (async_graphql uses SCREAMING_SNAKE_CASE for enums)
  const marketEnum = market === 'BtcUsd' ? 'BTC_USD' : market === 'EthUsd' ? 'ETH_USD' : 'SOL_USD';
  const predictionEnum = prediction === 'Up' ? 'UP' : 'DOWN';

  const mutation = `mutation {
    createBattle(
      opponent: "${opponent}",
      market: ${marketEnum},
      stake: ${stake},
      prediction: ${predictionEnum},
      durationSeconds: ${durationSeconds}
    )
  }`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: mutation }),
    });

    const result = await response.json();

    if (result.errors) {
      console.error('GraphQL errors:', result.errors);
      return { success: false, error: result.errors[0]?.message || 'GraphQL error' };
    }

    return { success: true };
  } catch (error: any) {
    console.error('Create battle error:', error);
    return { success: false, error: error.message || 'Network error' };
  }
}

/**
 * REMOVED: resolveBattle
 *
 * Frontend should NOT have authority to trigger battle resolution.
 * Resolution should happen automatically on-chain when the timer expires,
 * or be triggered by an authorized service (not the frontend).
 *
 * This function has been removed as part of Phase 6: Frontend De-powering.
 */

/**
 * Cancel a battle (only if still Pending)
 */
export async function cancelBattle(
  battleId: number
): Promise<{ success: boolean; error?: string }> {
  return submitOperation(CONFIG.BATTLE_CHAIN_ID, CONFIG.BATTLE_APP_ID, {
    CancelBattle: {
      battle_id: battleId,
    },
  });
}

/**
 * Configure battle contract with Oracle and Bot chain IDs
 */
export async function configureBattle(
  oracleChainId?: string,
  botChainId?: string
): Promise<{ success: boolean; error?: string }> {
  return submitOperation(CONFIG.BATTLE_CHAIN_ID, CONFIG.BATTLE_APP_ID, {
    Configure: {
      oracle_chain_id: oracleChainId,
      bot_chain_id: botChainId,
    },
  });
}

/**
 * REMOVED: submitPriceToOracle
 *
 * Frontend should NOT have authority to push prices to the Oracle.
 * Price updates should come from an authorized off-chain service or oracle network,
 * NOT from the user-facing frontend application.
 *
 * This function has been removed as part of Phase 6: Frontend De-powering.
 */
