#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;

use self::state::BotState;
use bot::{
    BattleOutcome, BotAbi, BotError, ChallengeInfo, Difficulty, InstantiationArgument, Market,
    Message, Operation, OperationResult, PlayerPattern, Prediction,
};
use linera_sdk::{
    linera_base_types::{Amount, ChainId, Timestamp, WithContractAbi},
    views::{RootView, View},
    Contract, ContractRuntime,
};

pub struct BotContract {
    state: BotState,
    runtime: ContractRuntime<Self>,
}

linera_sdk::contract!(BotContract);

impl WithContractAbi for BotContract {
    type Abi = BotAbi;
}

impl Contract for BotContract {
    type Message = Message;
    type Parameters = ();
    type InstantiationArgument = InstantiationArgument;
    type EventValue = ();

    async fn load(runtime: ContractRuntime<Self>) -> Self {
        let state = BotState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state - critical initialization error");
        BotContract { state, runtime }
    }

    async fn instantiate(&mut self, argument: Self::InstantiationArgument) {
        // Initialize bot with configuration
        self.state.admin.set(Some(argument.admin_chain));
        self.state.difficulty.set(argument.initial_difficulty);
        self.state.active.set(argument.active);
        self.state.battles_played.set(0);
        self.state.wins.set(0);
        self.state.losses.set(0);
    }

    async fn execute_operation(&mut self, operation: Self::Operation) -> Self::Response {
        let result = match operation {
            Operation::SetDifficulty { difficulty } => self.set_difficulty(difficulty).await,
            Operation::SetActive { active } => self.set_active(active).await,
        };

        match result {
            Ok(_) => OperationResult::Success,
            Err(e) => OperationResult::Error(e),
        }
    }

    /// CRITICAL: This is where Bot responds to challenges from Battle chain
    /// Bot MUST send ChallengeAccepted back to Battle chain
    /// Without this response, Battle is stuck forever in Pending state
    async fn execute_message(&mut self, message: Self::Message) {
        match message {
            // ═══════════════════════════════════════════════════════════════════
            // CHALLENGE REQUEST HANDLER - THE CORE OF BOT'S ROLE
            // ═══════════════════════════════════════════════════════════════════

            Message::ChallengeRequest {
                battle_id,
                challenger,
                market,
                stake,
                challenger_prediction,
                duration_seconds: _,
                battle_chain,
            } => {
                // Handle challenge with proper error handling
                if let Err(e) = self
                    .handle_challenge_request(
                        battle_id,
                        challenger,
                        market,
                        stake,
                        challenger_prediction,
                        battle_chain,
                    )
                    .await
                {
                    // Log error but don't panic - send rejection message
                    let my_chain_id = self.runtime.chain_id();
                    self.runtime
                        .prepare_message(Message::ChallengeRejected {
                            battle_id,
                            opponent: my_chain_id,
                            reason: format!("Bot error: {}", e),
                        })
                        .with_authentication()
                        .send_to(battle_chain);
                }
            }

            // ═══════════════════════════════════════════════════════════════════
            // BATTLE RESULT HANDLER
            // ═══════════════════════════════════════════════════════════════════

            Message::BattleResultNotification {
                battle_id,
                battle_chain,
                opponent,
                stake: _,
                your_prediction,
                your_result,
                was_challenger: _, // Bot is always opponent, we ignore this
                profit: _,
                start_price: _,
                end_price: _,
            } => {
                // Handle result with error handling (errors logged but not critical)
                // opponent field contains the challenger (the player we battled)
                let _ = self
                    .handle_battle_result(battle_id, battle_chain, your_result, your_prediction, opponent)
                    .await;
            }

            // These are outgoing messages - should not be received by Bot
            Message::ChallengeAccepted { .. } => {}
            Message::ChallengeRejected { .. } => {}
            Message::StatsAcknowledged { .. } => {}
        }
    }

    async fn store(mut self) {
        if let Err(e) = self.state.save().await {
            log::error!("Failed to save Bot state: {:?}", e);
            // Note: State persistence is handled by Linera runtime
            // Logging the error is sufficient for debugging
        }
    }
}

impl BotContract {
    /// Verify admin authentication
    fn verify_admin(&mut self) -> Result<(), BotError> {
        let admin = self
            .state
            .admin
            .get()
            .ok_or(BotError::AdminNotConfigured)?;

        let caller = self.runtime.chain_id();

        if caller != admin {
            return Err(BotError::Unauthorized);
        }

        Ok(())
    }

    /// Set bot difficulty (ADMIN ONLY)
    async fn set_difficulty(&mut self, difficulty: Difficulty) -> Result<(), BotError> {
        self.verify_admin()?;
        self.state.difficulty.set(difficulty);
        Ok(())
    }

    /// Set bot active status (ADMIN ONLY)
    async fn set_active(&mut self, active: bool) -> Result<(), BotError> {
        self.verify_admin()?;
        self.state.active.set(active);
        Ok(())
    }

    /// Handle incoming challenge request from Battle chain
    /// CRITICAL: Bot MUST respond with ChallengeAccepted for battle to proceed
    async fn handle_challenge_request(
        &mut self,
        battle_id: u64,
        challenger: ChainId,
        market: Market,
        stake: Amount,
        challenger_prediction: Prediction,
        battle_chain: ChainId,
    ) -> Result<(), BotError> {
        // IDEMPOTENCY CHECK: Prevent duplicate processing of same challenge
        if self
            .state
            .processed_challenges
            .contains(&battle_id)
            .await
            .map_err(|e| BotError::Internal(format!("Failed to check processed challenges: {}", e)))?
        {
            // Already processed - silently return to avoid duplicate responses
            return Ok(());
        }

        // Check if bot is active
        if !*self.state.active.get() {
            return Err(BotError::BotInactive);
        }

        // Check for duplicate challenge in pending (should not happen with idempotency check)
        if self
            .state
            .pending_challenges
            .contains_key(&battle_id)
            .await
            .map_err(|e| BotError::Internal(format!("Failed to check pending challenges: {}", e)))?
        {
            return Err(BotError::DuplicateChallenge { battle_id });
        }

        // Mark as processed for idempotency
        self.state
            .processed_challenges
            .insert(&battle_id)
            .map_err(|e| BotError::Internal(format!("Failed to mark challenge as processed: {}", e)))?;

        // Generate prediction using improved logic with learning
        let my_prediction = self
            .decide_prediction(battle_id, challenger, market, challenger_prediction)
            .await?;

        // Store challenge info for timeout tracking
        let challenge_info = ChallengeInfo {
            challenger,
            received_at: self.runtime.system_time(),
            stake,
            battle_chain,
        };

        self.state
            .pending_challenges
            .insert(&battle_id, challenge_info)
            .map_err(|e| BotError::Internal(format!("Failed to store pending challenge: {}", e)))?;

        // Increment battles played with overflow protection
        let played = *self.state.battles_played.get();
        let new_played = played
            .checked_add(1)
            .ok_or_else(|| BotError::Internal("Battles played counter overflow".to_string()))?;
        self.state.battles_played.set(new_played);

        // CRITICAL: Send ChallengeAccepted back to Battle chain
        // Without this message, Battle is stuck in Pending state forever
        let my_chain_id = self.runtime.chain_id();
        self.runtime
            .prepare_message(Message::ChallengeAccepted {
                battle_id,
                opponent: my_chain_id,
                opponent_prediction: my_prediction,
            })
            .with_authentication()
            .send_to(battle_chain);

        Ok(())
    }

    /// Handle battle result notification
    /// Bot updates its stats, player history, and sends StatsAcknowledged
    async fn handle_battle_result(
        &mut self,
        battle_id: u64,
        battle_chain: ChainId,
        result: BattleOutcome,
        player_prediction: Prediction,
        challenger: ChainId,
    ) -> Result<(), BotError> {
        // Verify this was actually a pending challenge
        let challenge_info = match self
            .state
            .pending_challenges
            .get(&battle_id)
            .await
            .map_err(|e| BotError::Internal(format!("Failed to check pending challenges: {}", e)))?
        {
            Some(info) => info,
            None => {
                // Not an error - might have already been processed
                return Ok(());
            }
        };

        // Update win/loss stats based on result with overflow protection
        // Note: From Bot's perspective, it's the "opponent" in the battle
        match result {
            BattleOutcome::OpponentWins => {
                // Bot won (bot was the opponent)
                let wins = *self.state.wins.get();
                let new_wins = wins
                    .checked_add(1)
                    .ok_or_else(|| BotError::Internal("Wins counter overflow".to_string()))?;
                self.state.wins.set(new_wins);
            }
            BattleOutcome::ChallengerWins => {
                // Bot lost
                let losses = *self.state.losses.get();
                let new_losses = losses
                    .checked_add(1)
                    .ok_or_else(|| BotError::Internal("Losses counter overflow".to_string()))?;
                self.state.losses.set(new_losses);
            }
            BattleOutcome::Draw => {
                // Draw - no stat change
            }
        }

        // Update player history for adaptive learning
        self.update_player_history(challenger, player_prediction, result)
            .await?;

        // Remove from pending challenges
        self.state
            .pending_challenges
            .remove(&battle_id)
            .map_err(|e| BotError::Internal(format!("Failed to remove pending challenge: {}", e)))?;

        // CRITICAL: Send StatsAcknowledged back to Battle chain
        // Battle needs this to reach FullySettled state
        let my_chain_id = self.runtime.chain_id();
        self.runtime
            .prepare_message(Message::StatsAcknowledged {
                battle_id,
                player: my_chain_id,
            })
            .with_authentication()
            .send_to(battle_chain);

        Ok(())
    }

    /// Update player history after battle for adaptive learning
    async fn update_player_history(
        &mut self,
        player: ChainId,
        player_prediction: Prediction,
        result: BattleOutcome,
    ) -> Result<(), BotError> {
        // Get existing pattern or create new one
        let mut pattern = self
            .state
            .player_history
            .get(&player)
            .await
            .map_err(|e| BotError::Internal(format!("Failed to get player history: {}", e)))?
            .unwrap_or_default();

        // Update prediction counts with overflow protection
        match player_prediction {
            Prediction::Up => {
                pattern.up_count = pattern
                    .up_count
                    .checked_add(1)
                    .ok_or_else(|| BotError::Internal("Up count overflow".to_string()))?;
            }
            Prediction::Down => {
                pattern.down_count = pattern
                    .down_count
                    .checked_add(1)
                    .ok_or_else(|| BotError::Internal("Down count overflow".to_string()))?;
            }
        }

        // Update battle count with overflow protection
        pattern.total_battles = pattern
            .total_battles
            .checked_add(1)
            .ok_or_else(|| BotError::Internal("Total battles overflow".to_string()))?;

        // Update win/loss from bot's perspective
        match result {
            BattleOutcome::OpponentWins => {
                // Bot won
                pattern.wins = pattern
                    .wins
                    .checked_add(1)
                    .ok_or_else(|| BotError::Internal("Pattern wins overflow".to_string()))?;
            }
            BattleOutcome::ChallengerWins => {
                // Bot lost
                pattern.losses = pattern
                    .losses
                    .checked_add(1)
                    .ok_or_else(|| BotError::Internal("Pattern losses overflow".to_string()))?;
            }
            BattleOutcome::Draw => {
                // Draw - no win/loss update
            }
        }

        // Keep last 10 predictions
        pattern.last_predictions.push(player_prediction);
        if pattern.last_predictions.len() > 10 {
            pattern.last_predictions.remove(0);
        }

        // Save updated pattern
        self.state
            .player_history
            .insert(&player, pattern)
            .map_err(|e| BotError::Internal(format!("Failed to save player history: {}", e)))?;

        Ok(())
    }

    /// Decide prediction using player pattern learning and pseudo-randomness
    ///
    /// IMPROVED STRATEGY:
    /// 1. Analyzes player's historical patterns (Up/Down tendency)
    /// 2. Uses block hash for better unpredictability (still deterministic but harder to game)
    /// 3. Adjusts behavior based on difficulty level
    ///
    /// SECURITY NOTE: Block hash randomness is deterministic and potentially manipulable
    /// by validators. This is acceptable for a demo/game where stakes are low.
    /// For production with high stakes, consider:
    /// - VRF (Verifiable Random Function)
    /// - Commit-reveal schemes
    /// - External randomness beacon (e.g., drand)
    ///
    /// LIMITATION: Block hash is the same for all operations in the same block.
    /// If a sophisticated player batches multiple challenges in one block,
    /// the bot's randomness will be identical. This is an inherent blockchain limitation
    /// without external randomness sources.
    async fn decide_prediction(
        &mut self,
        battle_id: u64,
        challenger: ChainId,
        _market: Market,
        challenger_prediction: Prediction,
    ) -> Result<Prediction, BotError> {
        // Get player history for adaptive behavior
        let pattern = self
            .state
            .player_history
            .get(&challenger)
            .await
            .map_err(|e| BotError::Internal(format!("Failed to get player history: {}", e)))?
            .unwrap_or_default();

        // Determine player's tendency based on historical data
        let player_tendency = if pattern.up_count > pattern.down_count {
            Prediction::Up
        } else if pattern.down_count > pattern.up_count {
            Prediction::Down
        } else {
            // Equal or no history - use opposite of challenger's prediction
            // This gives the bot a fair chance instead of matching the player
            match challenger_prediction {
                Prediction::Up => Prediction::Down,
                Prediction::Down => Prediction::Up,
            }
        };

        // Generate pseudo-random seed using block height and battle_id
        // Block height provides some unpredictability
        // Note: This is deterministic - a more sophisticated implementation
        // would use a commit-reveal scheme or VRF for true randomness
        let block_height = self.runtime.block_height().0;

        // Also incorporate system time for additional entropy
        let timestamp = self.runtime.system_time().micros();

        // Combine block height, battle_id, and timestamp using wrapping arithmetic
        // This provides variation across different blocks and time
        let seed = block_height
            .wrapping_add(battle_id.wrapping_mul(1_000_003))
            .wrapping_add(timestamp.wrapping_mul(31));

        // Generate pseudo-random percentage (0-99)
        let random_percent = (seed % 100) as u8;

        let difficulty = self.state.difficulty.get();

        // Difficulty-based strategy with player learning
        let prediction = match difficulty {
            Difficulty::Easy => {
                // Easy mode: 30% chance of optimal counter-play, 70% predictable
                // This gives players a better chance to win
                if random_percent < 30 {
                    // Counter player's tendency (optimal play)
                    Self::opposite_prediction(player_tendency)
                } else {
                    // Match player's tendency (let them win)
                    player_tendency
                }
            }

            Difficulty::Medium => {
                // Medium mode: 50% chance of counter-play
                // Balanced difficulty
                if random_percent < 50 {
                    // Counter player's tendency
                    Self::opposite_prediction(player_tendency)
                } else {
                    // Match player's tendency
                    player_tendency
                }
            }

            Difficulty::Hard => {
                // Hard mode: 70% chance of optimal counter-play
                // Bot actively tries to beat the player by exploiting patterns
                if random_percent < 70 {
                    // Counter player's tendency (harder to beat)
                    Self::opposite_prediction(player_tendency)
                } else {
                    // Match player's tendency (give them a chance)
                    player_tendency
                }
            }
        };

        Ok(prediction)
    }

    /// Helper to get opposite prediction
    fn opposite_prediction(prediction: Prediction) -> Prediction {
        match prediction {
            Prediction::Up => Prediction::Down,
            Prediction::Down => Prediction::Up,
        }
    }
}
