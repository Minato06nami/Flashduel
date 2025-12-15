use async_graphql::{Request, Response, SimpleObject};
use linera_sdk::linera_base_types::{ChainId, ContractAbi, ServiceAbi};
use serde::{Deserialize, Serialize};

/// Token contract ABI - Fungible token with cross-chain escrow support
pub struct TokenAbi;

impl ContractAbi for TokenAbi {
    type Operation = Operation;
    type Response = OperationResult;
}

impl ServiceAbi for TokenAbi {
    type Query = Request;
    type QueryResponse = Response;
}

/// Result of token operations
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum OperationResult {
    Success,
    Error(TokenError),
}

/// Token errors - no panics, explicit error handling
#[derive(Debug, Clone, Serialize, Deserialize, thiserror::Error)]
pub enum TokenError {
    #[error("Insufficient balance: available {available}, requested {requested}")]
    InsufficientBalance { available: u64, requested: u64 },

    #[error("Tokens locked for battle {battle_id}, cannot transfer")]
    TokensLocked { battle_id: u64 },

    #[error("Battle {battle_id} not found in locked tokens")]
    BattleNotFound { battle_id: u64 },

    #[error("Unauthorized: expected {expected}, got {actual}")]
    Unauthorized { expected: String, actual: String },

    #[error("Invalid amount: {0}")]
    InvalidAmount(String),

    #[error("Already locked for battle {battle_id}")]
    AlreadyLocked { battle_id: u64 },

    #[error("Internal error: {0}")]
    Internal(String),

    #[error("Integer overflow detected in arithmetic operation")]
    Overflow,

    #[error("Unknown escrow chain: settlement rejected from unauthorized source")]
    UnknownEscrow,

    #[error("Replay attack detected: expected nonce > {expected_nonce}, received {received_nonce}")]
    ReplayAttack {
        expected_nonce: u64,
        received_nonce: u64,
    },

    #[error("Not authorized: admin-only operation")]
    NotAdmin,
}

/// Token account info for GraphQL queries
#[derive(Debug, Clone, Serialize, Deserialize, SimpleObject)]
pub struct TokenAccount {
    /// Available balance (not locked)
    pub balance: u64,
    /// Total locked in escrow
    pub total_locked: u64,
    /// Owner chain ID
    pub owner: ChainId,
}

/// Lock info for a battle
#[derive(Debug, Clone, Serialize, Deserialize, SimpleObject)]
pub struct LockInfo {
    pub battle_id: u64,
    pub amount: u64,
    pub escrow_chain: ChainId,
}

/// Instantiation argument
#[derive(Debug, Serialize, Deserialize)]
pub struct InstantiationArgument {
    /// Initial token balance for this account
    pub initial_balance: u64,
}

/// Operations on the Token contract
/// CRITICAL: All balance-decreasing operations require chain owner authorization
#[derive(Debug, Serialize, Deserialize)]
pub enum Operation {
    /// Transfer tokens to another chain
    /// REQUIRES: Chain owner authorization
    /// EFFECT: Decreases balance, sends TokenReceive message to recipient
    Transfer { to: ChainId, amount: u64 },

    /// Lock tokens for a battle (stake)
    /// REQUIRES: Chain owner authorization
    /// EFFECT: Moves tokens from balance to locked, sends StakeDeposit to escrow
    StakeForBattle {
        battle_id: u64,
        amount: u64,
        escrow_chain: ChainId,
    },

    /// Unlock tokens from a cancelled battle
    /// REQUIRES: Chain owner authorization OR escrow confirmation message
    /// EFFECT: Moves tokens from locked back to balance
    UnlockFromBattle { battle_id: u64 },

    /// Mint tokens (admin only - for testing)
    /// REQUIRES: Admin authorization (instantiation owner)
    Mint { amount: u64 },

    /// Register an escrow chain as authorized
    /// REQUIRES: Chain owner authorization
    /// EFFECT: Adds escrow chain to whitelist for settlement verification
    RegisterEscrow { escrow_chain: ChainId },
}

/// Cross-chain messages
#[derive(Debug, Serialize, Deserialize)]
pub enum Message {
    // ═══════════════════════════════════════════════════════════════════
    // INCOMING: Tokens received from another chain
    // ═══════════════════════════════════════════════════════════════════

    /// Receive tokens from another chain
    /// EFFECT: Increases balance
    TokenReceive {
        nonce: u64,
        amount: u64,
        from: ChainId,
    },

    // ═══════════════════════════════════════════════════════════════════
    // INCOMING: From Escrow chain
    // ═══════════════════════════════════════════════════════════════════

    /// Escrow confirms stake was received
    /// EFFECT: Updates lock status to confirmed
    StakeConfirmed { nonce: u64, battle_id: u64 },

    /// Battle settlement - receive payout
    /// EFFECT: Increases balance by payout, clears lock for battle
    BattleSettlement {
        nonce: u64,
        battle_id: u64,
        payout: u64,
        /// True if we won, false if we lost (payout = 0)
        won: bool,
    },

    /// Stake refund (battle cancelled or timeout)
    /// EFFECT: Unlocks tokens, moves back to balance
    StakeRefund {
        nonce: u64,
        battle_id: u64,
        amount: u64,
    },

    // ═══════════════════════════════════════════════════════════════════
    // OUTGOING: To Escrow chain
    // ═══════════════════════════════════════════════════════════════════

    /// Deposit stake to escrow
    /// Sent when: User calls StakeForBattle
    StakeDeposit {
        battle_id: u64,
        amount: u64,
        depositor: ChainId,
    },
}
