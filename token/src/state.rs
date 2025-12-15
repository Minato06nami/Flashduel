use linera_sdk::{
    linera_base_types::ChainId,
    views::{linera_views, MapView, RegisterView, RootView, SetView, ViewStorageContext},
};

use token::{LockInfo, TokenAccount, TokenError};

/// Token contract state
/// CRITICAL: This represents a user's token holdings on their own chain
/// User Token Sovereignty: Balance can only decrease via owner-signed operations/messages
#[derive(RootView)]
#[view(context = ViewStorageContext)]
pub struct TokenState {
    /// Available balance (not locked in escrow)
    pub balance: RegisterView<u64>,

    /// Locked tokens per battle (battle_id -> LockRecord)
    pub locked: MapView<u64, LockRecord>,

    /// Owner chain ID (set on instantiation) - Option because ChainId doesn't impl Default
    pub owner: RegisterView<Option<ChainId>>,

    /// Whether this account has been initialized
    pub initialized: RegisterView<bool>,

    /// Admin chain ID (authorized to mint tokens) - Option because ChainId doesn't impl Default
    pub admin: RegisterView<Option<ChainId>>,

    /// Known escrow chains authorized to send settlements
    /// SECURITY: Prevents arbitrary chains from crediting tokens via BattleSettlement
    pub known_escrow_chains: SetView<ChainId>,

    /// Processed nonces per sender chain (sender -> highest processed nonce)
    /// SECURITY: Prevents replay attacks by tracking message sequence numbers
    pub processed_nonces: MapView<ChainId, u64>,

    /// Next outgoing nonce for this chain's messages
    /// SECURITY: Ensures all outgoing messages have unique, monotonically increasing nonces
    pub next_outgoing_nonce: RegisterView<u64>,
}

/// Record of locked tokens for a battle
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct LockRecord {
    pub amount: u64,
    pub escrow_chain: ChainId,
    pub confirmed: bool,
}

impl TokenState {
    /// Get available balance
    pub fn available_balance(&self) -> u64 {
        self.balance.get().clone()
    }

    /// Get total locked amount
    pub async fn total_locked(&self) -> Result<u64, TokenError> {
        let mut total = 0u64;
        self.locked
            .for_each_index_value(|_, record| {
                total += record.amount;
                Ok(())
            })
            .await
            .map_err(|e| TokenError::Internal(e.to_string()))?;
        Ok(total)
    }

    /// Get account info for queries
    pub async fn get_account(&self) -> Result<TokenAccount, TokenError> {
        let owner = self
            .owner
            .get()
            .clone()
            .ok_or(TokenError::Internal("Owner not set".to_string()))?;
        Ok(TokenAccount {
            balance: self.available_balance(),
            total_locked: self.total_locked().await?,
            owner,
        })
    }

    /// Get lock info for a specific battle
    pub async fn get_lock(&self, battle_id: u64) -> Result<Option<LockInfo>, TokenError> {
        match self
            .locked
            .get(&battle_id)
            .await
            .map_err(|e| TokenError::Internal(e.to_string()))?
        {
            Some(record) => Ok(Some(LockInfo {
                battle_id,
                amount: record.amount,
                escrow_chain: record.escrow_chain,
            })),
            None => Ok(None),
        }
    }

    /// Validate and update nonce for a sender chain
    /// SECURITY: Prevents replay attacks by ensuring nonces are strictly increasing
    /// Returns error if nonce has already been processed or is not greater than last
    pub async fn validate_and_update_nonce(
        &mut self,
        sender: ChainId,
        nonce: u64,
    ) -> Result<(), TokenError> {
        let last_nonce = self
            .processed_nonces
            .get(&sender)
            .await
            .map_err(|e| TokenError::Internal(e.to_string()))?
            .unwrap_or(0);

        // Nonce must be strictly greater than last processed (monotonically increasing)
        if nonce <= last_nonce {
            return Err(TokenError::ReplayAttack {
                expected_nonce: last_nonce,
                received_nonce: nonce,
            });
        }

        // Update to new nonce
        self.processed_nonces
            .insert(&sender, nonce)
            .map_err(|e| TokenError::Internal(e.to_string()))?;

        Ok(())
    }

    /// Check if an escrow chain is in the whitelist
    pub async fn is_known_escrow(&self, escrow_chain: &ChainId) -> Result<bool, TokenError> {
        self.known_escrow_chains
            .contains(escrow_chain)
            .await
            .map_err(|e| TokenError::Internal(e.to_string()))
    }

    /// Add an escrow chain to the whitelist
    pub async fn register_escrow(&mut self, escrow_chain: ChainId) -> Result<(), TokenError> {
        self.known_escrow_chains
            .insert(&escrow_chain)
            .map_err(|e| TokenError::Internal(e.to_string()))?;
        Ok(())
    }

    /// Get next outgoing nonce and increment
    /// Returns a unique, monotonically increasing nonce for outgoing messages
    pub fn next_nonce(&mut self) -> u64 {
        let nonce = *self.next_outgoing_nonce.get();
        // Increment for next use (wrapping to handle u64::MAX edge case)
        self.next_outgoing_nonce.set(nonce.wrapping_add(1));
        nonce
    }

    /// Transfer tokens (decrease balance)
    /// CRITICAL: This is the only way to decrease available balance
    /// Called by: Operation::Transfer
    pub fn transfer_out(&mut self, amount: u64) -> Result<(), TokenError> {
        let balance = self.available_balance();
        if balance < amount {
            return Err(TokenError::InsufficientBalance {
                available: balance,
                requested: amount,
            });
        }
        // Use checked subtraction to prevent underflow (should never happen due to check above)
        let new_balance = balance
            .checked_sub(amount)
            .ok_or(TokenError::Overflow)?;
        self.balance.set(new_balance);
        Ok(())
    }

    /// Receive tokens (increase balance)
    /// Called by: Message::TokenReceive, Message::BattleSettlement
    pub fn receive(&mut self, amount: u64) -> Result<(), TokenError> {
        let balance = self.available_balance();
        // Use checked addition to prevent overflow
        let new_balance = balance.checked_add(amount).ok_or(TokenError::Overflow)?;
        self.balance.set(new_balance);
        Ok(())
    }

    /// Lock tokens for a battle
    /// CRITICAL: Tokens remain on this chain but are marked as locked
    /// They cannot be transferred until unlocked
    pub async fn lock_for_battle(
        &mut self,
        battle_id: u64,
        amount: u64,
        escrow_chain: ChainId,
    ) -> Result<(), TokenError> {
        // Check if already locked for this battle
        if self
            .locked
            .get(&battle_id)
            .await
            .map_err(|e| TokenError::Internal(e.to_string()))?
            .is_some()
        {
            return Err(TokenError::AlreadyLocked { battle_id });
        }

        // Check sufficient balance
        let balance = self.available_balance();
        if balance < amount {
            return Err(TokenError::InsufficientBalance {
                available: balance,
                requested: amount,
            });
        }

        // Move from balance to locked (use checked arithmetic)
        let new_balance = balance
            .checked_sub(amount)
            .ok_or(TokenError::Overflow)?;
        self.balance.set(new_balance);
        self.locked
            .insert(
                &battle_id,
                LockRecord {
                    amount,
                    escrow_chain,
                    confirmed: false,
                },
            )
            .map_err(|e| TokenError::Internal(e.to_string()))?;

        Ok(())
    }

    /// Mark lock as confirmed by escrow
    pub async fn confirm_lock(&mut self, battle_id: u64) -> Result<(), TokenError> {
        let record = self
            .locked
            .get(&battle_id)
            .await
            .map_err(|e| TokenError::Internal(e.to_string()))?
            .ok_or(TokenError::BattleNotFound { battle_id })?;

        self.locked
            .insert(
                &battle_id,
                LockRecord {
                    confirmed: true,
                    ..record
                },
            )
            .map_err(|e| TokenError::Internal(e.to_string()))?;

        Ok(())
    }

    /// Unlock tokens (return to balance)
    /// Called by: Message::StakeRefund, Operation::UnlockFromBattle (with escrow confirmation)
    pub async fn unlock(&mut self, battle_id: u64) -> Result<u64, TokenError> {
        let record = self
            .locked
            .get(&battle_id)
            .await
            .map_err(|e| TokenError::Internal(e.to_string()))?
            .ok_or(TokenError::BattleNotFound { battle_id })?;

        let amount = record.amount;

        // Remove lock and return to balance
        self.locked
            .remove(&battle_id)
            .map_err(|e| TokenError::Internal(e.to_string()))?;
        let balance = self.available_balance();
        // Use checked addition to prevent overflow
        let new_balance = balance.checked_add(amount).ok_or(TokenError::Overflow)?;
        self.balance.set(new_balance);

        Ok(amount)
    }

    /// Settle battle - clear lock and receive payout
    /// Called by: Message::BattleSettlement
    pub async fn settle_battle(&mut self, battle_id: u64, payout: u64) -> Result<(), TokenError> {
        // Remove the lock (tokens were already "sent" conceptually)
        self.locked
            .remove(&battle_id)
            .map_err(|e| TokenError::Internal(e.to_string()))?;

        // Receive payout (could be 0 if lost, or stake + winnings if won)
        if payout > 0 {
            self.receive(payout)?;
        }

        Ok(())
    }

    /// Mint tokens (for testing/demo)
    /// SECURITY: Should only be called after admin verification
    pub fn mint(&mut self, amount: u64) -> Result<(), TokenError> {
        let balance = self.available_balance();
        // Use checked addition to prevent overflow
        let new_balance = balance.checked_add(amount).ok_or(TokenError::Overflow)?;
        self.balance.set(new_balance);
        Ok(())
    }
}
