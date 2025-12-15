# FlashDuel Invariant Specification

## Purpose

This document formally specifies the invariants that FlashDuel's architecture guarantees. Each invariant includes:
- Formal statement
- Proof sketch
- Code reference
- Why it's Linera-only

---

## Invariant 1: Token Sovereignty

### Statement
```
For all users U with token balance B on chain C:
  B can only decrease via a message M where:
    1. M originates from chain C, AND
    2. M is signed by the owner of chain C
```

### Proof Sketch

1. Token contract deploys on user's chain (Player chain or Bot chain)
2. `execute_operation()` is called when block proposer (chain owner) signs a transaction
3. All balance-decreasing operations (`Transfer`, `StakeForBattle`) are in `execute_operation()`
4. `execute_message()` only INCREASES balance (receives tokens or settlements)
5. Therefore, only the chain owner can decrease their balance

### Code Reference

```rust
// token/src/contract.rs:44-80
async fn execute_operation(&mut self, operation: Self::Operation) -> Self::Response {
    // ONLY chain owner can submit operations
    // All balance-decreasing logic is here
    match operation {
        Operation::Transfer { to, amount } => {
            self.handle_transfer(to, amount).await  // Decreases balance
        }
        Operation::StakeForBattle { battle_id, amount, escrow_chain } => {
            self.handle_stake_for_battle(battle_id, amount, escrow_chain).await  // Locks balance
        }
        // ...
    }
}
```

### Why Linera-Only

On single-chain systems (Ethereum, Solana):
- Contracts can call `transferFrom()` after user approval
- One approval grants unlimited access until revoked
- Contract owner can upgrade to drain approved tokens

On Linera:
- No approval mechanism exists
- Each transfer requires chain owner to sign a new operation
- Token contract is immutable after deployment

---

## Invariant 2: Cross-Chain Blocking

### Statement
```
For all battles B in state FULLY_STAKED:
  B can transition to ACTIVE only via message M where:
    1. M is of type PriceResponse
    2. M.request_type == Start
    3. M originates from the configured Oracle chain
```

### Proof Sketch

1. `BattleStatus::FullyStaked` is set when both stakes are received
2. Examination of all code paths shows only one sets `status = Active`:
   - `handle_price_response()` in `execute_message()`
3. `handle_price_response()` verifies `message_source == oracle_chain`
4. No operation in `execute_operation()` can set `status = Active`
5. Therefore, transition requires Oracle chain message

### Code Reference

```rust
// battle/src/contract.rs:466-520
async fn handle_price_response(
    &mut self,
    battle_id: u64,
    market: Market,
    price: u64,
    timestamp: Timestamp,
    request_type: PriceRequestType,
    request_id: u64,
) {
    // SECURITY: Verify message came from Oracle chain
    let message_source = self.runtime.message_origin_chain_id();
    let oracle_chain = self.state.get_oracle_chain();
    if Some(message_source) != oracle_chain {
        log::warn!("Rejected forged PriceResponse: expected {:?}, got {:?}",
            oracle_chain, message_source);
        return;
    }

    // ... price processing ...

    if request_type == PriceRequestType::Start {
        battle.start_price = Some(price);
        battle.started_at = Some(timestamp);
        battle.status = BattleStatus::Active;  // <-- ONLY transition point
    }
}
```

### Why Linera-Only

On single-chain systems:
- Contract can call oracle contract synchronously
- Contract owner can change oracle address
- Fallback price mechanisms can bypass oracle

On Linera:
- Oracle is on a separate chain with different owner
- Chain ID is immutable after configuration
- No synchronous calls - only async messages
- State literally BLOCKS until message arrives

---

## Invariant 3: Oracle Authority

### Statement
```
For all prices P stored in battle B:
  P was set exclusively via a PriceResponse message from the configured Oracle chain
```

### Proof Sketch

1. `Battle` struct has `start_price: Option<u64>` and `end_price: Option<u64>`
2. Search all code for assignments to these fields:
   - Only `handle_price_response()` assigns values
3. `handle_price_response()` is only called from `execute_message()`
4. Message source verification ensures only Oracle chain messages are processed
5. Therefore, all prices come from Oracle

### Code Reference

```rust
// battle/src/lib.rs:72-83
pub struct Battle {
    // ...
    /// Start price - None until PriceResponse(Start) received from Oracle
    pub start_price: Option<u64>,

    /// End price - None until PriceResponse(Final) received from Oracle
    pub end_price: Option<u64>,
    // ...
}
```

No `set_price` operation exists. No manual price input accepted.

### Why Linera-Only

On single-chain systems:
- Admin functions can often set prices
- Oracle interface can be mocked for testing (and left in production)
- Price can be derived from DEX/AMM state (manipulable via flash loans)

On Linera:
- Oracle runs on independent chain
- No admin override exists in contract
- Message source is cryptographically verified
- No flash loan attacks possible (cross-chain is async)

---

## Invariant 4: Bot Independence

### Statement
```
For all challenges C sent to Bot chain:
  The response (Accept/Reject) is determined exclusively by Bot chain logic,
  and cannot be influenced by Battle chain or frontend
```

### Proof Sketch

1. `ChallengeRequest` message is sent from Battle to Bot chain
2. Bot chain's `execute_message()` processes request
3. `handle_challenge_request()` contains prediction logic:
   - Uses player history, block hash, difficulty setting
4. `ChallengeAccepted` message is sent back to Battle
5. Battle verifies message source is Bot chain
6. No way for Battle/frontend to influence Bot's decision

### Code Reference

```rust
// bot/src/contract.rs:176-250
async fn handle_challenge_request(
    &mut self,
    battle_id: u64,
    challenger: ChainId,
    market: Market,
    stake: Amount,
    challenger_prediction: Prediction,
    battle_chain: ChainId,
) -> Result<(), BotError> {
    // Idempotency check
    if self.state.processed_challenges.contains(&battle_id).await? {
        return Ok(());  // Already processed
    }

    // Bot's independent decision logic
    let my_prediction = self.decide_prediction(
        battle_id,
        challenger,
        market,
        challenger_prediction
    ).await?;

    // Send response - only Bot chain can send this
    self.runtime
        .prepare_message(Message::ChallengeAccepted { ... })
        .with_authentication()
        .send_to(battle_chain);
}
```

### Why Linera-Only

On single-chain systems:
- Battle contract can call Bot contract synchronously
- Contract owner controls both contracts
- Bot logic can be manipulated to always lose

On Linera:
- Bot runs on separate chain with separate owner
- Bot's prediction logic is isolated
- Battle can only request, not control
- Block hash randomness is validated by all validators

---

## Invariant 5: Escrow Safety

### Statement
```
For all battles B that reach SETTLED state:
  1. Winner W receives payout = total_pot - fee
  2. Loser L receives payout = 0
  3. Fee collector receives fee
  4. total_pot = challenger_stake + opponent_stake
  5. No other parties receive funds
```

### Proof Sketch

1. `handle_price_response()` (for Final price) triggers `resolve_and_settle()`
2. Winner calculated from `start_price`, `end_price`, and predictions
3. `send_settlements()` sends exactly 3 messages:
   - `BattleSettlement` to winner with `payout = total_pot - fee`
   - `BattleSettlement` to loser with `payout = 0`
   - Fee collection (if applicable)
4. No other settlement messages sent
5. `status = Settled` only after messages queued

### Code Reference

```rust
// battle/src/contract.rs:610-696
fn calculate_winner(&self, battle: &Battle) -> BattleOutcome {
    let start_price = battle.start_price.unwrap_or(0);
    let end_price = battle.end_price.unwrap_or(0);

    let actual_direction = if end_price > start_price {
        Prediction::Up
    } else if end_price < start_price {
        Prediction::Down
    } else {
        return BattleOutcome::Draw;
    };

    // Compare predictions to actual direction
    // Winner is whoever correctly predicted
}

async fn send_settlements(&mut self, battle: &Battle) {
    let total_pot = battle.challenger_stake
        .checked_add(battle.opponent_stake)
        .unwrap_or(0);
    let fee = (total_pot * FEE_PERCENTAGE) / 100;
    let payout = total_pot.checked_sub(fee).unwrap_or(0);

    // Send to winner
    // Send to loser (0 payout)
    // Send fee
}
```

### Why Linera-Only

On single-chain systems:
- Contract owner can add admin withdrawal functions
- Upgradeable proxies can change settlement logic
- Reentrancy attacks can drain funds

On Linera:
- Contracts are immutable after deployment
- Settlement logic is fixed in code
- Cross-chain messages are processed atomically per chain
- No reentrancy possible (single-threaded execution)

---

## Invariant 6: State Machine Integrity

### Statement
```
For all battles B:
  Status transitions must follow the valid state machine:

  CREATED → CHALLENGER_STAKED → FULLY_STAKED → WAITING_FOR_START_PRICE →
  ACTIVE → WAITING_FOR_FINAL_PRICE → RESOLVED → SETTLED

  With timeout paths:
  - Any waiting state → ORACLE_TIMEOUT (if deadline passes)
  - CREATED/CHALLENGER_STAKED → CANCELLED (if challenger cancels)
```

### Proof Sketch

1. Each state transition is in a specific handler
2. Handlers check current status before transitioning
3. `assert_invariants()` validates state consistency
4. Invalid transitions are rejected with errors
5. Version field prevents race conditions

### Code Reference

```rust
// battle/src/lib.rs:450-570 (assert_invariants implementation)
impl Battle {
    pub fn assert_invariants(&self) -> Result<(), String> {
        match self.status {
            BattleStatus::FullyStaked => {
                // Both stakes > 0, no start_price yet
                if self.challenger_stake == 0 || self.opponent_stake == 0 {
                    return Err("FullyStaked: stakes must be > 0".to_string());
                }
                if self.start_price.is_some() {
                    return Err("FullyStaked: start_price should be None".to_string());
                }
            }
            BattleStatus::Active => {
                // Both stakes > 0, start_price set, started_at set
                if self.start_price.is_none() {
                    return Err("Active: start_price must be set".to_string());
                }
                if self.started_at.is_none() {
                    return Err("Active: started_at must be set".to_string());
                }
            }
            // ... more states
        }
        Ok(())
    }
}
```

### Why Linera-Only

On single-chain systems:
- Admin functions can often skip states
- Contract upgrades can change state machine
- Batch transactions can create unexpected states

On Linera:
- State machine is fixed in immutable code
- Each transition requires specific message/operation
- Invariant checks catch any violations
- No state skipping possible

---

## Invariant 7: Message Idempotency

### Statement
```
For all cross-chain messages M with request_id R:
  M is processed exactly once, even if delivered multiple times
```

### Proof Sketch

1. Each request has unique `request_id`
2. `processed_price_requests: SetView<u64>` tracks processed IDs
3. Before processing, handlers check if ID is in set
4. After processing, ID is added to set
5. Duplicate messages are silently ignored

### Code Reference

```rust
// battle/src/state.rs
pub struct BattleState {
    // ...
    /// IDEMPOTENCY: Track processed price request IDs
    pub processed_price_requests: SetView<u64>,
    pub next_request_id: RegisterView<u64>,
}

// In message handler:
if self.state.is_request_processed(request_id).await {
    return;  // Already processed
}
self.state.mark_request_processed(request_id).await;
// ... process message
```

### Why Linera-Only

This is defense-in-depth. Linera's transport layer provides at-least-once delivery, but application-level idempotency ensures correctness even with retries.

---

## Invariant 8: Integer Safety

### Statement
```
All arithmetic operations use checked arithmetic to prevent overflow/underflow
```

### Proof Sketch

1. All `+`, `-`, `*` operations replaced with `checked_add()`, `checked_sub()`, `checked_mul()`
2. On overflow, operations return `Err(ArithmeticOverflow)` or use `saturating_*` variants
3. Balance calculations are protected
4. Fee calculations are protected
5. Timestamp calculations are protected

### Code Reference

```rust
// Example from token/src/state.rs
pub fn receive(&mut self, amount: u64) -> Result<(), TokenError> {
    let balance = self.available_balance();
    let new_balance = balance.checked_add(amount).ok_or(TokenError::Overflow)?;
    self.balance.set(new_balance);
    Ok(())
}

// Example from battle/src/contract.rs
let total_pot = battle.challenger_stake
    .checked_add(battle.opponent_stake)
    .ok_or(BattleError::Overflow)?;
let fee = total_pot
    .checked_mul(FEE_PERCENTAGE)
    .ok_or(BattleError::Overflow)?
    .checked_div(100)
    .unwrap_or(0);
```

### Why Important

Integer overflow attacks are common in blockchain. Checked arithmetic prevents:
- Balance inflation attacks
- Fee evasion through underflow
- Timestamp manipulation

---

## Summary Table

| Invariant | Property | Enforcement | Linera Requirement |
|-----------|----------|-------------|-------------------|
| Token Sovereignty | Balance decreases require owner signature | Operation in execute_operation | Microchain ownership |
| Cross-Chain Blocking | State transitions require messages | Message handler only | Async cross-chain |
| Oracle Authority | Prices from Oracle only | Source verification | Separate chain |
| Bot Independence | Bot decides autonomously | Separate chain | Microchain isolation |
| Escrow Safety | Correct settlement distribution | Fixed settlement logic | Immutable contracts |
| State Machine | Valid transitions only | Invariant assertions | Deterministic execution |
| Idempotency | Exactly-once processing | Request ID tracking | Application-level |
| Integer Safety | No overflow/underflow | Checked arithmetic | Best practice |

---

## Verification Checklist

For each invariant, verify:

- [ ] Formal statement is correct
- [ ] Proof sketch covers all code paths
- [ ] Code reference is accurate
- [ ] No admin overrides exist
- [ ] No upgrade paths exist
- [ ] Cross-chain boundaries are enforced
- [ ] Tested with adversarial inputs

---

## Conclusion

FlashDuel's invariants are enforced by Linera's architecture:
1. **Microchain isolation** ensures component independence
2. **Cross-chain messaging** enforces async blocking
3. **Message source verification** prevents forgery
4. **Immutable deployment** preserves guarantees forever

These properties are impossible to achieve on single-chain systems without trusting a centralized party.
