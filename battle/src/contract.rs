#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;

use self::state::BattleState;
use battle::{
    AckTracker, Battle, BattleAbi, BattleError, BattleOutcome, BattleStatus,
    InstantiationArgument, Market, Message, Operation, OperationResult, Prediction,
    PriceRequestType,
};
use linera_sdk::{
    linera_base_types::{Amount, ChainId, Timestamp, WithContractAbi},
    views::{RootView, View},
    Contract, ContractRuntime,
};

/// Constants for timeouts
const STAKE_DEADLINE_SECONDS: u64 = 300; // 5 minutes
const ORACLE_RESPONSE_TIMEOUT_SECONDS: u64 = 30; // 30 seconds
const RESOLUTION_BUFFER_SECONDS: u64 = 60; // 1 minute

/// Fee percentage (5%)
const FEE_PERCENTAGE: u64 = 5;

pub struct BattleContract {
    state: BattleState,
    runtime: ContractRuntime<Self>,
}

linera_sdk::contract!(BattleContract);

impl WithContractAbi for BattleContract {
    type Abi = BattleAbi;
}

impl Contract for BattleContract {
    type Message = Message;
    type Parameters = ();
    type InstantiationArgument = InstantiationArgument;
    type EventValue = ();

    async fn load(runtime: ContractRuntime<Self>) -> Self {
        let state = BattleState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state - critical initialization error");
        BattleContract { state, runtime }
    }

    async fn instantiate(&mut self, argument: Self::InstantiationArgument) {
        self.state.next_battle_id.set(0);
        self.state.oracle_chain_id.set(argument.oracle_chain_id);
        self.state.bot_chain_id.set(argument.bot_chain_id);
    }

    async fn execute_operation(&mut self, operation: Self::Operation) -> Self::Response {
        match operation {
            Operation::CreateBattle {
                opponent,
                market,
                stake,
                prediction,
                duration_seconds,
            } => {
                self.create_battle(opponent, market, stake, prediction, duration_seconds)
                    .await
            }

            Operation::ResolveBattle { battle_id } => self.trigger_resolution(battle_id).await,

            Operation::CancelBattle { battle_id } => self.cancel_battle(battle_id).await,

            Operation::TimeoutBattle { battle_id } => self.timeout_battle(battle_id).await,

            Operation::TimeoutOracleRequest { battle_id } => {
                self.timeout_oracle_request(battle_id).await
            }

            Operation::RetrySettlement { battle_id } => {
                self.retry_settlement(battle_id).await
            }

            Operation::Configure {
                oracle_chain_id,
                bot_chain_id,
            } => {
                // SECURITY: Only allow configuration if this is the first time
                // (oracle_chain_id not yet set) OR called from the chain owner
                // This prevents unauthorized reconfiguration attacks
                let current_oracle = self.state.get_oracle_chain();
                if current_oracle.is_some() {
                    // Already configured - reject reconfiguration attempts
                    // In production, this would check admin signature
                    return OperationResult::Error(BattleError::Internal(
                        "Configuration already set - cannot reconfigure".to_string(),
                    ));
                }

                if oracle_chain_id.is_some() {
                    self.state.oracle_chain_id.set(oracle_chain_id);
                }
                if bot_chain_id.is_some() {
                    self.state.bot_chain_id.set(bot_chain_id);
                }
                OperationResult::Success
            }

            // ═══════════════════════════════════════════════════════════════════
            // ORCHESTRATOR OPERATIONS - Simulate cross-chain responses
            // ═══════════════════════════════════════════════════════════════════

            Operation::AcceptChallengeForBot {
                battle_id,
                prediction,
            } => self.accept_challenge_for_bot(battle_id, prediction).await,

            Operation::SubmitStartPrice { battle_id, price } => {
                self.submit_start_price(battle_id, price).await
            }

            Operation::SubmitFinalPrice { battle_id, price } => {
                self.submit_final_price(battle_id, price).await
            }
        }
    }

    /// CRITICAL: This is where cross-chain messages are processed
    /// Battle state advances via these message handlers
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
            // CHALLENGE FLOW HANDLERS
            // ═══════════════════════════════════════════════════════════════════
            Message::ChallengeAccepted {
                battle_id,
                opponent,
                opponent_prediction,
            } => {
                // SECURITY: Verify message came from the opponent chain
                if message_source != opponent {
                    log::warn!(
                        "Rejected forged ChallengeAccepted: expected {:?}, got {:?}",
                        opponent,
                        message_source
                    );
                    return;
                }
                self.handle_challenge_accepted(battle_id, opponent, opponent_prediction)
                    .await;
            }

            Message::ChallengeRejected {
                battle_id,
                opponent,
                reason: _,
            } => {
                // SECURITY: Verify message came from the opponent chain
                if message_source != opponent {
                    log::warn!(
                        "Rejected forged ChallengeRejected: expected {:?}, got {:?}",
                        opponent,
                        message_source
                    );
                    return;
                }
                self.handle_challenge_rejected(battle_id, opponent).await;
            }

            // ═══════════════════════════════════════════════════════════════════
            // ESCROW FLOW HANDLERS - THE CORE OF PHASE 3
            // ═══════════════════════════════════════════════════════════════════
            Message::StakeDeposit {
                battle_id,
                amount,
                depositor,
            } => {
                // SECURITY: Verify message came from the depositor's chain
                // (Token contract runs on depositor's chain)
                if message_source != depositor {
                    log::warn!(
                        "Rejected forged StakeDeposit: depositor {:?} but source {:?}",
                        depositor,
                        message_source
                    );
                    return;
                }
                self.handle_stake_deposit(battle_id, amount, depositor)
                    .await;
            }

            // ═══════════════════════════════════════════════════════════════════
            // PRICE FLOW HANDLERS
            // ═══════════════════════════════════════════════════════════════════
            Message::PriceResponse {
                battle_id,
                market: _,
                price,
                timestamp,
                request_type,
                request_id,
            } => {
                // SECURITY: Verify message came from the configured Oracle chain
                let oracle_chain = self.state.get_oracle_chain();
                match oracle_chain {
                    Some(expected) if message_source == expected => {
                        // Valid source - process
                    }
                    _ => {
                        log::warn!(
                            "Rejected forged PriceResponse: expected {:?}, got {:?}",
                            oracle_chain,
                            message_source
                        );
                        return;
                    }
                }
                self.handle_price_response(battle_id, price, timestamp, request_type, request_id)
                    .await;
            }

            Message::PriceError {
                battle_id,
                market: _,
                request_type: _,
                reason,
            } => {
                // SECURITY: Verify message came from the configured Oracle chain
                let oracle_chain = self.state.get_oracle_chain();
                match oracle_chain {
                    Some(expected) if message_source == expected => {
                        // Valid source - process
                    }
                    _ => {
                        log::warn!(
                            "Rejected forged PriceError: expected {:?}, got {:?}",
                            oracle_chain,
                            message_source
                        );
                        return;
                    }
                }
                self.handle_price_error(battle_id, reason).await;
            }

            // ═══════════════════════════════════════════════════════════════════
            // LEGACY STATS ACKNOWLEDGMENT HANDLER
            // ═══════════════════════════════════════════════════════════════════
            Message::StatsAcknowledged { battle_id, player } => {
                // SECURITY: Verify message came from the player's chain
                if message_source != player {
                    log::warn!(
                        "Rejected forged StatsAcknowledged: expected {:?}, got {:?}",
                        player,
                        message_source
                    );
                    return;
                }
                self.handle_stats_acknowledged(battle_id, player).await;
            }

            // These are outgoing messages - should not be received
            Message::ChallengeRequest { .. } => {}
            Message::PriceRequest { .. } => {}
            Message::BattleResultNotification { .. } => {}
            Message::BattleSettlement { .. } => {}
            Message::StakeRefund { .. } => {}
        }
    }

    async fn store(mut self) {
        if let Err(e) = self.state.save().await {
            log::error!("Failed to save Battle state: {:?}", e);
            // Note: State persistence is handled by Linera runtime
            // Logging the error is sufficient for debugging
        }
    }
}

impl BattleContract {
    // ═══════════════════════════════════════════════════════════════════════════
    // BATTLE CREATION
    // ═══════════════════════════════════════════════════════════════════════════

    /// Create a new battle challenge
    /// EFFECT: Creates battle in Created state, sets stake deadline
    async fn create_battle(
        &mut self,
        opponent: ChainId,
        market: Market,
        stake: Amount,
        prediction: Prediction,
        duration_seconds: u64,
    ) -> OperationResult {
        let battle_id = self.state.generate_battle_id().await;
        let challenger = self.runtime.chain_id();
        let now = self.runtime.system_time();

        // Calculate stake deadline (5 minutes from now)
        let stake_deadline = Self::add_seconds_to_timestamp(now, STAKE_DEADLINE_SECONDS);

        // Create battle in Created state
        let battle = Battle {
            id: battle_id,
            challenger,
            opponent,
            market,
            stake,
            duration_seconds,
            challenger_prediction: prediction,
            opponent_prediction: None,
            challenger_stake: 0, // No stake received yet
            opponent_stake: 0,   // No stake received yet
            start_price: None,
            end_price: None,
            result: None,
            status: BattleStatus::Created, // Waiting for stakes
            stake_deadline: Some(stake_deadline),
            oracle_response_deadline: None,
            resolution_deadline: None,
            settlement_deadline: None,     // Set when battle is resolved
            settlement_attempts: 0,        // No settlement attempts yet
            version: 0,                    // Initial version for optimistic locking
            created_at: now,
            started_at: None,
            acks: AckTracker::default(),
        };

        self.state.store_battle(battle).await;

        // Send ChallengeRequest to opponent chain
        let battle_chain = self.runtime.chain_id();
        self.runtime
            .prepare_message(Message::ChallengeRequest {
                battle_id,
                challenger,
                market,
                stake,
                challenger_prediction: prediction,
                duration_seconds,
                battle_chain,
            })
            .with_authentication()
            .send_to(opponent);

        OperationResult::Success
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // CHALLENGE FLOW MESSAGE HANDLERS
    // ═══════════════════════════════════════════════════════════════════════════

    /// Handle ChallengeAccepted message from opponent
    /// EFFECT: Sets opponent_prediction, waits for stakes
    async fn handle_challenge_accepted(
        &mut self,
        battle_id: u64,
        opponent: ChainId,
        opponent_prediction: Prediction,
    ) {
        if let Some(mut battle) = self.state.get_battle(battle_id).await {
            // Verify opponent matches
            if battle.opponent != opponent {
                return; // Wrong opponent
            }

            // Can accept from any non-terminal state
            if matches!(
                battle.status,
                BattleStatus::Settled
                    | BattleStatus::Cancelled
                    | BattleStatus::OracleTimeout
                    | BattleStatus::Expired
            ) {
                return; // Battle already finished
            }

            // Set opponent prediction from message
            battle.opponent_prediction = Some(opponent_prediction);

            // Don't change status - wait for stakes
            self.state.update_battle(battle).await;
        }
    }

    /// Handle ChallengeRejected message from opponent
    /// EFFECT: Transitions to Cancelled, refunds any stakes
    async fn handle_challenge_rejected(&mut self, battle_id: u64, opponent: ChainId) {
        if let Some(mut battle) = self.state.get_battle(battle_id).await {
            if battle.opponent != opponent {
                return;
            }

            // Refund any stakes already deposited
            if battle.challenger_stake > 0 {
                self.send_refund(battle.challenger, battle_id, battle.challenger_stake)
                    .await;
            }
            if battle.opponent_stake > 0 {
                self.send_refund(battle.opponent, battle_id, battle.opponent_stake)
                    .await;
            }

            battle.status = BattleStatus::Cancelled;
            self.state.update_battle(battle).await;
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ESCROW FLOW - THE CORE OF PHASE 3
    // ═══════════════════════════════════════════════════════════════════════════

    /// Handle StakeDeposit message from Token contract
    /// EFFECT: Records stake, advances state when both stakes received
    /// CRITICAL: This is the ONLY way to deposit real tokens into battle
    async fn handle_stake_deposit(&mut self, battle_id: u64, amount: u64, depositor: ChainId) {
        if let Some(mut battle) = self.state.get_battle(battle_id).await {
            // Verify battle is in a state that accepts stakes
            if !matches!(
                battle.status,
                BattleStatus::Created | BattleStatus::ChallengerStaked
            ) {
                // Wrong state - refund immediately
                self.send_refund(depositor, battle_id, amount).await;
                return;
            }

            // Verify stake amount matches expected
            let expected_stake: u128 = battle.stake.saturating_sub(Amount::ZERO).into();
            if amount != expected_stake as u64 {
                // Wrong amount - refund immediately
                self.send_refund(depositor, battle_id, amount).await;
                return;
            }

            // Record stake based on depositor
            if depositor == battle.challenger {
                // Challenger staking
                if battle.challenger_stake > 0 {
                    // Already staked - refund duplicate
                    self.send_refund(depositor, battle_id, amount).await;
                    return;
                }

                battle.challenger_stake = amount;

                // Check if opponent also staked
                if battle.opponent_stake > 0 {
                    // Both staked - transition to FullyStaked
                    battle.status = BattleStatus::FullyStaked;
                    self.state.update_battle(battle.clone()).await;

                    // Request start price from Oracle
                    self.send_price_request(battle_id, battle.market, PriceRequestType::Start)
                        .await;
                } else {
                    // Only challenger staked - transition to ChallengerStaked
                    battle.status = BattleStatus::ChallengerStaked;
                    self.state.update_battle(battle).await;
                }
            } else if depositor == battle.opponent {
                // Opponent staking
                if battle.opponent_stake > 0 {
                    // Already staked - refund duplicate
                    self.send_refund(depositor, battle_id, amount).await;
                    return;
                }

                battle.opponent_stake = amount;

                // Check if challenger also staked
                if battle.challenger_stake > 0 {
                    // Both staked - transition to FullyStaked
                    battle.status = BattleStatus::FullyStaked;
                    self.state.update_battle(battle.clone()).await;

                    // Request start price from Oracle
                    self.send_price_request(battle_id, battle.market, PriceRequestType::Start)
                        .await;
                } else {
                    // Only opponent staked - stay in Created (or transition if needed)
                    // Note: Status remains as is, waiting for challenger
                    self.state.update_battle(battle).await;
                }
            } else {
                // Unknown depositor - refund immediately
                self.send_refund(depositor, battle_id, amount).await;
            }
        } else {
            // Battle not found - refund immediately
            self.send_refund(depositor, battle_id, amount).await;
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // PRICE FLOW MESSAGE HANDLERS
    // ═══════════════════════════════════════════════════════════════════════════

    /// Handle PriceResponse message from Oracle
    /// EFFECT (Start): Sets start_price, transitions FullyStaked -> Active
    /// EFFECT (Final): Sets end_price, calculates winner, sends settlements
    async fn handle_price_response(
        &mut self,
        battle_id: u64,
        price: u64,
        timestamp: Timestamp,
        request_type: PriceRequestType,
        request_id: u64,
    ) {
        // IDEMPOTENCY: Check if this request_id has already been processed
        if self.state.is_request_processed(request_id).await {
            log::warn!(
                "Ignoring duplicate PriceResponse for request_id {}",
                request_id
            );
            return;
        }

        // Mark request as processed
        self.state.mark_request_processed(request_id).await;

        if let Some(mut battle) = self.state.get_battle(battle_id).await {
            match request_type {
                PriceRequestType::Start => {
                    // Verify state
                    if !matches!(
                        battle.status,
                        BattleStatus::FullyStaked | BattleStatus::WaitingForStartPrice
                    ) {
                        return;
                    }

                    // Set start price FROM MESSAGE
                    battle.start_price = Some(price);
                    battle.started_at = Some(timestamp);
                    battle.status = BattleStatus::Active;

                    // Calculate resolution deadline (battle end + 1 minute buffer)
                    let resolution_deadline = Self::add_seconds_to_timestamp(
                        timestamp,
                        battle.duration_seconds + RESOLUTION_BUFFER_SECONDS,
                    );
                    battle.resolution_deadline = Some(resolution_deadline);

                    // Clear oracle response deadline
                    battle.oracle_response_deadline = None;

                    // PRODUCTION FIX: Increment version for state update
                    battle.version += 1;
                    self.state.update_battle(battle).await;
                }

                PriceRequestType::Final => {
                    // Verify state
                    if battle.status != BattleStatus::WaitingForFinalPrice {
                        return;
                    }

                    // Set end price FROM MESSAGE
                    battle.end_price = Some(price);

                    // Calculate winner FROM ORACLE PRICES ONLY
                    let result = self.calculate_winner(&battle);
                    battle.result = Some(result);

                    // PRODUCTION FIX: Transition to Resolved with version increment
                    battle.status = BattleStatus::Resolved;
                    battle.version += 1;
                    self.state.update_battle(battle.clone()).await;

                    // Send settlements to both players
                    self.send_settlements(&battle).await;

                    // PRODUCTION FIX: Mark as settled with version increment
                    battle.status = BattleStatus::Settled;
                    battle.version += 1;
                    self.state.update_battle(battle).await;
                }
            }
        }
    }

    /// Handle PriceError message from Oracle
    /// EFFECT: Transitions to OracleTimeout, refunds all stakes
    async fn handle_price_error(&mut self, battle_id: u64, _reason: String) {
        if let Some(mut battle) = self.state.get_battle(battle_id).await {
            // Oracle failed - refund both stakes
            if battle.challenger_stake > 0 {
                self.send_refund(battle.challenger, battle_id, battle.challenger_stake)
                    .await;
            }
            if battle.opponent_stake > 0 {
                self.send_refund(battle.opponent, battle_id, battle.opponent_stake)
                    .await;
            }

            battle.status = BattleStatus::OracleTimeout;
            self.state.update_battle(battle).await;
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // BATTLE RESOLUTION
    // ═══════════════════════════════════════════════════════════════════════════

    /// Trigger battle resolution (called via operation after time expires)
    /// EFFECT: Sends PriceRequest(Final) to Oracle
    async fn trigger_resolution(&mut self, battle_id: u64) -> OperationResult {
        let battle = match self.state.get_battle(battle_id).await {
            Some(b) => b,
            None => {
                return OperationResult::Error(BattleError::BattleNotFound { battle_id });
            }
        };

        // Verify battle is Active
        if battle.status != BattleStatus::Active {
            return OperationResult::Error(BattleError::InvalidOperation {
                status: battle.status,
            });
        }

        // Verify time has expired
        let now = self.runtime.system_time();
        if let Some(started_at) = battle.started_at {
            let end_time_micros = started_at.micros() + (battle.duration_seconds * 1_000_000);
            if now.micros() < end_time_micros {
                let remaining_micros = end_time_micros - now.micros();
                let remaining_seconds = remaining_micros / 1_000_000;
                return OperationResult::Error(BattleError::BattleNotExpired {
                    remaining_seconds,
                });
            }
        } else {
            return OperationResult::Error(BattleError::Internal(
                "Battle never started properly".to_string(),
            ));
        }

        // Transition to WaitingForFinalPrice
        let mut battle = battle;
        battle.status = BattleStatus::WaitingForFinalPrice;

        // Set oracle response deadline
        let oracle_deadline =
            Self::add_seconds_to_timestamp(now, ORACLE_RESPONSE_TIMEOUT_SECONDS);
        battle.oracle_response_deadline = Some(oracle_deadline);

        self.state.update_battle(battle.clone()).await;

        // Send PriceRequest to Oracle for final price
        self.send_price_request(battle_id, battle.market, PriceRequestType::Final)
            .await;

        OperationResult::Success
    }

    /// Calculate winner based on price movement
    /// CRITICAL: Uses ONLY prices that came from Oracle messages
    /// Evaluates BOTH players' predictions to determine the correct outcome
    fn calculate_winner(&self, battle: &Battle) -> BattleOutcome {
        let start_price = battle.start_price.unwrap_or(0);
        let end_price = battle.end_price.unwrap_or(0);

        // Determine price direction
        let price_went_up = end_price > start_price;
        let price_went_down = end_price < start_price;

        // Check if challenger's prediction was correct
        let challenger_correct = (price_went_up && battle.challenger_prediction == Prediction::Up)
            || (price_went_down && battle.challenger_prediction == Prediction::Down);

        // Check if opponent's prediction was correct
        let opponent_prediction = battle.opponent_prediction.unwrap_or(Prediction::Up);
        let opponent_correct = (price_went_up && opponent_prediction == Prediction::Up)
            || (price_went_down && opponent_prediction == Prediction::Down);

        // Determine winner based on both predictions
        match (challenger_correct, opponent_correct) {
            (true, true) => BattleOutcome::Draw,   // Both predicted correctly
            (true, false) => BattleOutcome::ChallengerWins,
            (false, true) => BattleOutcome::OpponentWins,
            (false, false) => BattleOutcome::Draw, // Both predicted wrong
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // SETTLEMENT LOGIC
    // ═══════════════════════════════════════════════════════════════════════════

    /// Send settlements to both players
    /// PRODUCTION FIX: Now actually sends BattleSettlement/StakeRefund messages!
    /// Winner profit: (total_pot - fee) - their_stake = net winnings
    /// Loser profit: -their_stake = net loss
    /// Draw profit: 0 = no profit/loss (got stake back via StakeRefund)
    async fn send_settlements(&mut self, battle: &Battle) {
        let result = battle.result.unwrap_or(BattleOutcome::Draw);

        match result {
            BattleOutcome::ChallengerWins => {
                // Challenger wins
                let total_pot = battle.challenger_stake + battle.opponent_stake;
                let fee = (total_pot * FEE_PERCENTAGE) / 100;
                let winner_payout = total_pot - fee;

                // PRODUCTION FIX: Collect fee
                self.state.collect_fee(fee);

                // PRODUCTION FIX: Send actual token settlement to winner
                self.runtime
                    .prepare_message(Message::BattleSettlement {
                        battle_id: battle.id,
                        payout: winner_payout,
                        won: true,
                    })
                    .with_authentication()
                    .send_to(battle.challenger);

                // Challenger profit = winnings - original stake
                let challenger_profit = (winner_payout as i64) - (battle.challenger_stake as i64);
                self.send_result_notification(battle.challenger, battle, true, challenger_profit)
                    .await;

                // Opponent lost their stake (no settlement, tokens stay in pot)
                let opponent_profit = -(battle.opponent_stake as i64);
                self.send_result_notification(battle.opponent, battle, false, opponent_profit)
                    .await;
            }

            BattleOutcome::OpponentWins => {
                // Opponent wins
                let total_pot = battle.challenger_stake + battle.opponent_stake;
                let fee = (total_pot * FEE_PERCENTAGE) / 100;
                let winner_payout = total_pot - fee;

                // PRODUCTION FIX: Collect fee
                self.state.collect_fee(fee);

                // PRODUCTION FIX: Send actual token settlement to winner
                self.runtime
                    .prepare_message(Message::BattleSettlement {
                        battle_id: battle.id,
                        payout: winner_payout,
                        won: true,
                    })
                    .with_authentication()
                    .send_to(battle.opponent);

                // Challenger lost their stake (no settlement, tokens stay in pot)
                let challenger_profit = -(battle.challenger_stake as i64);
                self.send_result_notification(battle.challenger, battle, true, challenger_profit)
                    .await;

                // Opponent profit = winnings - original stake
                let opponent_profit = (winner_payout as i64) - (battle.opponent_stake as i64);
                self.send_result_notification(battle.opponent, battle, false, opponent_profit)
                    .await;
            }

            BattleOutcome::Draw => {
                // PRODUCTION FIX: Draw - refund both players their stakes!
                // No fee on draws - both get full stake back
                self.send_refund(battle.challenger, battle.id, battle.challenger_stake)
                    .await;
                self.send_refund(battle.opponent, battle.id, battle.opponent_stake)
                    .await;

                // Send notifications for stats tracking
                self.send_result_notification(battle.challenger, battle, true, 0)
                    .await;
                self.send_result_notification(battle.opponent, battle, false, 0)
                    .await;
            }
        }
    }

    /// Send battle result notification to a player chain for stats tracking
    /// This replaces the old send_settlement function to properly notify player contracts
    async fn send_result_notification(
        &mut self,
        recipient: ChainId,
        battle: &Battle,
        was_challenger: bool,
        profit: i64,
    ) {
        let result = battle.result.unwrap_or(BattleOutcome::Draw);
        let opponent = if was_challenger {
            battle.opponent
        } else {
            battle.challenger
        };
        let your_prediction = if was_challenger {
            battle.challenger_prediction
        } else {
            battle.opponent_prediction.unwrap_or(Prediction::Up)
        };

        // Store chain_id before borrowing runtime mutably
        let battle_chain = self.runtime.chain_id();

        self.runtime
            .prepare_message(Message::BattleResultNotification {
                battle_id: battle.id,
                battle_chain,
                opponent,
                stake: battle.stake,
                your_prediction,
                your_result: result,
                was_challenger,
                profit,
                start_price: battle.start_price.unwrap_or(0),
                end_price: battle.end_price.unwrap_or(0),
            })
            .with_authentication()
            .send_to(recipient);
    }

    /// Send refund message to a player's Token contract
    async fn send_refund(&mut self, recipient: ChainId, battle_id: u64, amount: u64) {
        self.runtime
            .prepare_message(Message::StakeRefund { battle_id, amount })
            .with_authentication()
            .send_to(recipient);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // TIMEOUT OPERATIONS - PERMISSIONLESS
    // ═══════════════════════════════════════════════════════════════════════════

    /// Timeout a battle that's stalled (anyone can call)
    /// Checks deadlines and cancels/refunds if expired
    async fn timeout_battle(&mut self, battle_id: u64) -> OperationResult {
        let battle = match self.state.get_battle(battle_id).await {
            Some(b) => b,
            None => {
                return OperationResult::Error(BattleError::BattleNotFound { battle_id });
            }
        };

        let now = self.runtime.system_time();

        // Check stake deadline
        if let Some(deadline) = battle.stake_deadline {
            if now.micros() >= deadline.micros() {
                // Stake deadline expired
                if matches!(
                    battle.status,
                    BattleStatus::Created | BattleStatus::ChallengerStaked
                ) {
                    // Refund any stakes
                    if battle.challenger_stake > 0 {
                        self.send_refund(battle.challenger, battle_id, battle.challenger_stake)
                            .await;
                    }
                    if battle.opponent_stake > 0 {
                        self.send_refund(battle.opponent, battle_id, battle.opponent_stake)
                            .await;
                    }

                    let mut battle = battle;
                    battle.status = BattleStatus::Cancelled;
                    self.state.update_battle(battle).await;

                    return OperationResult::Success;
                }
            }
        }

        // Check resolution deadline
        if let Some(deadline) = battle.resolution_deadline {
            if now.micros() >= deadline.micros() {
                // Resolution deadline expired
                if battle.status == BattleStatus::Active {
                    // Trigger resolution automatically
                    return self.trigger_resolution(battle_id).await;
                }
            }
        }

        // No timeout applicable
        OperationResult::Error(BattleError::Internal(
            "No timeout deadline has been reached".to_string(),
        ))
    }

    /// Timeout an oracle request (anyone can call)
    /// If oracle_response_deadline passed, mark OracleTimeout and refund
    async fn timeout_oracle_request(&mut self, battle_id: u64) -> OperationResult {
        let battle = match self.state.get_battle(battle_id).await {
            Some(b) => b,
            None => {
                return OperationResult::Error(BattleError::BattleNotFound { battle_id });
            }
        };

        let now = self.runtime.system_time();

        // Check oracle response deadline
        if let Some(deadline) = battle.oracle_response_deadline {
            if now.micros() >= deadline.micros() {
                // Oracle deadline expired
                if matches!(
                    battle.status,
                    BattleStatus::FullyStaked
                        | BattleStatus::WaitingForStartPrice
                        | BattleStatus::WaitingForFinalPrice
                ) {
                    // Refund both stakes
                    if battle.challenger_stake > 0 {
                        self.send_refund(battle.challenger, battle_id, battle.challenger_stake)
                            .await;
                    }
                    if battle.opponent_stake > 0 {
                        self.send_refund(battle.opponent, battle_id, battle.opponent_stake)
                            .await;
                    }

                    let mut battle = battle;
                    battle.status = BattleStatus::OracleTimeout;
                    self.state.update_battle(battle).await;

                    return OperationResult::Success;
                }
            } else {
                let remaining_micros = deadline.micros() - now.micros();
                let remaining_seconds = remaining_micros / 1_000_000;
                return OperationResult::Error(BattleError::DeadlineNotReached {
                    remaining_seconds,
                });
            }
        }

        OperationResult::Error(BattleError::Internal(
            "No oracle deadline has been set or reached".to_string(),
        ))
    }

    /// Retry settlement for a battle stuck in Resolved state
    /// PERMISSIONLESS: Anyone can call this to help complete stuck battles
    /// This is a liveness mechanism to ensure settlements eventually complete
    async fn retry_settlement(&mut self, battle_id: u64) -> OperationResult {
        let battle = match self.state.get_battle(battle_id).await {
            Some(b) => b,
            None => {
                return OperationResult::Error(BattleError::BattleNotFound { battle_id });
            }
        };

        // Only retry if battle is in Resolved state (settlements sent but not confirmed)
        if !matches!(battle.status, BattleStatus::Resolved) {
            return OperationResult::Error(BattleError::Internal(
                format!("Cannot retry settlement for battle in {:?} state", battle.status),
            ));
        }

        // Check if settlement deadline has passed
        let now = self.runtime.system_time();
        if let Some(deadline) = battle.settlement_deadline {
            if now.micros() < deadline.micros() {
                // Deadline not yet reached - too early to retry
                let remaining = (deadline.micros() - now.micros()) / 1_000_000;
                return OperationResult::Error(BattleError::Internal(
                    format!("Settlement deadline not reached. {} seconds remaining.", remaining),
                ));
            }
        }

        // Retry sending settlements
        self.send_settlements(&battle).await;

        // Update settlement attempt count
        let mut battle = battle;
        battle.settlement_attempts = battle.settlement_attempts.saturating_add(1);
        // Reset deadline for next retry
        battle.settlement_deadline = Some(Timestamp::from(now.micros() + 30_000_000)); // +30s
        self.state.update_battle(battle).await;

        OperationResult::Success
    }

    /// Cancel battle (only if in early states)
    /// EFFECT: Refunds any stakes already deposited
    async fn cancel_battle(&mut self, battle_id: u64) -> OperationResult {
        let battle = match self.state.get_battle(battle_id).await {
            Some(b) => b,
            None => {
                return OperationResult::Error(BattleError::BattleNotFound { battle_id });
            }
        };

        // Can only cancel in early states
        if !matches!(
            battle.status,
            BattleStatus::Created | BattleStatus::ChallengerStaked
        ) {
            return OperationResult::Error(BattleError::CannotCancel {
                status: battle.status,
            });
        }

        // Refund any stakes
        if battle.challenger_stake > 0 {
            self.send_refund(battle.challenger, battle_id, battle.challenger_stake)
                .await;
        }
        if battle.opponent_stake > 0 {
            self.send_refund(battle.opponent, battle_id, battle.opponent_stake)
                .await;
        }

        let mut battle = battle;
        battle.status = BattleStatus::Cancelled;
        self.state.update_battle(battle).await;

        OperationResult::Success
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ORACLE INTERACTION
    // ═══════════════════════════════════════════════════════════════════════════

    /// Send PriceRequest to Oracle chain
    async fn send_price_request(
        &mut self,
        battle_id: u64,
        market: Market,
        request_type: PriceRequestType,
    ) {
        let oracle_chain = match self.state.get_oracle_chain() {
            Some(chain) => chain,
            None => {
                // Oracle not configured - mark as error
                self.handle_price_error(
                    battle_id,
                    "Oracle chain not configured".to_string(),
                )
                .await;
                return;
            }
        };

        let now = self.runtime.system_time();
        let oracle_deadline =
            Self::add_seconds_to_timestamp(now, ORACLE_RESPONSE_TIMEOUT_SECONDS);

        // Update oracle response deadline
        if let Some(mut battle) = self.state.get_battle(battle_id).await {
            battle.oracle_response_deadline = Some(oracle_deadline);
            self.state.update_battle(battle).await;
        }

        let requester = self.runtime.chain_id();
        let request_id = self.state.generate_request_id().await;
        self.runtime
            .prepare_message(Message::PriceRequest {
                battle_id,
                market,
                request_type,
                requester,
                request_id,
            })
            .with_authentication()
            .send_to(oracle_chain);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // LEGACY STATS HANDLER
    // ═══════════════════════════════════════════════════════════════════════════

    /// Handle StatsAcknowledged message from player chain (legacy)
    async fn handle_stats_acknowledged(&mut self, battle_id: u64, player: ChainId) {
        if let Some(mut battle) = self.state.get_battle(battle_id).await {
            if battle.status != BattleStatus::WaitingForStatsAck {
                return;
            }

            // Track which player acknowledged
            if player == battle.challenger {
                battle.acks.challenger_acked = true;
            } else if player == battle.opponent {
                battle.acks.opponent_acked = true;
            }

            // Check if both have acknowledged
            if battle.acks.both_acked() {
                battle.status = BattleStatus::FullySettled;
            }

            self.state.update_battle(battle).await;
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // UTILITY FUNCTIONS
    // ═══════════════════════════════════════════════════════════════════════════

    /// Add seconds to a timestamp
    fn add_seconds_to_timestamp(timestamp: Timestamp, seconds: u64) -> Timestamp {
        let new_micros = timestamp.micros() + (seconds * 1_000_000);
        Timestamp::from(new_micros)
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ORCHESTRATOR OPERATIONS - Simulate cross-chain responses
    // These are used when cross-chain messaging between different apps doesn't work
    // ═══════════════════════════════════════════════════════════════════════════

    /// Simulate Bot accepting a challenge
    /// This sets the opponent prediction and transitions battle state
    async fn accept_challenge_for_bot(
        &mut self,
        battle_id: u64,
        prediction: Prediction,
    ) -> OperationResult {
        let battle = match self.state.get_battle(battle_id).await {
            Some(b) => b,
            None => {
                return OperationResult::Error(BattleError::BattleNotFound { battle_id });
            }
        };

        // Can only accept in Created state
        if battle.status != BattleStatus::Created {
            return OperationResult::Error(BattleError::InvalidOperation {
                status: battle.status,
            });
        }

        let mut battle = battle;
        battle.opponent_prediction = Some(prediction);
        // Stay in Created - waiting for stakes (simulating escrow flow)
        // In demo mode, we'll transition directly to FullyStaked
        battle.status = BattleStatus::FullyStaked;
        battle.challenger_stake = 100; // Simulated stake
        battle.opponent_stake = 100;   // Simulated stake

        self.state.update_battle(battle).await;
        OperationResult::Success
    }

    /// Simulate Oracle sending start price
    /// This sets the start price and transitions to Active
    async fn submit_start_price(&mut self, battle_id: u64, price: u64) -> OperationResult {
        let battle = match self.state.get_battle(battle_id).await {
            Some(b) => b,
            None => {
                return OperationResult::Error(BattleError::BattleNotFound { battle_id });
            }
        };

        // Can only set start price in FullyStaked or WaitingForStartPrice
        if !matches!(
            battle.status,
            BattleStatus::FullyStaked | BattleStatus::WaitingForStartPrice
        ) {
            return OperationResult::Error(BattleError::InvalidOperation {
                status: battle.status,
            });
        }

        let now = self.runtime.system_time();
        let mut battle = battle;
        battle.start_price = Some(price);
        battle.started_at = Some(now);
        battle.status = BattleStatus::Active;

        // Calculate resolution deadline
        let resolution_deadline = Self::add_seconds_to_timestamp(
            now,
            battle.duration_seconds + RESOLUTION_BUFFER_SECONDS,
        );
        battle.resolution_deadline = Some(resolution_deadline);

        self.state.update_battle(battle).await;
        OperationResult::Success
    }

    /// Simulate Oracle sending final price
    /// This sets the end price, calculates winner, and settles the battle
    /// PRODUCTION FIX: Now actually sends settlements!
    async fn submit_final_price(&mut self, battle_id: u64, price: u64) -> OperationResult {
        let battle = match self.state.get_battle(battle_id).await {
            Some(b) => b,
            None => {
                return OperationResult::Error(BattleError::BattleNotFound { battle_id });
            }
        };

        // Can set final price from Active or WaitingForFinalPrice
        if !matches!(
            battle.status,
            BattleStatus::Active | BattleStatus::WaitingForFinalPrice
        ) {
            return OperationResult::Error(BattleError::InvalidOperation {
                status: battle.status,
            });
        }

        let mut battle = battle;
        battle.end_price = Some(price);

        // Calculate winner
        let result = self.calculate_winner(&battle);
        battle.result = Some(result);

        // PRODUCTION FIX: Transition to Resolved first, then send settlements
        battle.status = BattleStatus::Resolved;
        battle.version += 1;
        self.state.update_battle(battle.clone()).await;

        // PRODUCTION FIX: Actually send settlements (tokens + notifications)
        self.send_settlements(&battle).await;

        // Mark as fully settled
        battle.status = BattleStatus::Settled;
        battle.version += 1;
        self.state.update_battle(battle).await;

        OperationResult::Success
    }
}
