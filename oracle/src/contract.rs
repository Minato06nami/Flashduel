#![cfg_attr(target_arch = "wasm32", no_main)]

mod state;

use self::state::OracleState;
use linera_sdk::{
    linera_base_types::WithContractAbi,
    views::{RootView, View},
    Contract, ContractRuntime,
};
use oracle::{
    InstantiationArgument, Market, Message, OracleAbi, OracleConfig, OracleError, Operation,
    OperationResult, PriceFeed,
};

pub struct OracleContract {
    state: OracleState,
    runtime: ContractRuntime<Self>,
}

linera_sdk::contract!(OracleContract);

impl WithContractAbi for OracleContract {
    type Abi = OracleAbi;
}

impl Contract for OracleContract {
    type Message = Message;
    type Parameters = ();
    type InstantiationArgument = InstantiationArgument;
    type EventValue = ();

    async fn load(runtime: ContractRuntime<Self>) -> Self {
        let state = OracleState::load(runtime.root_view_storage_context())
            .await
            .expect("Failed to load state - critical initialization error");
        OracleContract { state, runtime }
    }

    async fn instantiate(&mut self, argument: Self::InstantiationArgument) {
        // Set admin
        self.state.admin.set(Some(argument.admin_chain));

        // Set config
        let config = argument.config.unwrap_or_default();
        self.state.config.set(config);

        // Add initial submitters
        let timestamp = self.runtime.system_time();
        for (i, submitter) in argument.initial_submitters.iter().enumerate() {
            if let Err(e) = self
                .state
                .add_submitter(*submitter, format!("submitter_{}", i), timestamp)
                .await
            {
                log::error!("Failed to add initial submitter: {:?}", e);
            }
        }

        // REMOVED: Initial BTC price (now fed by price_feeder.bash)
        // Prices will be submitted via the submitPrice mutation from the price feeder script
        // This ensures all prices come from external data sources (Binance API)

        self.state.initialized.set(true);
    }

    async fn execute_operation(&mut self, operation: Self::Operation) -> Self::Response {
        // Get the caller chain ID for authorization checks
        // In Linera, operations come from the chain owner
        let caller = self.runtime.chain_id();

        match operation {
            Operation::SubmitPrice {
                market,
                price,
                source,
            } => self.handle_submit_price(caller, market, price, source).await,

            Operation::AddSubmitter { submitter, name } => {
                self.handle_add_submitter(caller, submitter, name).await
            }

            Operation::RemoveSubmitter { submitter } => {
                self.handle_remove_submitter(caller, submitter).await
            }

            Operation::UpdateConfig { config } => self.handle_update_config(caller, config).await,
        }
    }

    /// CRITICAL: This is where Oracle responds to price requests from Battle chain
    /// Oracle MUST send PriceResponse back to the requester
    /// Without this response, Battle is stuck forever in WaitingForPrice state
    async fn execute_message(&mut self, message: Self::Message) {
        match message {
            // ═══════════════════════════════════════════════════════════════════
            // PRICE REQUEST HANDLER - THE CORE OF ORACLE'S ROLE
            // ═══════════════════════════════════════════════════════════════════

            Message::PriceRequest {
                battle_id,
                market,
                request_type,
                requester,
                request_id,
            } => {
                self.handle_price_request(battle_id, market, request_type, requester, request_id)
                    .await;
            }

            // These are outgoing messages - should not be received by Oracle
            Message::PriceResponse { .. } => {}
            Message::PriceError { .. } => {}
        }
    }

    async fn store(mut self) {
        if let Err(e) = self.state.save().await {
            log::error!("Failed to save Oracle state: {:?}", e);
            // Note: State persistence is handled by Linera runtime
            // Logging the error is sufficient for debugging
        }
    }
}

impl OracleContract {
    /// Handle price submission from authorized submitter
    async fn handle_submit_price(
        &mut self,
        caller: linera_sdk::linera_base_types::ChainId,
        market: Market,
        price: u64,
        source: String,
    ) -> OperationResult {
        let current_time = self.runtime.system_time();

        match self
            .state
            .submit_price(caller, market, price, source, current_time)
            .await
        {
            Ok(()) => OperationResult::Success,
            Err(e) => OperationResult::Error(e),
        }
    }

    /// Handle adding an authorized submitter (admin only)
    async fn handle_add_submitter(
        &mut self,
        caller: linera_sdk::linera_base_types::ChainId,
        submitter: linera_sdk::linera_base_types::ChainId,
        name: String,
    ) -> OperationResult {
        // Check admin authorization
        if !self.state.is_admin(&caller) {
            return OperationResult::Error(OracleError::NotAdmin);
        }

        let timestamp = self.runtime.system_time();
        match self.state.add_submitter(submitter, name, timestamp).await {
            Ok(()) => OperationResult::Success,
            Err(e) => OperationResult::Error(e),
        }
    }

    /// Handle removing an authorized submitter (admin only)
    async fn handle_remove_submitter(
        &mut self,
        caller: linera_sdk::linera_base_types::ChainId,
        submitter: linera_sdk::linera_base_types::ChainId,
    ) -> OperationResult {
        // Check admin authorization
        if !self.state.is_admin(&caller) {
            return OperationResult::Error(OracleError::NotAdmin);
        }

        match self.state.remove_submitter(&submitter).await {
            Ok(()) => OperationResult::Success,
            Err(e) => OperationResult::Error(e),
        }
    }

    /// Handle config update (admin only)
    async fn handle_update_config(
        &mut self,
        caller: linera_sdk::linera_base_types::ChainId,
        config: OracleConfig,
    ) -> OperationResult {
        // Check admin authorization
        if !self.state.is_admin(&caller) {
            return OperationResult::Error(OracleError::NotAdmin);
        }

        self.state.config.set(config);
        OperationResult::Success
    }

    /// Handle price request from Battle chain
    /// Responds with PriceResponse or PriceError
    async fn handle_price_request(
        &mut self,
        battle_id: u64,
        market: Market,
        request_type: oracle::PriceRequestType,
        requester: linera_sdk::linera_base_types::ChainId,
        request_id: u64,
    ) {
        let current_time = self.runtime.system_time();

        // Try to get a validated price
        match self.state.get_validated_price(market, current_time).await {
            Ok(price_feed) => {
                // Send successful price response
                self.runtime
                    .prepare_message(Message::PriceResponse {
                        battle_id,
                        market,
                        price: price_feed.price,
                        timestamp: price_feed.timestamp,
                        request_type,
                        request_id,
                    })
                    .with_authentication()
                    .send_to(requester);
            }
            Err(e) => {
                // Send error response so Battle can handle it
                // Convert OracleError to String to match Battle's expected format
                self.runtime
                    .prepare_message(Message::PriceError {
                        battle_id,
                        market,
                        request_type,
                        reason: format!("{:?}", e),
                        request_id,
                    })
                    .with_authentication()
                    .send_to(requester);
            }
        }
    }
}
