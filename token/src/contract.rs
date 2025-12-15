#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;

use self::state::TokenState;
use linera_sdk::{
    linera_base_types::WithContractAbi,
    views::{RootView, View},
    Contract, ContractRuntime,
};
use token::{InstantiationArgument, Message, Operation, OperationResult, TokenAbi, TokenError};

pub struct TokenContract {
    state: TokenState,
    runtime: ContractRuntime<Self>,
}

linera_sdk::contract!(TokenContract);

impl WithContractAbi for TokenContract {
    type Abi = TokenAbi;
}

impl Contract for TokenContract {
    type Message = Message;
    type Parameters = ();
    type InstantiationArgument = InstantiationArgument;
    type EventValue = ();

    async fn load(runtime: ContractRuntime<Self>) -> Self {
        let state = TokenState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state - critical initialization error");
        TokenContract { state, runtime }
    }

    async fn instantiate(&mut self, argument: Self::InstantiationArgument) {
        // Initialize token account with initial balance
        self.state.balance.set(argument.initial_balance);
        self.state.owner.set(Some(self.runtime.chain_id()));
        self.state.initialized.set(true);
    }

    async fn execute_operation(&mut self, operation: Self::Operation) -> Self::Response {
        // All operations on Token contract require chain owner authorization
        // This is enforced by the Linera runtime - only the chain owner can submit operations

        match operation {
            Operation::Transfer { to, amount } => {
                self.handle_transfer(to, amount).await
            }

            Operation::StakeForBattle {
                battle_id,
                amount,
                escrow_chain,
            } => {
                self.handle_stake_for_battle(battle_id, amount, escrow_chain)
                    .await
            }

            Operation::UnlockFromBattle { battle_id } => {
                self.handle_unlock(battle_id).await
            }

            Operation::Mint { amount } => {
                // SECURITY: Only allow minting if balance is currently 0
                // This prevents infinite token creation attacks
                // For production, this should require admin signature
                let current_balance = self.state.available_balance();
                if current_balance > 0 {
                    return OperationResult::Error(TokenError::InvalidAmount(
                        "Mint only allowed when balance is 0 (initial mint)".to_string(),
                    ));
                }
                match self.state.mint(amount) {
                    Ok(()) => OperationResult::Success,
                    Err(e) => OperationResult::Error(e),
                }
            }

            Operation::RegisterEscrow { escrow_chain } => {
                // Register an escrow chain as authorized to send settlements
                // SECURITY: Only chain owner can register escrow chains
                match self.state.register_escrow(escrow_chain).await {
                    Ok(()) => OperationResult::Success,
                    Err(e) => OperationResult::Error(e),
                }
            }
        }
    }

    /// Handle incoming cross-chain messages
    /// CRITICAL: Token balance increases/unlocks come from escrow messages
    /// SECURITY: All handlers verify message source to prevent forgery attacks
    async fn execute_message(&mut self, message: Self::Message) {
        // Get the chain that sent this message for source verification
        let message_source = match self.runtime.message_origin_chain_id() {
            Some(chain_id) => chain_id,
            None => {
                log::error!("Message received without source chain ID - rejecting");
                return;
            }
        };

        match message {
            // ═══════════════════════════════════════════════════════════════════
            // TOKEN RECEIVE - Cross-chain transfer
            // ═══════════════════════════════════════════════════════════════════

            Message::TokenReceive { nonce, amount, from } => {
                // SECURITY: Verify message came from the sender chain
                if message_source != from {
                    log::warn!(
                        "Rejected forged TokenReceive: claimed from {:?} but source {:?}",
                        from,
                        message_source
                    );
                    return;
                }
                // IDEMPOTENCY: Validate and update nonce
                if let Err(e) = self.state.validate_and_update_nonce(from, nonce).await {
                    log::warn!("Rejected TokenReceive with invalid nonce: {:?}", e);
                    return;
                }
                // Receive tokens from another chain
                if let Err(e) = self.state.receive(amount) {
                    log::error!("Failed to receive tokens: {:?}", e);
                }
            }

            // ═══════════════════════════════════════════════════════════════════
            // ESCROW CONFIRMATIONS
            // ═══════════════════════════════════════════════════════════════════

            Message::StakeConfirmed { nonce, battle_id } => {
                // SECURITY: Verify message came from the escrow chain where we sent the stake
                // Get the escrow chain from our lock info
                match self.state.get_lock(battle_id).await {
                    Ok(Some(lock_info)) => {
                        if message_source != lock_info.escrow_chain {
                            log::warn!(
                                "Rejected forged StakeConfirmed: expected {:?} but source {:?}",
                                lock_info.escrow_chain,
                                message_source
                            );
                            return;
                        }
                        // IDEMPOTENCY: Validate and update nonce
                        if let Err(e) = self.state.validate_and_update_nonce(message_source, nonce).await {
                            log::warn!("Rejected StakeConfirmed with invalid nonce: {:?}", e);
                            return;
                        }
                    }
                    Ok(None) => {
                        log::warn!(
                            "StakeConfirmed for unknown battle {}: ignoring",
                            battle_id
                        );
                        return;
                    }
                    Err(e) => {
                        log::error!("Failed to get lock for battle {}: {:?}", battle_id, e);
                        return;
                    }
                }

                // Escrow confirmed receipt of our stake
                if let Err(e) = self.state.confirm_lock(battle_id).await {
                    // Log error but don't panic - stake is still locked locally
                    log::error!("Failed to confirm lock for battle {}: {:?}", battle_id, e);
                }
            }

            Message::BattleSettlement {
                nonce,
                battle_id,
                payout,
                won: _,
            } => {
                // SECURITY: Verify message came from the escrow chain
                // Get the escrow chain from our lock info (if we have a stake)
                let verified_source = match self.state.get_lock(battle_id).await {
                    Ok(Some(lock_info)) => {
                        if message_source != lock_info.escrow_chain {
                            log::warn!(
                                "Rejected forged BattleSettlement: expected {:?} but source {:?}",
                                lock_info.escrow_chain,
                                message_source
                            );
                            return;
                        }
                        true
                    }
                    Ok(None) => {
                        // No lock found - check if sender is a known escrow chain
                        match self.state.is_known_escrow(&message_source).await {
                            Ok(true) => true,
                            Ok(false) => {
                                log::warn!(
                                    "Rejected BattleSettlement from unknown source {:?}",
                                    message_source
                                );
                                return;
                            }
                            Err(e) => {
                                log::error!("Failed to check escrow whitelist: {:?}", e);
                                return;
                            }
                        }
                    }
                    Err(e) => {
                        log::error!("Failed to get lock for battle {}: {:?}", battle_id, e);
                        return;
                    }
                };

                // IDEMPOTENCY: Validate and update nonce
                if verified_source {
                    if let Err(e) = self.state.validate_and_update_nonce(message_source, nonce).await {
                        log::warn!("Rejected BattleSettlement with invalid nonce: {:?}", e);
                        return;
                    }
                }

                // Battle is settled - receive payout and clear lock
                if let Err(e) = self.state.settle_battle(battle_id, payout).await {
                    log::error!(
                        "Failed to settle battle {} with payout {}: {:?}",
                        battle_id,
                        payout,
                        e
                    );
                }
            }

            Message::StakeRefund { nonce, battle_id, amount } => {
                // SECURITY: Verify message came from the escrow chain
                let verified_source = match self.state.get_lock(battle_id).await {
                    Ok(Some(lock_info)) => {
                        if message_source != lock_info.escrow_chain {
                            log::warn!(
                                "Rejected forged StakeRefund: expected {:?} but source {:?}",
                                lock_info.escrow_chain,
                                message_source
                            );
                            return;
                        }
                        true
                    }
                    Ok(None) => {
                        // No lock found - check if sender is a known escrow chain
                        match self.state.is_known_escrow(&message_source).await {
                            Ok(true) => true,
                            Ok(false) => {
                                log::warn!(
                                    "Rejected StakeRefund from unknown source {:?}",
                                    message_source
                                );
                                return;
                            }
                            Err(e) => {
                                log::error!("Failed to check escrow whitelist: {:?}", e);
                                return;
                            }
                        }
                    }
                    Err(e) => {
                        log::error!("Failed to get lock for battle {}: {:?}", battle_id, e);
                        return;
                    }
                };

                // IDEMPOTENCY: Validate and update nonce
                if verified_source {
                    if let Err(e) = self.state.validate_and_update_nonce(message_source, nonce).await {
                        log::warn!("Rejected StakeRefund with invalid nonce: {:?}", e);
                        return;
                    }
                }

                // Stake refund - unlock and return to balance
                match self.state.unlock(battle_id).await {
                    Ok(unlocked) => {
                        if unlocked != amount {
                            log::warn!(
                                "Refund amount mismatch: expected {}, got {}",
                                amount,
                                unlocked
                            );
                        }
                    }
                    Err(e) => {
                        log::error!("Failed to process refund for battle {}: {:?}", battle_id, e);
                        // If unlock fails (not found), just credit the refund directly
                        if let Err(e) = self.state.receive(amount) {
                            log::error!("Failed to credit refund: {:?}", e);
                        }
                    }
                }
            }

            // ═══════════════════════════════════════════════════════════════════
            // OUTGOING MESSAGES - Should not be received
            // ═══════════════════════════════════════════════════════════════════

            Message::StakeDeposit { .. } => {
                // This is an outgoing message - should not be received by token contract
            }
        }
    }

    async fn store(mut self) {
        if let Err(e) = self.state.save().await {
            log::error!("Failed to save Token state: {:?}", e);
            // Note: State persistence is handled by Linera runtime
            // Logging the error is sufficient for debugging
        }
    }
}

impl TokenContract {
    /// Handle token transfer to another chain
    /// EFFECT: Decreases local balance, sends TokenReceive to recipient
    async fn handle_transfer(
        &mut self,
        to: linera_sdk::linera_base_types::ChainId,
        amount: u64,
    ) -> OperationResult {
        // Validate amount
        if amount == 0 {
            return OperationResult::Error(TokenError::InvalidAmount(
                "Cannot transfer 0 tokens".to_string(),
            ));
        }

        // Decrease local balance
        if let Err(e) = self.state.transfer_out(amount) {
            return OperationResult::Error(e);
        }

        // Send tokens to recipient chain
        let from = self.runtime.chain_id();
        let nonce = self.state.next_nonce();
        self.runtime
            .prepare_message(Message::TokenReceive { nonce, amount, from })
            .with_authentication()
            .send_to(to);

        OperationResult::Success
    }

    /// Handle staking tokens for a battle
    /// EFFECT: Locks tokens locally, sends StakeDeposit to escrow
    async fn handle_stake_for_battle(
        &mut self,
        battle_id: u64,
        amount: u64,
        escrow_chain: linera_sdk::linera_base_types::ChainId,
    ) -> OperationResult {
        // Validate amount
        if amount == 0 {
            return OperationResult::Error(TokenError::InvalidAmount(
                "Cannot stake 0 tokens".to_string(),
            ));
        }

        // Lock tokens locally
        if let Err(e) = self
            .state
            .lock_for_battle(battle_id, amount, escrow_chain)
            .await
        {
            return OperationResult::Error(e);
        }

        // Send stake deposit to escrow chain
        let depositor = self.runtime.chain_id();
        self.runtime
            .prepare_message(Message::StakeDeposit {
                battle_id,
                amount,
                depositor,
            })
            .with_authentication()
            .send_to(escrow_chain);

        OperationResult::Success
    }

    /// Handle unlocking tokens from a battle (manual unlock)
    /// NOTE: This should only be used for cancelled battles
    /// Normal settlements come via BattleSettlement message
    async fn handle_unlock(&mut self, battle_id: u64) -> OperationResult {
        match self.state.unlock(battle_id).await {
            Ok(_) => OperationResult::Success,
            Err(e) => OperationResult::Error(e),
        }
    }
}
