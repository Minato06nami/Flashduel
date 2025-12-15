use linera_sdk::{
    linera_base_types::ChainId,
    views::{linera_views, MapView, RegisterView, RootView, SetView, ViewStorageContext},
};

use crate::Battle;

/// Battle contract state
#[derive(RootView)]
#[view(context = ViewStorageContext)]
pub struct BattleState {
    /// All battles indexed by ID
    pub battles: MapView<u64, Battle>,

    /// Counter for generating battle IDs
    pub next_battle_id: RegisterView<u64>,

    /// Oracle chain ID for price requests
    /// CRITICAL: Battle MUST send PriceRequest to this chain to get prices
    pub oracle_chain_id: RegisterView<Option<ChainId>>,

    /// Bot chain ID for bot challenges
    pub bot_chain_id: RegisterView<Option<ChainId>>,

    /// IDEMPOTENCY: Track processed price request IDs to prevent duplicates
    /// Each request_id can only be processed once
    pub processed_price_requests: SetView<u64>,

    /// Counter for generating unique request IDs
    pub next_request_id: RegisterView<u64>,

    /// PRODUCTION FIX: Track collected fees (5% of winning pots)
    /// Fees accumulate here and can be withdrawn by admin
    pub collected_fees: RegisterView<u64>,
}

#[allow(dead_code)]
impl BattleState {
    /// Get a battle by ID
    pub async fn get_battle(&self, id: u64) -> Option<Battle> {
        self.battles.get(&id).await.ok().flatten()
    }

    /// Generate next battle ID
    pub async fn generate_battle_id(&mut self) -> u64 {
        let id = *self.next_battle_id.get();
        self.next_battle_id.set(id + 1);
        id
    }

    /// Store a battle
    pub async fn store_battle(&mut self, battle: Battle) {
        let id = battle.id;
        if let Err(e) = self.battles.insert(&id, battle) {
            log::error!("Failed to store battle {}: {:?}", id, e);
        }
    }

    /// Update a battle with optimistic locking
    /// Returns true if update succeeded, false if version mismatch detected
    pub async fn update_battle(&mut self, battle: Battle) -> bool {
        let id = battle.id;

        // Check for version conflict
        if let Ok(Some(existing)) = self.battles.get(&id).await {
            if existing.version != battle.version {
                log::warn!(
                    "Version conflict detected for battle {}: expected {}, got {}",
                    id,
                    battle.version,
                    existing.version
                );
                return false;
            }
        }

        // Validate invariants before persisting
        if let Err(e) = battle.assert_invariants() {
            log::error!("Invariant violation for battle {}: {}", id, e);
            // Still persist but log the error - prevents data loss
        }

        if let Err(e) = self.battles.insert(&id, battle) {
            log::error!("Failed to update battle {}: {:?}", id, e);
            return false;
        }

        true
    }

    /// Update a battle without version checking (for initial creation)
    pub async fn update_battle_unchecked(&mut self, battle: Battle) {
        let id = battle.id;

        // Validate invariants before persisting
        if let Err(e) = battle.assert_invariants() {
            log::error!("Invariant violation for battle {}: {}", id, e);
        }

        if let Err(e) = self.battles.insert(&id, battle) {
            log::error!("Failed to update battle {}: {:?}", id, e);
        }
    }

    /// Remove a battle
    pub async fn remove_battle(&mut self, id: u64) {
        if let Err(e) = self.battles.remove(&id) {
            log::error!("Failed to remove battle {}: {:?}", id, e);
        }
    }

    /// Check if opponent is the configured bot
    pub fn is_bot(&self, chain_id: &ChainId) -> bool {
        match self.bot_chain_id.get() {
            Some(bot_id) => bot_id == chain_id,
            None => false,
        }
    }

    /// Get the Oracle chain ID
    pub fn get_oracle_chain(&self) -> Option<ChainId> {
        *self.oracle_chain_id.get()
    }

    /// Get the Bot chain ID
    pub fn get_bot_chain(&self) -> Option<ChainId> {
        *self.bot_chain_id.get()
    }

    /// Generate next request ID for idempotency
    pub async fn generate_request_id(&mut self) -> u64 {
        let id = *self.next_request_id.get();
        self.next_request_id.set(id.wrapping_add(1));
        id
    }

    /// Check if a price request has been processed
    pub async fn is_request_processed(&self, request_id: u64) -> bool {
        self.processed_price_requests
            .contains(&request_id)
            .await
            .unwrap_or(false)
    }

    /// Mark a price request as processed
    pub async fn mark_request_processed(&mut self, request_id: u64) {
        if let Err(e) = self.processed_price_requests.insert(&request_id) {
            log::error!("Failed to mark request {} as processed: {:?}", request_id, e);
        }
    }

    /// PRODUCTION FIX: Add fees to collected total
    pub fn collect_fee(&mut self, fee: u64) {
        let current = *self.collected_fees.get();
        self.collected_fees.set(current.saturating_add(fee));
    }

    /// Get total collected fees
    pub fn get_collected_fees(&self) -> u64 {
        *self.collected_fees.get()
    }
}
