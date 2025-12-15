use linera_sdk::{
    linera_base_types::{ChainId, Timestamp},
    views::{linera_views, MapView, RegisterView, RootView, SetView, ViewStorageContext},
};

use oracle::{Market, OracleConfig, OracleError, PriceFeed, PriceSubmission, SubmitterInfo};

/// Oracle contract state with authorization
#[derive(RootView)]
#[view(context = ViewStorageContext)]
pub struct OracleState {
    /// Latest price for each market
    pub prices: MapView<Market, PriceFeed>,

    /// Authorized submitters (chain_id -> submitter info)
    pub authorized_submitters: MapView<ChainId, SubmitterInfo>,

    /// Set of authorized chain IDs for fast lookup
    pub submitter_set: SetView<ChainId>,

    /// Admin chain ID (can add/remove submitters)
    pub admin: RegisterView<Option<ChainId>>,

    /// Oracle configuration
    pub config: RegisterView<OracleConfig>,

    /// Whether oracle is initialized
    pub initialized: RegisterView<bool>,

    /// Last update timestamp per submitter per market
    pub last_update: MapView<(ChainId, Market), Timestamp>,

    // ═══════════════════════════════════════════════════════════════════
    // QUORUM CONSENSUS FIELDS
    // ═══════════════════════════════════════════════════════════════════

    /// Pending price submissions awaiting quorum: (market, round) -> Vec<submissions>
    pub pending_prices: MapView<(Market, u64), Vec<PriceSubmission>>,

    /// Current round number for each market
    pub current_round: MapView<Market, u64>,

    // ═══════════════════════════════════════════════════════════════════
    // TWAP (Time-Weighted Average Price) FIELDS
    // ═══════════════════════════════════════════════════════════════════

    /// Price history for TWAP calculation: (market, timestamp_bucket) -> price
    /// Timestamp bucket = timestamp / 3600 (hourly buckets)
    pub price_history: MapView<(Market, u64), PriceFeed>,

    // ═══════════════════════════════════════════════════════════════════
    // MESSAGE IDEMPOTENCY FIELDS
    // ═══════════════════════════════════════════════════════════════════

    /// Processed price request IDs to prevent duplicate processing
    pub processed_requests: SetView<u64>,
}

impl OracleState {
    /// Check if a chain is an authorized submitter
    pub async fn is_authorized(&self, chain_id: &ChainId) -> Result<bool, OracleError> {
        self.submitter_set
            .contains(chain_id)
            .await
            .map_err(|e| OracleError::Internal(e.to_string()))
    }

    /// Check if a chain is the admin
    pub fn is_admin(&self, chain_id: &ChainId) -> bool {
        match self.admin.get() {
            Some(admin) => admin == chain_id,
            None => false,
        }
    }

    /// Add an authorized submitter
    pub async fn add_submitter(
        &mut self,
        chain_id: ChainId,
        name: String,
        timestamp: Timestamp,
    ) -> Result<(), OracleError> {
        // Check if already exists
        if self.is_authorized(&chain_id).await? {
            return Err(OracleError::SubmitterExists);
        }

        // Add to set for fast lookup
        self.submitter_set
            .insert(&chain_id)
            .map_err(|e| OracleError::Internal(e.to_string()))?;

        // Add info
        let info = SubmitterInfo {
            chain_id,
            name,
            added_at: timestamp,
            submission_count: 0,
        };
        self.authorized_submitters
            .insert(&chain_id, info)
            .map_err(|e| OracleError::Internal(e.to_string()))?;

        Ok(())
    }

    /// Remove an authorized submitter
    pub async fn remove_submitter(&mut self, chain_id: &ChainId) -> Result<(), OracleError> {
        if !self.is_authorized(chain_id).await? {
            return Err(OracleError::SubmitterNotFound);
        }

        self.submitter_set
            .remove(chain_id)
            .map_err(|e| OracleError::Internal(e.to_string()))?;
        self.authorized_submitters
            .remove(chain_id)
            .map_err(|e| OracleError::Internal(e.to_string()))?;

        Ok(())
    }

    /// Validate and store a price submission with quorum consensus
    pub async fn submit_price(
        &mut self,
        submitter: ChainId,
        market: Market,
        price: u64,
        source: String,
        current_time: Timestamp,
    ) -> Result<(), OracleError> {
        let config = self.config.get();

        // Check authorization
        if !self.is_authorized(&submitter).await? {
            return Err(OracleError::UnauthorizedSubmitter {
                submitter: format!("{:?}", submitter),
            });
        }

        // Check price validity
        if price == 0 {
            return Err(OracleError::InvalidPrice {
                reason: "Price cannot be zero".to_string(),
            });
        }

        // Check rate limiting (min update interval)
        if let Some(last) = self
            .last_update
            .get(&(submitter, market))
            .await
            .map_err(|e| OracleError::Internal(e.to_string()))?
        {
            let elapsed_micros = current_time.micros()
                .checked_sub(last.micros())
                .ok_or_else(|| OracleError::ArithmeticOverflow {
                    operation: "timestamp subtraction".to_string(),
                })?;
            let elapsed_seconds = elapsed_micros / 1_000_000;
            if elapsed_seconds < config.min_update_interval_seconds {
                return Err(OracleError::InvalidPrice {
                    reason: format!(
                        "Rate limited: must wait {} more seconds",
                        config.min_update_interval_seconds
                            .checked_sub(elapsed_seconds)
                            .unwrap_or(0)
                    ),
                });
            }
        }

        // Get current round for this market
        let round = self
            .current_round
            .get(&market)
            .await
            .map_err(|e| OracleError::Internal(e.to_string()))?
            .unwrap_or(0);

        // Get or create pending submissions for this round
        let mut submissions = self
            .pending_prices
            .get(&(market, round))
            .await
            .map_err(|e| OracleError::Internal(e.to_string()))?
            .unwrap_or_default();

        // Remove any previous submission from this submitter in this round (allow updates)
        submissions.retain(|s| s.submitter != submitter);

        // Add new submission
        let submission = PriceSubmission {
            submitter,
            price,
            timestamp: current_time,
            source: source.clone(),
        };
        submissions.push(submission);

        // Store updated submissions
        self.pending_prices
            .insert(&(market, round), submissions.clone())
            .map_err(|e| OracleError::Internal(e.to_string()))?;

        // Update last submission time
        self.last_update
            .insert(&(submitter, market), current_time)
            .map_err(|e| OracleError::Internal(e.to_string()))?;

        // Increment submission count
        if let Some(mut info) = self
            .authorized_submitters
            .get(&submitter)
            .await
            .map_err(|e| OracleError::Internal(e.to_string()))?
        {
            info.submission_count = info.submission_count
                .checked_add(1)
                .ok_or_else(|| OracleError::ArithmeticOverflow {
                    operation: "submission count increment".to_string(),
                })?;
            self.authorized_submitters
                .insert(&submitter, info)
                .map_err(|e| OracleError::Internal(e.to_string()))?;
        }

        // Check if quorum is reached
        if submissions.len() as u32 >= config.min_quorum {
            // Calculate median price from submissions
            let median_price = calculate_median_price(&submissions)?;

            // Validate against TWAP
            self.validate_against_twap(market, median_price, current_time, &config)
                .await?;

            // Finalize the price
            let price_feed = PriceFeed {
                market,
                price: median_price,
                timestamp: current_time,
                source: format!("quorum_consensus_{}_submitters", submissions.len()),
                submitter: format!("{}_submitters", submissions.len()),
            };

            // Store in current prices
            self.prices
                .insert(&market, price_feed.clone())
                .map_err(|e| OracleError::Internal(e.to_string()))?;

            // Store in price history for TWAP
            let time_bucket = get_time_bucket(current_time);
            self.price_history
                .insert(&(market, time_bucket), price_feed)
                .map_err(|e| OracleError::Internal(e.to_string()))?;

            // Clear pending prices for this round
            self.pending_prices
                .remove(&(market, round))
                .map_err(|e| OracleError::Internal(e.to_string()))?;

            // Advance to next round
            self.current_round
                .insert(&market, round.checked_add(1).ok_or_else(|| {
                    OracleError::ArithmeticOverflow {
                        operation: "round increment".to_string(),
                    }
                })?)
                .map_err(|e| OracleError::Internal(e.to_string()))?;
        }

        Ok(())
    }

    /// Validate a price against the TWAP (Time-Weighted Average Price)
    /// Prevents price manipulation by checking deviation from historical average
    async fn validate_against_twap(
        &self,
        market: Market,
        price: u64,
        current_time: Timestamp,
        config: &OracleConfig,
    ) -> Result<(), OracleError> {
        // Calculate TWAP from price history
        let twap = self.calculate_twap(market, current_time, config.twap_window_seconds).await?;

        // If no TWAP available (first price), skip validation
        if twap == 0 {
            return Ok(());
        }

        // Check deviation from TWAP
        let deviation = calculate_deviation(twap, price);
        if deviation > config.max_deviation_percent {
            return Err(OracleError::ExcessiveDeviationFromTwap {
                deviation_percent: deviation,
                max_deviation_percent: config.max_deviation_percent,
            });
        }

        Ok(())
    }

    /// Calculate Time-Weighted Average Price over the specified window
    async fn calculate_twap(
        &self,
        market: Market,
        current_time: Timestamp,
        window_seconds: u64,
    ) -> Result<u64, OracleError> {
        // Convert window to time buckets
        let current_bucket = get_time_bucket(current_time);
        let window_buckets = window_seconds / 60; // Convert seconds to minute buckets
        let start_bucket = current_bucket.saturating_sub(window_buckets);

        let mut total_price: u64 = 0;
        let mut count: u64 = 0;

        // Iterate through price history buckets
        for bucket in start_bucket..current_bucket {
            if let Ok(Some(price_feed)) = self.price_history.get(&(market, bucket)).await {
                total_price = total_price.saturating_add(price_feed.price);
                count = count.saturating_add(1);
            }
        }

        // Calculate average (or return 0 if no history)
        if count == 0 {
            return Ok(0);
        }

        Ok(total_price / count)
    }

    /// Get a validated price for a market
    /// Returns error if price is stale or doesn't exist
    pub async fn get_validated_price(
        &self,
        market: Market,
        current_time: Timestamp,
    ) -> Result<PriceFeed, OracleError> {
        let config = self.config.get();

        let price_feed = self
            .prices
            .get(&market)
            .await
            .map_err(|e| OracleError::Internal(e.to_string()))?
            .ok_or(OracleError::NoPriceAvailable { market })?;

        // Check staleness
        let age_seconds = (current_time.micros() - price_feed.timestamp.micros()) / 1_000_000;
        if age_seconds > config.max_price_age_seconds {
            return Err(OracleError::StaleTimestamp {
                age_seconds,
                max_age_seconds: config.max_price_age_seconds,
            });
        }

        Ok(price_feed)
    }

    /// Get price without validation (for queries)
    pub async fn get_price(&self, market: Market) -> Result<Option<PriceFeed>, OracleError> {
        self.prices
            .get(&market)
            .await
            .map_err(|e| OracleError::Internal(e.to_string()))
    }
}

/// Calculate price deviation as a percentage
fn calculate_deviation(old_price: u64, new_price: u64) -> u32 {
    if old_price == 0 {
        return 0;
    }
    let diff = if new_price > old_price {
        new_price - old_price
    } else {
        old_price - new_price
    };
    ((diff * 100) / old_price) as u32
}

/// Calculate median price from a list of price submissions
/// Returns the median (middle value) to be resistant to outliers
fn calculate_median_price(submissions: &[PriceSubmission]) -> Result<u64, OracleError> {
    if submissions.is_empty() {
        return Err(OracleError::Internal("No submissions to calculate median".to_string()));
    }

    // Extract and sort prices
    let mut prices: Vec<u64> = submissions.iter().map(|s| s.price).collect();
    prices.sort();

    // Calculate median
    let len = prices.len();
    let median = if len % 2 == 0 {
        // Even number of elements: average the two middle values
        let mid = len / 2;
        prices[mid - 1]
            .checked_add(prices[mid])
            .and_then(|sum| sum.checked_div(2))
            .ok_or_else(|| OracleError::ArithmeticOverflow {
                operation: "median calculation".to_string(),
            })?
    } else {
        // Odd number of elements: take the middle value
        prices[len / 2]
    };

    Ok(median)
}

/// Get time bucket for TWAP calculation
/// Groups timestamps into 1-minute buckets for efficient TWAP computation
fn get_time_bucket(timestamp: Timestamp) -> u64 {
    // Convert to minutes (60 seconds = 60_000_000 microseconds)
    timestamp.micros() / 60_000_000
}
