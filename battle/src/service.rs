#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;

use std::sync::Arc;

use async_graphql::{EmptySubscription, Object, Request, Response, Schema};
use battle::{AckTracker, Battle, BattleAbi, BattleOutcome, BattleStatus, Market, Prediction};
use linera_sdk::{
    linera_base_types::{ChainId, Timestamp, WithServiceAbi},
    views::View,
    Service, ServiceRuntime,
};

use self::state::BattleState;

pub struct BattleService {
    state: Arc<BattleState>,
    runtime: Arc<ServiceRuntime<Self>>,
}

linera_sdk::service!(BattleService);

impl WithServiceAbi for BattleService {
    type Abi = BattleAbi;
}

impl Service for BattleService {
    type Parameters = ();

    async fn new(runtime: ServiceRuntime<Self>) -> Self {
        let state = BattleState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state");
        BattleService {
            state: Arc::new(state),
            runtime: Arc::new(runtime),
        }
    }

    async fn handle_query(&self, request: Request) -> Response {
        let schema = Schema::build(
            QueryRoot {
                state: self.state.clone(),
            },
            MutationRoot {
                runtime: self.runtime.clone(),
            },
            EmptySubscription,
        )
        .finish();

        schema.execute(request).await
    }
}

struct QueryRoot {
    state: Arc<BattleState>,
}

#[Object]
impl QueryRoot {
    /// Get a battle by ID
    async fn battle(&self, id: u64) -> Option<Battle> {
        self.state.get_battle(id).await
    }

    /// Get all battles
    async fn battles(&self) -> Vec<Battle> {
        let mut battles = Vec::new();
        self.state
            .battles
            .for_each_index_value(|_key, battle| {
                battles.push(battle.into_owned());
                Ok(())
            })
            .await
            .expect("Failed to iterate battles");
        battles
    }

    /// Get next battle ID
    async fn next_battle_id(&self) -> u64 {
        *self.state.next_battle_id.get()
    }

    /// Get configured Oracle chain ID
    async fn oracle_chain_id(&self) -> Option<ChainId> {
        *self.state.oracle_chain_id.get()
    }

    /// Get configured Bot chain ID
    async fn bot_chain_id(&self) -> Option<ChainId> {
        *self.state.bot_chain_id.get()
    }
}

struct MutationRoot {
    runtime: Arc<ServiceRuntime<BattleService>>,
}

#[Object]
impl MutationRoot {
    /// Create a new battle challenge
    /// This is the main entry point for starting a battle
    async fn create_battle(
        &self,
        opponent: String,
        market: Market,
        stake: u64,
        prediction: Prediction,
        duration_seconds: u64,
    ) -> Result<bool, String> {
        use battle::Operation;
        use linera_sdk::linera_base_types::Amount;

        // Parse opponent chain ID
        let opponent_chain: ChainId = opponent
            .parse()
            .map_err(|e| format!("Invalid opponent chain ID: {}", e))?;

        self.runtime.schedule_operation(&Operation::CreateBattle {
            opponent: opponent_chain,
            market,
            stake: Amount::from_tokens(stake as u128),
            prediction,
            duration_seconds,
        });

        Ok(true)
    }

    /// Trigger battle resolution
    /// Called by the frontend when battle time expires
    async fn resolve_battle(&self, battle_id: u64) -> Result<bool, String> {
        use battle::Operation;

        self.runtime
            .schedule_operation(&Operation::ResolveBattle { battle_id });

        Ok(true)
    }

    /// Configure the battle contract with chain IDs
    /// Called during deployment to set up cross-chain routes
    async fn configure(
        &self,
        oracle_chain_id: String,
        bot_chain_id: String,
    ) -> Result<bool, String> {
        use battle::Operation;

        // Parse chain IDs
        let oracle_chain: ChainId = oracle_chain_id
            .parse()
            .map_err(|e| format!("Invalid oracle chain ID: {}", e))?;
        let bot_chain: ChainId = bot_chain_id
            .parse()
            .map_err(|e| format!("Invalid bot chain ID: {}", e))?;

        self.runtime.schedule_operation(&Operation::Configure {
            oracle_chain_id: Some(oracle_chain),
            bot_chain_id: Some(bot_chain),
        });

        Ok(true)
    }

    // ═══════════════════════════════════════════════════════════════════════
    // ORCHESTRATOR MUTATIONS - For simulating cross-chain flow
    // ═══════════════════════════════════════════════════════════════════════

    /// Accept challenge on behalf of Bot
    /// Called by orchestrator to simulate ChallengeAccepted message
    async fn accept_challenge(
        &self,
        battle_id: u64,
        prediction: Prediction,
    ) -> Result<bool, String> {
        use battle::Operation;

        self.runtime
            .schedule_operation(&Operation::AcceptChallengeForBot {
                battle_id,
                prediction,
            });

        Ok(true)
    }

    /// Submit start price (simulates Oracle PriceResponse for Start)
    /// Called by orchestrator after Bot accepts
    async fn submit_start_price(&self, battle_id: u64, price: u64) -> Result<bool, String> {
        use battle::Operation;

        self.runtime.schedule_operation(&Operation::SubmitStartPrice {
            battle_id,
            price,
        });

        Ok(true)
    }

    /// Submit final price (simulates Oracle PriceResponse for Final)
    /// Called by orchestrator when battle time expires
    async fn submit_final_price(&self, battle_id: u64, price: u64) -> Result<bool, String> {
        use battle::Operation;

        self.runtime.schedule_operation(&Operation::SubmitFinalPrice {
            battle_id,
            price,
        });

        Ok(true)
    }
}
