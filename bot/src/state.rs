use linera_sdk::{
    linera_base_types::ChainId,
    views::{linera_views, MapView, RegisterView, RootView, SetView, ViewStorageContext},
};

use bot::{ChallengeInfo, Difficulty, PlayerPattern};

#[derive(RootView)]
#[view(context = ViewStorageContext)]
pub struct BotState {
    /// Admin chain that can configure the bot
    pub admin: RegisterView<Option<ChainId>>,

    /// Bot difficulty level
    pub difficulty: RegisterView<Difficulty>,

    /// Whether bot is active and accepting challenges
    pub active: RegisterView<bool>,

    /// Total battles played
    pub battles_played: RegisterView<u64>,

    /// Wins
    pub wins: RegisterView<u64>,

    /// Losses
    pub losses: RegisterView<u64>,

    /// Player behavior tracking - learn from player patterns
    /// Maps ChainId -> PlayerPattern for adaptive bot behavior
    pub player_history: MapView<ChainId, PlayerPattern>,

    /// Pending challenges with full information for timeout handling
    /// Maps battle_id -> ChallengeInfo
    pub pending_challenges: MapView<u64, ChallengeInfo>,

    /// Processed challenges for idempotency protection
    /// Prevents duplicate processing of the same challenge
    /// SetView provides O(1) contains() check
    pub processed_challenges: SetView<u64>,
}
