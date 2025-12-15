use async_graphql::{Enum, Request, Response, SimpleObject};
use linera_sdk::linera_base_types::{ChainId, ContractAbi, ServiceAbi, Timestamp};
use serde::{Deserialize, Serialize};

pub struct OracleAbi;

impl ContractAbi for OracleAbi {
    type Operation = Operation;
    type Response = OperationResult;
}

impl ServiceAbi for OracleAbi {
    type Query = Request;
    type QueryResponse = Response;
}

/// Result of oracle operations
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum OperationResult {
    Success,
    Error(OracleError),
}

/// Oracle errors - no panics, explicit error handling
#[derive(Debug, Clone, Serialize, Deserialize, thiserror::Error)]
pub enum OracleError {
    #[error("Unauthorized submitter: {submitter}")]
    UnauthorizedSubmitter { submitter: String },

    #[error("Not admin: only admin can perform this operation")]
    NotAdmin,

    #[error("Invalid price: {reason}")]
    InvalidPrice { reason: String },

    #[error("Stale timestamp: price is {age_seconds} seconds old, max allowed is {max_age_seconds}")]
    StaleTimestamp { age_seconds: u64, max_age_seconds: u64 },

    #[error("Excessive price deviation: {deviation_percent}% (max {max_deviation_percent}%)")]
    ExcessiveDeviation { deviation_percent: u32, max_deviation_percent: u32 },

    #[error("Price not available for market {market:?}")]
    NoPriceAvailable { market: Market },

    #[error("Submitter already exists")]
    SubmitterExists,

    #[error("Submitter not found")]
    SubmitterNotFound,

    #[error("Quorum not reached: need {min_quorum} submissions, got {current_count}")]
    QuorumNotReached { min_quorum: u32, current_count: u32 },

    #[error("Excessive deviation from TWAP: {deviation_percent}% (max {max_deviation_percent}%)")]
    ExcessiveDeviationFromTwap { deviation_percent: u32, max_deviation_percent: u32 },

    #[error("Duplicate request: request_id {request_id} already processed")]
    DuplicateRequest { request_id: u64 },

    #[error("Arithmetic overflow in calculation: {operation}")]
    ArithmeticOverflow { operation: String },

    #[error("Internal error: {0}")]
    Internal(String),
}

/// Market types - must match Battle contract's Market enum
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Enum)]
pub enum Market {
    BtcUsd,
    EthUsd,
    SolUsd,
}

/// Price request type - distinguishes start vs final price requests
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Enum)]
pub enum PriceRequestType {
    Start,
    Final,
}

/// Validated price feed data structure
#[derive(Debug, Clone, Serialize, Deserialize, SimpleObject)]
pub struct PriceFeed {
    pub market: Market,
    pub price: u64,            // Price in cents (e.g., 9743200 = $97,432.00)
    pub timestamp: Timestamp,
    pub source: String,        // Identifier of the submitter
    pub submitter: String,     // Chain ID of authorized submitter
}

/// Authorized submitter info
#[derive(Debug, Clone, Serialize, Deserialize, SimpleObject)]
pub struct SubmitterInfo {
    pub chain_id: ChainId,
    pub name: String,
    pub added_at: Timestamp,
    pub submission_count: u64,
}

/// Oracle configuration
#[derive(Debug, Clone, Serialize, Deserialize, SimpleObject)]
pub struct OracleConfig {
    /// Maximum age for a price to be considered valid (in seconds)
    pub max_price_age_seconds: u64,
    /// Maximum allowed price deviation per update (in percent)
    pub max_deviation_percent: u32,
    /// Minimum time between updates from same submitter (in seconds)
    pub min_update_interval_seconds: u64,
    /// Minimum number of submitters required for quorum (e.g., 2 of 3)
    pub min_quorum: u32,
    /// Time window for TWAP calculation (in seconds)
    pub twap_window_seconds: u64,
}

impl Default for OracleConfig {
    fn default() -> Self {
        Self {
            max_price_age_seconds: 300,        // 5 minutes
            max_deviation_percent: 10,         // 10% max deviation
            min_update_interval_seconds: 5,    // 5 seconds between updates
            min_quorum: 2,                     // Require 2 submitters for consensus
            twap_window_seconds: 3600,         // 1 hour TWAP window
        }
    }
}

/// Instantiation argument with admin chain
#[derive(Debug, Serialize, Deserialize)]
pub struct InstantiationArgument {
    /// Admin chain ID (can add/remove submitters)
    pub admin_chain: ChainId,
    /// Optional initial authorized submitters
    pub initial_submitters: Vec<ChainId>,
    /// Optional config overrides
    pub config: Option<OracleConfig>,
}

/// Operations on the Oracle contract
/// CRITICAL: SubmitPrice now requires authorization
#[derive(Debug, Serialize, Deserialize)]
pub enum Operation {
    /// Submit a new price - REQUIRES AUTHORIZED SUBMITTER
    /// Only authorized submitters can submit prices
    SubmitPrice {
        market: Market,
        price: u64,
        source: String,
    },

    /// Add an authorized submitter - ADMIN ONLY
    AddSubmitter {
        submitter: ChainId,
        name: String,
    },

    /// Remove an authorized submitter - ADMIN ONLY
    RemoveSubmitter {
        submitter: ChainId,
    },

    /// Update oracle config - ADMIN ONLY
    UpdateConfig {
        config: OracleConfig,
    },
}

/// Cross-chain messages - THE CORE OF ORACLE'S ROLE
/// Oracle MUST respond to PriceRequest with PriceResponse
/// This is the ONLY way Battle contract can get prices
#[derive(Debug, Serialize, Deserialize)]
pub enum Message {
    // ═══════════════════════════════════════════════════════════════════
    // INCOMING from Battle chain
    // ═══════════════════════════════════════════════════════════════════

    /// INCOMING: Battle chain -> Oracle
    /// Received when: Battle needs a price (after ChallengeAccepted or on resolution)
    /// Effect: Oracle reads current price and sends PriceResponse back
    /// CRITICAL: This is the ONLY way Battle can get prices
    PriceRequest {
        battle_id: u64,
        market: Market,
        request_type: PriceRequestType,
        requester: ChainId,
        request_id: u64,  // Unique request ID for idempotency
    },

    // ═══════════════════════════════════════════════════════════════════
    // OUTGOING to Battle chain (sent in response to PriceRequest)
    // ═══════════════════════════════════════════════════════════════════

    /// OUTGOING: Oracle -> Battle chain
    /// Sent when: Oracle receives PriceRequest and has valid price
    /// Purpose: Provide authoritative price to Battle contract
    /// CRITICAL: Battle CANNOT determine winner without this message
    PriceResponse {
        battle_id: u64,
        market: Market,
        price: u64,
        timestamp: Timestamp,
        request_type: PriceRequestType,
        request_id: u64,  // Echo request_id for correlation
    },

    /// OUTGOING: Oracle -> Battle chain
    /// Sent when: Oracle cannot provide a valid price
    /// Purpose: Allow Battle to handle oracle failure gracefully
    /// NOTE: Uses `reason: String` to match Battle contract's expected format
    PriceError {
        battle_id: u64,
        market: Market,
        request_type: PriceRequestType,
        reason: String, // Changed from OracleError to match Battle's expected format
        request_id: u64,  // Echo request_id for correlation
    },
}

/// Individual price submission for quorum consensus
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PriceSubmission {
    pub submitter: ChainId,
    pub price: u64,
    pub timestamp: Timestamp,
    pub source: String,
}
