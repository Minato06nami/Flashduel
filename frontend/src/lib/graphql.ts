// BattleStatus - matches the 8-state cross-chain state machine
export const BattleStatus = {
  // Initial state - waiting for opponent to accept challenge
  // BLOCKS until: ChallengeAccepted message received from opponent chain
  Pending: 'PENDING',

  // Opponent accepted - waiting for Oracle to send start price
  // BLOCKS until: PriceResponse(Start) message received from Oracle chain
  WaitingForStartPrice: 'WAITING_FOR_START_PRICE',

  // Battle is active - countdown running
  // Transitions when: Time expires AND ResolveBattle called
  Active: 'ACTIVE',

  // Time expired - waiting for Oracle to send final price
  // BLOCKS until: PriceResponse(Final) message received from Oracle chain
  WaitingForFinalPrice: 'WAITING_FOR_FINAL_PRICE',

  // Battle resolved - waiting for player chains to acknowledge stats
  // BLOCKS until: StatsAcknowledged messages received from BOTH player chains
  WaitingForStatsAck: 'WAITING_FOR_STATS_ACK',

  // Complete - all cross-chain coordination finished
  // This status proves the full 8-message flow completed
  FullySettled: 'FULLY_SETTLED',

  // Battle was cancelled
  Cancelled: 'CANCELLED',

  // Challenge expired - opponent never accepted
  Expired: 'EXPIRED',
} as const;

export type BattleStatus = typeof BattleStatus[keyof typeof BattleStatus];

// Battle Queries - Updated for new cross-chain architecture
export const GET_BATTLES = `
  query GetBattles {
    battles {
      id
      challenger
      opponent
      market
      stake
      durationSeconds
      challengerPrediction
      opponentPrediction
      startPrice
      endPrice
      result
      status
      createdAt
      startedAt
      acks {
        challengerAcked
        opponentAcked
      }
    }
  }
`;

export const GET_BATTLE = `
  query GetBattle($id: Int!) {
    battle(id: $id) {
      id
      challenger
      opponent
      market
      stake
      durationSeconds
      challengerPrediction
      opponentPrediction
      startPrice
      endPrice
      result
      status
      createdAt
      startedAt
      acks {
        challengerAcked
        opponentAcked
      }
    }
  }
`;

// Player Queries
export const GET_PLAYER_STATS = `
  query GetPlayerStats {
    stats {
      totalBattles
      wins
      losses
      draws
      totalProfit
      currentStreak
      bestStreak
    }
  }
`;

export const GET_PLAYER_HISTORY = `
  query GetPlayerHistory($limit: Int) {
    history(limit: $limit) {
      battleId
      opponent
      stake
      result
      profit
      timestamp
    }
  }
`;

export const GET_WIN_RATE = `
  query GetWinRate {
    winRate
  }
`;

// Oracle Queries
export const GET_PRICE = `
  query GetPrice($market: String!) {
    price(market: $market) {
      market
      price
      timestamp
      source
    }
  }
`;

export const GET_ALL_PRICES = `
  query GetAllPrices {
    allPrices {
      market
      price
      timestamp
      source
    }
  }
`;

// Bot Queries
export const GET_BOT_INFO = `
  query GetBotInfo {
    difficulty
    battlesPlayed
    wins
    winRate
  }
`;

// Types - Updated for cross-chain architecture
export interface AckTracker {
  challengerAcked: boolean;
  opponentAcked: boolean;
}

export interface Battle {
  id: number;
  challenger: string;
  opponent: string;
  market: string;
  stake: string;
  durationSeconds: number;

  // Predictions - opponentPrediction is null until ChallengeAccepted message
  challengerPrediction: string;
  opponentPrediction: string | null;

  // Prices - null until received from Oracle via cross-chain messages
  // startPrice: set by PriceResponse(Start) from Oracle
  // endPrice: set by PriceResponse(Final) from Oracle
  startPrice: number | null;
  endPrice: number | null;

  // Battle outcome - null until resolved
  result: string | null;

  // Status - 8-state cross-chain state machine
  status: BattleStatus | string;

  // Timestamps
  createdAt: number;
  startedAt: number | null;

  // Acknowledgment tracking for WaitingForStatsAck state
  acks: AckTracker;
}

export interface PlayerStats {
  totalBattles: number;
  wins: number;
  losses: number;
  draws: number;
  totalProfit: number;
  currentStreak: number;
  bestStreak: number;
}

export interface BattleRecord {
  battleId: number;
  opponent: string;
  stake: string;
  result: string;
  profit: number;
  timestamp: number;
}

export interface PriceFeed {
  market: string;
  price: number;
  timestamp: number;
  source: string;
}