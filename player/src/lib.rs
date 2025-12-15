use async_graphql::{Enum, Request, Response, SimpleObject};
use linera_sdk::linera_base_types::{Amount, ChainId, ContractAbi, ServiceAbi, Timestamp};
use serde::{Deserialize, Serialize};

/// Player contract ABI
pub struct PlayerAbi;

impl ContractAbi for PlayerAbi {
    type Operation = Operation;
    type Response = ();
}

impl ServiceAbi for PlayerAbi {
    type Query = Request;
    type QueryResponse = Response;
}

/// Prediction direction - must match Battle contract
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Enum)]
pub enum Prediction {
    Up,
    Down,
}

/// Battle outcome - MUST match Battle contract exactly for cross-chain serialization
/// These values are relative to the battle, not the recipient
/// Interpretation: If you were challenger, ChallengerWins = you won
///                 If you were opponent, OpponentWins = you won
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Enum)]
pub enum BattleOutcome {
    ChallengerWins,
    OpponentWins,
    Draw,
}

/// Player statistics
#[derive(Debug, Clone, Serialize, Deserialize, SimpleObject)]
pub struct PlayerStats {
    pub total_battles: u64,
    pub wins: u64,
    pub losses: u64,
    pub draws: u64,
    pub total_profit: i64,  // Can be negative
    pub current_streak: i64, // Positive for win streak, negative for loss streak
    pub best_streak: u64,
}

impl Default for PlayerStats {
    fn default() -> Self {
        Self {
            total_battles: 0,
            wins: 0,
            losses: 0,
            draws: 0,
            total_profit: 0,
            current_streak: 0,
            best_streak: 0,
        }
    }
}

/// Battle record for history
#[derive(Debug, Clone, Serialize, Deserialize, SimpleObject)]
pub struct BattleRecord {
    pub battle_id: u64,
    pub opponent: ChainId,
    pub stake: Amount,
    pub result: BattleOutcome,
    pub profit: i64,
    pub timestamp: Timestamp,
}

/// Operations on the Player contract
/// NOTE: RecordBattle is REMOVED - stats can ONLY be updated via cross-chain message
#[derive(Debug, Serialize, Deserialize)]
pub enum Operation {
    /// Get player statistics (query-only)
    GetStats,
}

/// Cross-chain messages - PLAYER RECEIVES RESULTS FROM BATTLE CHAIN
/// This is the ONLY way to update player stats
#[derive(Debug, Serialize, Deserialize)]
pub enum Message {
    // ═══════════════════════════════════════════════════════════════════
    // INCOMING from Battle chain
    // ═══════════════════════════════════════════════════════════════════

    /// INCOMING: Battle chain -> Player
    /// Received when: Battle is resolved and this player was a participant
    /// Effect: Updates player stats and sends StatsAcknowledged
    /// CRITICAL: This is the ONLY way to update stats - no Operation can do this
    BattleResultNotification {
        battle_id: u64,
        battle_chain: ChainId,
        opponent: ChainId,
        stake: Amount,
        your_prediction: Prediction,
        /// The battle result (ChallengerWins/OpponentWins/Draw)
        your_result: BattleOutcome,
        /// True if recipient was the challenger, false if opponent
        /// Used to interpret your_result correctly
        was_challenger: bool,
        profit: i64,
        start_price: u64,
        end_price: u64,
    },

    // ═══════════════════════════════════════════════════════════════════
    // OUTGOING to Battle chain
    // ═══════════════════════════════════════════════════════════════════

    /// OUTGOING: Player -> Battle chain
    /// Sent when: Player acknowledges battle result
    /// CRITICAL: Battle needs this for FullySettled state
    StatsAcknowledged {
        battle_id: u64,
        player: ChainId,
    },
}
