#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;

use std::sync::Arc;

use async_graphql::{EmptySubscription, Object, Request, Response, Schema};
use bot::{BotAbi, Difficulty};
use linera_sdk::{
    linera_base_types::{ChainId, WithServiceAbi},
    views::View,
    Service, ServiceRuntime,
};

use self::state::BotState;

pub struct BotService {
    state: Arc<BotState>,
}

linera_sdk::service!(BotService);

impl WithServiceAbi for BotService {
    type Abi = BotAbi;
}

impl Service for BotService {
    type Parameters = ();

    async fn new(runtime: ServiceRuntime<Self>) -> Self {
        let state = BotState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state");
        BotService {
            state: Arc::new(state),
        }
    }

    async fn handle_query(&self, request: Request) -> Response {
        let schema = Schema::build(
            QueryRoot {
                state: self.state.clone(),
            },
            MutationRoot,
            EmptySubscription,
        )
        .finish();

        schema.execute(request).await
    }
}

struct QueryRoot {
    state: Arc<BotState>,
}

#[Object]
impl QueryRoot {
    /// Get admin chain ID
    async fn admin(&self) -> Option<ChainId> {
        *self.state.admin.get()
    }

    /// Get bot difficulty
    async fn difficulty(&self) -> Difficulty {
        *self.state.difficulty.get()
    }

    /// Get bot active status
    async fn active(&self) -> bool {
        *self.state.active.get()
    }

    /// Get battles played
    async fn battles_played(&self) -> u64 {
        *self.state.battles_played.get()
    }

    /// Get wins
    async fn wins(&self) -> u64 {
        *self.state.wins.get()
    }

    /// Get losses
    async fn losses(&self) -> u64 {
        *self.state.losses.get()
    }

    /// Get win rate
    async fn win_rate(&self) -> f64 {
        let battles = self.state.battles_played.get();
        let wins = self.state.wins.get();

        if *battles == 0 {
            0.0
        } else {
            (*wins as f64) / (*battles as f64)
        }
    }

    /// Get number of pending challenges
    async fn pending_challenges_count(&self) -> Result<u64, async_graphql::Error> {
        self.state
            .pending_challenges
            .count()
            .await
            .map(|c| c as u64)
            .map_err(|e| async_graphql::Error::new(format!("Failed to count pending challenges: {}", e)))
    }
}

struct MutationRoot;

#[Object]
impl MutationRoot {
    async fn _placeholder(&self) -> bool {
        true
    }
}
