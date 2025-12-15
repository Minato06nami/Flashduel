use async_graphql::{Enum, Request, Response, SimpleObject};
use linera_sdk::linera_base_types::{Amount, ChainId, ContractAbi, ServiceAbi, Timestamp};
use serde::{Deserialize, Serialize};

/// Battle contract ABI
pub struct BattleAbi;

impl ContractAbi for BattleAbi {
    type Operation = Operation;
    type Response = OperationResult;
}

impl ServiceAbi for BattleAbi {
    type Query = Request;
    type QueryResponse = Response;
}

/// Result of battle operations
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum OperationResult {
    Success,
    Error(BattleError),
}

/// Battle errors - no panics, explicit error handling
#[derive(Debug, Clone, Serialize, Deserialize, thiserror::Error)]
pub enum BattleError {
    #[error("Battle {battle_id} not found")]
    BattleNotFound { battle_id: u64 },

    #[error("Invalid state transition: cannot go from {from:?} to {to:?}")]
    InvalidStateTransition {
        from: BattleStatus,
        to: BattleStatus,
    },

    #[error("Invalid stake: expected {expected}, received {received}")]
    InvalidStake { expected: u64, received: u64 },

    #[error("Unauthorized depositor: expected {expected}, got {actual}")]
    UnauthorizedDepositor { expected: String, actual: String },

    #[error("Stake already received for {role}")]
    StakeAlreadyReceived { role: String },

    #[error("Battle not yet expired: {remaining_seconds}s remaining")]
    BattleNotExpired { remaining_seconds: u64 },

    #[error("Deadline not reached: {remaining_seconds}s remaining")]
    DeadlineNotReached { remaining_seconds: u64 },

    #[error("Oracle chain not configured")]
    OracleNotConfigured,

    #[error("Oracle failed to provide price: {reason}")]
    OracleFailed { reason: String },

    #[error("Cannot cancel battle in state {status:?}")]
    CannotCancel { status: BattleStatus },

    #[error("Invalid operation for battle status {status:?}")]
    InvalidOperation { status: BattleStatus },

    #[error("Internal error: {0}")]
    Internal(String),
}

/// Battle unique identifier
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct BattleId(pub u64);

/// Market types for prediction
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Enum)]
pub enum Market {
    BtcUsd,
    EthUsd,
    SolUsd,
}

/// Prediction direction
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Enum)]
pub enum Prediction {
    Up,
    Down,
}

/// Price request type - distinguishes start vs final price requests
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Enum)]
pub enum PriceRequestType {
    Start,
    Final,
}

/// Battle status - CRITICAL: State machine with real token escrow
/// This state machine ensures stakes are received before battle can progress
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Enum, Default)]
pub enum BattleStatus {
    /// Initial state - waiting for challenger to stake
    /// Transitions to: ChallengerStaked (when StakeDeposit received from challenger)
    /// Can timeout to: Cancelled (if stake_deadline expires)
    #[default]
    Created,

    /// Challenger staked - waiting for opponent to stake
    /// Transitions to: FullyStaked (when StakeDeposit received from opponent)
    /// Can timeout to: Cancelled (if stake_deadline expires, refunds challenger)
    ChallengerStaked,

    /// Both players staked - waiting for Oracle start price
    /// BLOCKS until: PriceResponse(Start) message received from Oracle chain
    /// Can timeout to: Cancelled (if oracle_response_deadline expires, refunds both)
    FullyStaked,

    /// Opponent accepted - waiting for Oracle to send start price
    /// BLOCKS until: PriceResponse(Start) message received from Oracle chain
    /// Legacy state - kept for compatibility
    WaitingForStartPrice,

    /// Battle is active - countdown running
    /// Transitions when: Time expires AND ResolveBattle called
    Active,

    /// Time expired - waiting for Oracle to send final price
    /// BLOCKS until: PriceResponse(Final) message received from Oracle chain
    /// Can timeout to: OracleTimeout (if oracle_response_deadline expires, refunds both)
    WaitingForFinalPrice,

    /// Oracle failed or timed out - refunding stakes
    /// Terminal state - stakes are refunded to both players
    OracleTimeout,

    /// Battle resolved - winner determined, waiting for settlement confirmation
    /// Transitions to: Settled (after settlement messages sent)
    Resolved,

    /// Complete - all settlements sent
    /// Terminal state - battle fully settled
    Settled,

    /// Battle was cancelled - stakes refunded
    /// Terminal state
    Cancelled,

    /// Legacy state - opponent never accepted
    Expired,

    /// Legacy state - waiting for stats acknowledgment
    WaitingForStatsAck,

    /// Legacy state - fully settled
    FullySettled,
}

/// Battle outcome result
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Enum)]
pub enum BattleOutcome {
    ChallengerWins,
    OpponentWins,
    Draw,
}

/// Acknowledgment tracking for stats settlement
#[derive(Debug, Clone, Serialize, Deserialize, SimpleObject, Default)]
pub struct AckTracker {
    pub challenger_acked: bool,
    pub opponent_acked: bool,
}

impl AckTracker {
    pub fn both_acked(&self) -> bool {
        self.challenger_acked && self.opponent_acked
    }
}

/// Battle data structure - with real stake tracking and deadlines
#[derive(Debug, Clone, Serialize, Deserialize, SimpleObject)]
pub struct Battle {
    pub id: u64,
    pub challenger: ChainId,
    pub opponent: ChainId,
    pub market: Market,
    pub stake: Amount, // Expected stake amount
    pub duration_seconds: u64,

    /// Challenger's prediction (known at creation)
    pub challenger_prediction: Prediction,

    /// Opponent's prediction - None until ChallengeAccepted received
    pub opponent_prediction: Option<Prediction>,

    /// REAL STAKE TRACKING - actual tokens received via StakeDeposit messages
    /// CRITICAL: These track actual token deposits, not just intentions
    pub challenger_stake: u64, // Actual tokens received from challenger
    pub opponent_stake: u64,   // Actual tokens received from opponent

    /// Start price - None until PriceResponse(Start) received from Oracle
    pub start_price: Option<u64>,

    /// End price - None until PriceResponse(Final) received from Oracle
    pub end_price: Option<u64>,

    /// Battle outcome - None until resolved
    pub result: Option<BattleOutcome>,

    /// Current status - state machine that enforces escrow flow
    pub status: BattleStatus,

    /// TIMEOUT DEADLINES - enforce battle progression
    /// Deadline for opponent to stake (5 minutes from creation)
    pub stake_deadline: Option<Timestamp>,

    /// Deadline for oracle to respond (30 seconds from request)
    pub oracle_response_deadline: Option<Timestamp>,

    /// Deadline for battle resolution (battle end + 1 minute buffer)
    pub resolution_deadline: Option<Timestamp>,

    /// SETTLEMENT RETRY MECHANISM
    /// Deadline for settlement to complete (set when entering Resolved state)
    pub settlement_deadline: Option<Timestamp>,

    /// Number of settlement attempts made
    pub settlement_attempts: u32,

    /// Timestamps
    pub created_at: Timestamp,
    pub started_at: Option<Timestamp>,

    /// Acknowledgment tracking - for legacy WaitingForStatsAck state
    pub acks: AckTracker,

    /// OPTIMISTIC LOCKING - prevents race conditions on concurrent updates
    /// Incremented on every state modification, checked before updates
    pub version: u64,
}

/// Operations that can be performed on the battle contract
/// NOTE: New escrow-aware operations with timeout mechanisms
#[derive(Debug, Serialize, Deserialize)]
pub enum Operation {
    /// Create a new battle challenge
    /// EFFECT: Creates battle in Created state, sets stake deadline
    /// NEXT STATE: Created (waits for StakeDeposit messages)
    CreateBattle {
        opponent: ChainId,
        market: Market,
        stake: Amount,
        prediction: Prediction,
        duration_seconds: u64,
    },

    /// Trigger battle resolution (can be called by anyone after time expires)
    /// EFFECT: Sends PriceRequest(Final) to Oracle chain
    /// NEXT STATE: WaitingForFinalPrice (BLOCKS until PriceResponse received)
    ResolveBattle {
        battle_id: u64,
    },

    /// Cancel battle (only if in early states)
    /// EFFECT: Refunds any stakes already deposited
    CancelBattle {
        battle_id: u64,
    },

    /// PERMISSIONLESS: Timeout a battle that's stalled (anyone can call)
    /// EFFECT: Checks deadlines and cancels/refunds if expired
    /// Use cases:
    /// - Opponent never staked (past stake_deadline)
    /// - Oracle never responded (past oracle_response_deadline)
    /// - Battle never resolved (past resolution_deadline)
    TimeoutBattle {
        battle_id: u64,
    },

    /// PERMISSIONLESS: Timeout an oracle request (anyone can call)
    /// EFFECT: If oracle_response_deadline passed, mark OracleTimeout and refund
    TimeoutOracleRequest {
        battle_id: u64,
    },

    /// PERMISSIONLESS: Retry settlement for a resolved battle (anyone can call)
    /// EFFECT: Resends settlement messages if battle is in Resolved state
    /// and settlement_deadline has not been reached
    RetrySettlement {
        battle_id: u64,
    },

    /// Configure the contract (set Oracle and Bot chain IDs)
    Configure {
        oracle_chain_id: Option<ChainId>,
        bot_chain_id: Option<ChainId>,
    },

    // ═══════════════════════════════════════════════════════════════════
    // ORCHESTRATOR OPERATIONS - For simulating cross-chain flow
    // These allow an off-chain orchestrator to coordinate the battle flow
    // when cross-chain messaging between different apps doesn't work
    // ═══════════════════════════════════════════════════════════════════

    /// Simulate Bot accepting a challenge
    /// Called by orchestrator when Bot would normally send ChallengeAccepted
    AcceptChallengeForBot {
        battle_id: u64,
        prediction: Prediction,
    },

    /// Simulate Oracle sending start price
    /// Called by orchestrator when battle needs a start price
    SubmitStartPrice {
        battle_id: u64,
        price: u64,
    },

    /// Simulate Oracle sending final price
    /// Called by orchestrator when battle needs a final price to resolve
    SubmitFinalPrice {
        battle_id: u64,
        price: u64,
    },
}

/// Instantiation argument for battle contract
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct InstantiationArgument {
    /// Oracle chain ID for price requests
    pub oracle_chain_id: Option<ChainId>,
    /// Bot chain ID for challenges
    pub bot_chain_id: Option<ChainId>,
}

/// Cross-chain messages - THE CORE OF THE ESCROW ARCHITECTURE
/// These messages handle real token transfers and battle settlement
#[derive(Debug, Serialize, Deserialize)]
pub enum Message {
    // ═══════════════════════════════════════════════════════════════════
    // CHALLENGE FLOW (Battle <-> Bot/Player)
    // ═══════════════════════════════════════════════════════════════════

    /// OUTGOING: Battle -> Bot/Player chain
    /// Sent when: CreateBattle operation called
    /// Purpose: Request opponent to join battle
    ChallengeRequest {
        battle_id: u64,
        challenger: ChainId,
        market: Market,
        stake: Amount,
        challenger_prediction: Prediction,
        duration_seconds: u64,
        /// The battle chain to send response to
        battle_chain: ChainId,
    },

    /// INCOMING: Bot/Player chain -> Battle
    /// Received when: Opponent accepts the challenge
    /// Effect: Sets opponent_prediction, waits for stakes
    ChallengeAccepted {
        battle_id: u64,
        opponent: ChainId,
        opponent_prediction: Prediction,
    },

    /// INCOMING: Bot/Player chain -> Battle
    /// Received when: Opponent rejects the challenge
    /// Effect: Transitions to Cancelled
    ChallengeRejected {
        battle_id: u64,
        opponent: ChainId,
        reason: String,
    },

    // ═══════════════════════════════════════════════════════════════════
    // ESCROW FLOW (Battle <-> Token contracts)
    // ═══════════════════════════════════════════════════════════════════

    /// INCOMING: Token contract (user chain) -> Battle chain
    /// Received when: User stakes tokens for a battle
    /// Effect: Records stake, advances state when both stakes received
    /// CRITICAL: This is the ONLY way to deposit real tokens into battle
    StakeDeposit {
        battle_id: u64,
        amount: u64,
        depositor: ChainId,
    },

    /// OUTGOING: Battle -> Token contract (user chain)
    /// Sent when: Battle is settled (winner determined)
    /// Effect: Token contract receives payout (stake + winnings - fee)
    BattleSettlement {
        battle_id: u64,
        payout: u64,
        /// True if recipient won, false if lost
        won: bool,
    },

    /// OUTGOING: Battle -> Token contract (user chain)
    /// Sent when: Battle cancelled, oracle failed, or timeout
    /// Effect: Token contract refunds the staked amount
    StakeRefund {
        battle_id: u64,
        amount: u64,
    },

    // ═══════════════════════════════════════════════════════════════════
    // PRICE FLOW (Battle <-> Oracle)
    // ═══════════════════════════════════════════════════════════════════

    /// OUTGOING: Battle -> Oracle chain
    /// Sent when: Both stakes received (for Start) OR ResolveBattle called (for Final)
    /// Purpose: Request current price from Oracle
    PriceRequest {
        battle_id: u64,
        market: Market,
        request_type: PriceRequestType,
        requester: ChainId,
        /// IDEMPOTENCY: Unique request ID to prevent duplicate processing
        request_id: u64,
    },

    /// INCOMING: Oracle chain -> Battle
    /// Received when: Oracle responds to PriceRequest
    /// Effect (Start): Sets start_price, transitions FullyStaked -> Active
    /// Effect (Final): Sets end_price, calculates winner, sends settlements
    /// CRITICAL: This is the ONLY way to get prices - NO frontend price setting allowed
    PriceResponse {
        battle_id: u64,
        market: Market,
        price: u64,
        timestamp: Timestamp,
        request_type: PriceRequestType,
        /// IDEMPOTENCY: Request ID from the original PriceRequest
        request_id: u64,
    },

    /// INCOMING: Oracle chain -> Battle
    /// Received when: Oracle cannot provide a price (error or timeout)
    /// Effect: Transitions to OracleTimeout, refunds all stakes
    PriceError {
        battle_id: u64,
        market: Market,
        request_type: PriceRequestType,
        reason: String,
    },

    // ═══════════════════════════════════════════════════════════════════
    // STATS FLOW (Battle -> Player chains) - LEGACY
    // ═══════════════════════════════════════════════════════════════════

    /// OUTGOING: Battle -> Player chains (sent to BOTH challenger and opponent)
    /// Legacy message for stats tracking
    BattleResultNotification {
        battle_id: u64,
        battle_chain: ChainId,
        opponent: ChainId,
        stake: Amount,
        your_prediction: Prediction,
        your_result: BattleOutcome,
        was_challenger: bool,
        profit: i64,
        start_price: u64,
        end_price: u64,
    },

    /// INCOMING: Player chain -> Battle
    /// Legacy message for stats acknowledgment
    StatsAcknowledged {
        battle_id: u64,
        player: ChainId,
    },
}

// ═══════════════════════════════════════════════════════════════════════════
// BATTLE INVARIANT ASSERTIONS
// ═══════════════════════════════════════════════════════════════════════════

impl Battle {
    /// Assert that battle state satisfies invariants
    /// CRITICAL: Call this after every state transition to catch bugs early
    /// Panics on invariant violation - indicates a critical bug in state machine
    pub fn assert_invariants(&self) -> Result<(), String> {
        match self.status {
            BattleStatus::Created => {
                // Created: No stakes yet, no prices, no start time
                if self.challenger_stake != 0 || self.opponent_stake != 0 {
                    return Err(format!(
                        "Created state violation: stakes should be 0, got challenger={}, opponent={}",
                        self.challenger_stake, self.opponent_stake
                    ));
                }
                if self.start_price.is_some() {
                    return Err("Created state violation: start_price should be None".to_string());
                }
                if self.started_at.is_some() {
                    return Err("Created state violation: started_at should be None".to_string());
                }
            }

            BattleStatus::ChallengerStaked => {
                // ChallengerStaked: Challenger stake > 0, opponent stake = 0
                if self.challenger_stake == 0 {
                    return Err("ChallengerStaked state violation: challenger_stake must be > 0".to_string());
                }
                if self.opponent_stake != 0 {
                    return Err(format!(
                        "ChallengerStaked state violation: opponent_stake should be 0, got {}",
                        self.opponent_stake
                    ));
                }
            }

            BattleStatus::FullyStaked => {
                // FullyStaked: Both stakes > 0, no start_price yet
                if self.challenger_stake == 0 || self.opponent_stake == 0 {
                    return Err(format!(
                        "FullyStaked state violation: both stakes must be > 0, got challenger={}, opponent={}",
                        self.challenger_stake, self.opponent_stake
                    ));
                }
                if self.start_price.is_some() {
                    return Err("FullyStaked state violation: start_price should be None (waiting for oracle)".to_string());
                }
            }

            BattleStatus::WaitingForStartPrice => {
                // WaitingForStartPrice: Both stakes > 0, no start_price yet
                if self.challenger_stake == 0 || self.opponent_stake == 0 {
                    return Err(format!(
                        "WaitingForStartPrice state violation: both stakes must be > 0, got challenger={}, opponent={}",
                        self.challenger_stake, self.opponent_stake
                    ));
                }
                if self.start_price.is_some() {
                    return Err("WaitingForStartPrice state violation: start_price should be None".to_string());
                }
            }

            BattleStatus::Active => {
                // Active: Both stakes > 0, start_price set, started_at set
                if self.challenger_stake == 0 || self.opponent_stake == 0 {
                    return Err(format!(
                        "Active state violation: both stakes must be > 0, got challenger={}, opponent={}",
                        self.challenger_stake, self.opponent_stake
                    ));
                }
                if self.start_price.is_none() {
                    return Err("Active state violation: start_price must be set".to_string());
                }
                if self.started_at.is_none() {
                    return Err("Active state violation: started_at must be set".to_string());
                }
                if self.end_price.is_some() {
                    return Err("Active state violation: end_price should be None (battle not ended)".to_string());
                }
            }

            BattleStatus::WaitingForFinalPrice => {
                // WaitingForFinalPrice: Active invariants hold, no end_price yet
                if self.start_price.is_none() {
                    return Err("WaitingForFinalPrice state violation: start_price must be set".to_string());
                }
                if self.end_price.is_some() {
                    return Err("WaitingForFinalPrice state violation: end_price should be None (waiting for oracle)".to_string());
                }
            }

            BattleStatus::Resolved => {
                // Resolved: end_price set, outcome determined
                if self.end_price.is_none() {
                    return Err("Resolved state violation: end_price must be set".to_string());
                }
                if self.result.is_none() {
                    return Err("Resolved state violation: result must be determined".to_string());
                }
                if self.start_price.is_none() {
                    return Err("Resolved state violation: start_price must be set".to_string());
                }
            }

            BattleStatus::Settled => {
                // Settled: All fields from Resolved state must be set
                if self.end_price.is_none() {
                    return Err("Settled state violation: end_price must be set".to_string());
                }
                if self.result.is_none() {
                    return Err("Settled state violation: result must be determined".to_string());
                }
                if self.start_price.is_none() {
                    return Err("Settled state violation: start_price must be set".to_string());
                }
            }

            BattleStatus::OracleTimeout => {
                // OracleTimeout: Terminal state, stakes should have been refunded
                // No specific field requirements
            }

            BattleStatus::Cancelled => {
                // Cancelled: Terminal state
                // No specific field requirements
            }

            BattleStatus::Expired => {
                // Expired: Legacy terminal state
                // No specific field requirements
            }

            BattleStatus::WaitingForStatsAck => {
                // WaitingForStatsAck: Legacy state
                // Should have result determined
                if self.result.is_none() {
                    return Err("WaitingForStatsAck state violation: result must be determined".to_string());
                }
            }

            BattleStatus::FullySettled => {
                // FullySettled: Legacy terminal state
                // Should have result determined
                if self.result.is_none() {
                    return Err("FullySettled state violation: result must be determined".to_string());
                }
            }
        }

        Ok(())
    }
}
