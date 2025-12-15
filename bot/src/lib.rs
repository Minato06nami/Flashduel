use async_graphql::{Enum, Request, Response};
use linera_sdk::linera_base_types::{Amount, ChainId, ContractAbi, ServiceAbi, Timestamp};
use serde::{Deserialize, Serialize};

pub struct BotAbi;

impl ContractAbi for BotAbi {
    type Operation = Operation;
    type Response = OperationResult;
}

impl ServiceAbi for BotAbi {
    type Query = Request;
    type QueryResponse = Response;
}

/// Result of bot operations
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum OperationResult {
    Success,
    Error(BotError),
}

/// Bot errors - explicit error handling, no panics
#[derive(Debug, Clone, Serialize, Deserialize, thiserror::Error)]
pub enum BotError {
    #[error("Unauthorized: only admin chain can perform this operation")]
    Unauthorized,

    #[error("Admin chain not configured")]
    AdminNotConfigured,

    #[error("Battle {battle_id} already pending or accepted")]
    DuplicateChallenge { battle_id: u64 },

    #[error("Battle {battle_id} not found in pending challenges")]
    ChallengeNotFound { battle_id: u64 },

    #[error("Bot is currently inactive")]
    BotInactive,

    #[error("Invalid difficulty level")]
    InvalidDifficulty,

    #[error("Internal error: {0}")]
    Internal(String),
}

/// Bot difficulty level
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Enum, Default)]
pub enum Difficulty {
    #[default]
    Easy,
    Medium,
    Hard,
}

/// Player pattern tracking - used by bot to learn player behavior
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PlayerPattern {
    /// Number of times player predicted Up
    pub up_count: u64,
    /// Number of times player predicted Down
    pub down_count: u64,
    /// Last 10 predictions made by this player
    pub last_predictions: Vec<Prediction>,
    /// Total battles played against this player
    pub total_battles: u64,
    /// Number of battles where the bot won against this player
    pub wins: u64,
    /// Number of battles where the bot lost against this player
    pub losses: u64,
}

/// Challenge tracking information for timeout handling
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChallengeInfo {
    /// Chain ID of the challenger
    pub challenger: ChainId,
    /// When the challenge was received
    pub received_at: Timestamp,
    /// Stake amount for this challenge
    pub stake: Amount,
    /// The battle chain where this challenge originated
    pub battle_chain: ChainId,
}

/// Prediction direction - must match Battle contract
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Enum)]
pub enum Prediction {
    Up,
    Down,
}

/// Market types - must match Battle contract
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Enum)]
pub enum Market {
    BtcUsd,
    EthUsd,
    SolUsd,
}

/// Battle outcome - must match Battle contract
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Enum)]
pub enum BattleOutcome {
    ChallengerWins,
    OpponentWins,
    Draw,
}

/// Instantiation argument for bot contract
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstantiationArgument {
    /// Admin chain that can configure bot
    pub admin_chain: ChainId,
    /// Initial difficulty level
    pub initial_difficulty: Difficulty,
    /// Whether bot is active and accepting challenges
    pub active: bool,
}

// Note: No Default implementation - admin_chain must be explicitly provided
// during contract instantiation to ensure proper authorization setup

/// Operations on the Bot contract
#[derive(Debug, Serialize, Deserialize)]
pub enum Operation {
    /// Set bot difficulty (ADMIN ONLY)
    SetDifficulty {
        difficulty: Difficulty,
    },

    /// Set bot active status (ADMIN ONLY)
    SetActive {
        active: bool,
    },
}

/// Cross-chain messages - BOT MUST RESPOND TO CHALLENGES
/// This is the ONLY way to participate in battles
#[derive(Debug, Serialize, Deserialize)]
pub enum Message {
    // ═══════════════════════════════════════════════════════════════════
    // INCOMING from Battle chain
    // ═══════════════════════════════════════════════════════════════════

    /// INCOMING: Battle chain -> Bot
    /// Received when: Player creates a battle challenging the bot
    /// Effect: Bot decides prediction and sends ChallengeAccepted
    /// CRITICAL: Bot MUST respond for battle to proceed
    ChallengeRequest {
        battle_id: u64,
        challenger: ChainId,
        market: Market,
        stake: Amount,
        challenger_prediction: Prediction,
        duration_seconds: u64,
        battle_chain: ChainId,
    },

    /// INCOMING: Battle chain -> Bot
    /// Received when: Battle is resolved and Bot was a participant
    /// Effect: Bot updates its stats and sends StatsAcknowledged
    BattleResultNotification {
        battle_id: u64,
        battle_chain: ChainId,
        opponent: ChainId,
        stake: Amount,
        your_prediction: Prediction,
        /// The actual battle result (ChallengerWins/OpponentWins/Draw)
        your_result: BattleOutcome,
        /// True if recipient is the challenger, false if opponent
        /// Bot is always opponent, so this should be false
        was_challenger: bool,
        profit: i64,
        start_price: u64,
        end_price: u64,
    },

    // ═══════════════════════════════════════════════════════════════════
    // OUTGOING to Battle chain
    // ═══════════════════════════════════════════════════════════════════

    /// OUTGOING: Bot -> Battle chain
    /// Sent when: Bot accepts a challenge
    /// CRITICAL: Battle is stuck in Pending until this is received
    ChallengeAccepted {
        battle_id: u64,
        opponent: ChainId,
        opponent_prediction: Prediction,
    },

    /// OUTGOING: Bot -> Battle chain
    /// Sent when: Bot rejects a challenge (optional)
    ChallengeRejected {
        battle_id: u64,
        opponent: ChainId,
        reason: String,
    },

    /// OUTGOING: Bot -> Battle chain
    /// Sent when: Bot acknowledges battle result
    /// CRITICAL: Battle needs this for FullySettled state
    StatsAcknowledged {
        battle_id: u64,
        player: ChainId,
    },
}
