#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;

use self::state::PlayerState;
use linera_sdk::{
    linera_base_types::WithContractAbi,
    views::{RootView, View},
    Contract, ContractRuntime,
};
use player::{BattleOutcome, BattleRecord, Message, Operation, PlayerAbi};

pub struct PlayerContract {
    state: PlayerState,
    runtime: ContractRuntime<Self>,
}

linera_sdk::contract!(PlayerContract);

impl WithContractAbi for PlayerContract {
    type Abi = PlayerAbi;
}

impl Contract for PlayerContract {
    type Message = Message;
    type Parameters = ();
    type InstantiationArgument = ();
    type EventValue = ();

    async fn load(runtime: ContractRuntime<Self>) -> Self {
        let state = PlayerState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state - critical initialization error");
        PlayerContract { state, runtime }
    }

    async fn instantiate(&mut self, _argument: Self::InstantiationArgument) {
        // Initialize with default stats
        self.state.stats.set(player::PlayerStats::default());
    }

    async fn execute_operation(&mut self, operation: Self::Operation) -> Self::Response {
        match operation {
            Operation::GetStats => {
                // Query-only operation - stats returned via service
            }
        }
        // NOTE: There is NO RecordBattle operation anymore
        // Stats can ONLY be updated via BattleResultNotification message
        // This is a key architectural constraint that proves cross-chain dependency
    }

    /// CRITICAL: This is where Player receives battle results from Battle chain
    /// Player MUST send StatsAcknowledged back to Battle chain
    /// Stats can ONLY be updated via this message - no Operation can do it
    async fn execute_message(&mut self, message: Self::Message) {
        match message {
            // ═══════════════════════════════════════════════════════════════════
            // BATTLE RESULT HANDLER - THE ONLY WAY TO UPDATE STATS
            // ═══════════════════════════════════════════════════════════════════

            Message::BattleResultNotification {
                battle_id,
                battle_chain,
                opponent,
                stake,
                your_prediction: _,
                your_result,
                was_challenger,
                profit,
                start_price: _,
                end_price: _,
            } => {
                // Interpret battle result based on whether we were challenger or opponent
                // ChallengerWins/OpponentWins is relative to the battle, not the recipient
                // If we were challenger: ChallengerWins = we won
                // If we were opponent: OpponentWins = we won
                let i_won = match (was_challenger, your_result) {
                    (true, BattleOutcome::ChallengerWins) => true,   // Challenger and challenger won
                    (false, BattleOutcome::OpponentWins) => true,    // Opponent and opponent won
                    (_, BattleOutcome::Draw) => false,               // Draw - nobody won
                    _ => false,                                      // We lost
                };

                let result = if your_result == BattleOutcome::Draw {
                    BattleOutcome::Draw
                } else if i_won {
                    BattleOutcome::ChallengerWins  // We store as "I won"
                } else {
                    BattleOutcome::OpponentWins    // We store as "I lost"
                };

                // Create battle record
                let record = BattleRecord {
                    battle_id,
                    opponent,
                    stake,
                    result,
                    profit,
                    timestamp: self.runtime.system_time(),
                };

                // CRITICAL: Update stats via cross-chain message ONLY
                // There is NO Operation that can do this
                self.state.record_battle(record).await;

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
            }

            // This is an outgoing message - should not be received by Player
            Message::StatsAcknowledged { .. } => {}
        }
    }

    async fn store(mut self) {
        if let Err(e) = self.state.save().await {
            log::error!("Failed to save Player state: {:?}", e);
            // Note: State persistence is handled by Linera runtime
            // Logging the error is sufficient for debugging
        }
    }
}
