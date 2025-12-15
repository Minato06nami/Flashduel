#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;

use std::sync::Arc;

use async_graphql::{EmptySubscription, Object, Request, Response, Schema};
use linera_sdk::{
    linera_base_types::WithServiceAbi,
    views::View,
    Service, ServiceRuntime,
};
use player::{BattleRecord, PlayerAbi, PlayerStats};

use self::state::PlayerState;

pub struct PlayerService {
    state: Arc<PlayerState>,
}

linera_sdk::service!(PlayerService);

impl WithServiceAbi for PlayerService {
    type Abi = PlayerAbi;
}

impl Service for PlayerService {
    type Parameters = ();

    async fn new(runtime: ServiceRuntime<Self>) -> Self {
        let state = PlayerState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state");
        PlayerService {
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
    state: Arc<PlayerState>,
}

#[Object]
impl QueryRoot {
    /// Get player statistics
    async fn stats(&self) -> PlayerStats {
        self.state.stats.get().clone()
    }

    /// Get recent battle history
    async fn history(&self, limit: Option<usize>) -> Vec<BattleRecord> {
        self.state.get_recent_battles(limit.unwrap_or(10)).await
    }

    /// Get win rate
    async fn win_rate(&self) -> f64 {
        let stats = self.state.stats.get();
        if stats.total_battles == 0 {
            0.0
        } else {
            (stats.wins as f64) / (stats.total_battles as f64)
        }
    }
}

struct MutationRoot;

#[Object]
impl MutationRoot {
    async fn _placeholder(&self) -> bool {
        true
    }
}
