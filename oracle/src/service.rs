#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;

use std::sync::Arc;

use async_graphql::{EmptySubscription, Object, Request, Response, Schema};
use linera_sdk::{
    linera_base_types::{ChainId, WithServiceAbi},
    views::View,
    Service, ServiceRuntime,
};
use oracle::{Market, OracleAbi, OracleConfig, PriceFeed, SubmitterInfo};

use self::state::OracleState;

pub struct OracleService {
    state: Arc<OracleState>,
    runtime: Arc<ServiceRuntime<Self>>,
}

linera_sdk::service!(OracleService);

impl WithServiceAbi for OracleService {
    type Abi = OracleAbi;
}

impl Service for OracleService {
    type Parameters = ();

    async fn new(runtime: ServiceRuntime<Self>) -> Self {
        let state = OracleState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state");
        OracleService {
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
    state: Arc<OracleState>,
}

#[Object]
impl QueryRoot {
    /// Get latest price for a market
    async fn price(&self, market: Market) -> Option<PriceFeed> {
        self.state.get_price(market).await.ok().flatten()
    }

    /// Get all market prices
    async fn all_prices(&self) -> Vec<PriceFeed> {
        let mut prices = Vec::new();
        let _ = self
            .state
            .prices
            .for_each_index_value(|_key, price| {
                prices.push(price.into_owned());
                Ok(())
            })
            .await;
        prices
    }

    /// Get Oracle configuration
    async fn config(&self) -> OracleConfig {
        self.state.config.get().clone()
    }

    /// Get admin chain ID
    async fn admin(&self) -> Option<ChainId> {
        self.state.admin.get().clone()
    }

    /// Check if a chain is an authorized submitter
    async fn is_authorized(&self, chain_id: ChainId) -> bool {
        self.state.is_authorized(&chain_id).await.unwrap_or(false)
    }

    /// Get submitter info
    async fn submitter(&self, chain_id: ChainId) -> Option<SubmitterInfo> {
        self.state
            .authorized_submitters
            .get(&chain_id)
            .await
            .ok()
            .flatten()
    }

    /// Get all authorized submitters
    async fn all_submitters(&self) -> Vec<SubmitterInfo> {
        let mut submitters = Vec::new();
        let _ = self
            .state
            .authorized_submitters
            .for_each_index_value(|_key, info| {
                submitters.push(info.into_owned());
                Ok(())
            })
            .await;
        submitters
    }

    /// Check if oracle is initialized
    async fn initialized(&self) -> bool {
        self.state.initialized.get().clone()
    }
}

struct MutationRoot {
    runtime: Arc<ServiceRuntime<OracleService>>,
}

#[Object]
impl MutationRoot {
    /// Submit a new price to the Oracle
    /// Called by the price feeder script
    async fn submit_price(
        &self,
        market: Market,
        price: u64,
        source: String,
    ) -> Result<bool, String> {
        use oracle::Operation;

        self.runtime.schedule_operation(&Operation::SubmitPrice {
            market,
            price,
            source,
        });

        Ok(true)
    }
}
