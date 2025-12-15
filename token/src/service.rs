#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;

use std::sync::Arc;

use self::state::TokenState;
use async_graphql::{EmptySubscription, Object, Request, Response, Schema};
use linera_sdk::{
    linera_base_types::WithServiceAbi,
    views::View,
    Service, ServiceRuntime,
};
use token::{LockInfo, TokenAbi, TokenAccount};

pub struct TokenService {
    state: Arc<TokenState>,
}

linera_sdk::service!(TokenService);

impl WithServiceAbi for TokenService {
    type Abi = TokenAbi;
}

impl Service for TokenService {
    type Parameters = ();

    async fn new(runtime: ServiceRuntime<Self>) -> Self {
        let state = TokenState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state");
        TokenService {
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
    state: Arc<TokenState>,
}

#[Object]
impl QueryRoot {
    /// Get token account info (balance, locked, owner)
    async fn account(&self) -> async_graphql::Result<TokenAccount> {
        self.state
            .get_account()
            .await
            .map_err(|e| async_graphql::Error::new(e.to_string()))
    }

    /// Get available balance only
    async fn balance(&self) -> u64 {
        self.state.available_balance()
    }

    /// Get total locked tokens
    async fn total_locked(&self) -> async_graphql::Result<u64> {
        self.state
            .total_locked()
            .await
            .map_err(|e| async_graphql::Error::new(e.to_string()))
    }

    /// Get lock info for a specific battle
    async fn lock(&self, battle_id: u64) -> async_graphql::Result<Option<LockInfo>> {
        self.state
            .get_lock(battle_id)
            .await
            .map_err(|e| async_graphql::Error::new(e.to_string()))
    }

    /// Check if account is initialized
    async fn initialized(&self) -> bool {
        self.state.initialized.get().clone()
    }
}

struct MutationRoot;

#[Object]
impl MutationRoot {
    /// Placeholder mutation (operations are submitted via contract)
    async fn _placeholder(&self) -> bool {
        true
    }
}
