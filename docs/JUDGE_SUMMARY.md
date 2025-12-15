# FlashDuel: Why It REQUIRES Linera

## 30-Second Summary

FlashDuel is a prediction battle game where **removing Linera breaks correctness**.

Not performance. Not UX. **Correctness.**

The game uses 4 separate chains (Battle, Oracle, Player, Bot) where each enforces invariants that the others depend on. Cross-chain message blocking is the ONLY way to guarantee these invariants hold.

---

## The Architecture

```
┌──────────────┐      ChallengeRequest       ┌──────────────┐
│    PLAYER    │ ───────────────────────────▶│     BOT      │
│    CHAIN     │◀─────────────────────────── │    CHAIN     │
│   [Tokens]   │      ChallengeAccepted       │   [AI/ML]    │
└──────┬───────┘                              └──────────────┘
       │ StakeDeposit
       │
       ▼
┌──────────────┐       PriceRequest          ┌──────────────┐
│    BATTLE    │ ───────────────────────────▶│    ORACLE    │
│    CHAIN     │◀─────────────────────────── │    CHAIN     │
│   [Escrow]   │       PriceResponse          │   [Prices]   │
└──────────────┘                              └──────────────┘
```

**4 Chains, 4 Roles:**
1. **Battle Chain**: Escrow, state machine, resolution logic
2. **Oracle Chain**: Price feeds, timestamped data
3. **Player Chain**: Token custody, statistics
4. **Bot Chain**: AI opponent, auto-acceptance logic

---

## Three Proofs of Necessity

### Proof 1: Token Sovereignty

**INVARIANT:** "Your tokens can only move with your chain's signature"

**Why Linera Only:**
- On EVM: Contract can call `transferFrom(user, contract, amount)` after approval
  - User approved once, contract can transfer anytime
  - Contract owner can upgrade logic to steal approved tokens
  - No per-transaction consent

- On Linera: Cross-chain message required, which needs YOUR chain to propose
  - Token contract runs on YOUR chain
  - Only your chain can send `StakeDeposit` message
  - Battle chain CANNOT pull tokens - it can only receive messages
  - Each battle requires explicit message from your chain

**Code Evidence:**
```rust
// battle/src/contract.rs:154
Message::StakeDeposit { battle_id, amount, depositor } => {
    // SECURITY: Verify message came from depositor's chain
    if message_source != depositor {
        log::warn!("Rejected forged StakeDeposit");
        return;
    }
    self.handle_stake_deposit(battle_id, amount, depositor).await;
}
```

**Try to Break It:**
1. Battle contract tries to forge StakeDeposit → Signature verification fails
2. Frontend tries to submit via API → No operation exists, only messages
3. User approval exploited → No approval mechanism exists

**Verdict:** Token sovereignty is enforced by Linera's message architecture, not contract logic.

---

### Proof 2: Cross-Chain Blocking

**INVARIANT:** "Battle CANNOT start until Oracle sends price message"

**Why Linera Only:**
- On EVM: Contract can have fallback oracle, owner-set prices, or TWAP
  - Oracle interface can be mocked
  - Contract owner can change oracle address
  - No guarantee oracle is independent

- On Linera: Battle chain BLOCKS until PriceResponse message arrives
  - Oracle is a separate chain with different owner
  - Message MUST come from configured oracle chain ID
  - No fallback, no bypass, no override

**Code Evidence:**
```rust
// battle/src/contract.rs:466
async fn handle_price_response(&mut self, battle_id: u64, price: u64, ...) {
    // SECURITY: Verify message came from Oracle chain
    let oracle_chain = self.state.get_oracle_chain();
    if message_source != oracle_chain.unwrap() {
        log::warn!("Rejected forged PriceResponse");
        return;
    }

    // This is the ONLY code path that sets start_price
    battle.start_price = Some(price);
    battle.status = BattleStatus::Active;  // <-- ONLY way to activate
}
```

**State Machine:**
```
FULLY_STAKED → (BLOCKS HERE) → PriceResponse arrives → ACTIVE
```

No operation can transition from `FULLY_STAKED` to `ACTIVE`. Only the message handler can.

**Try to Break It:**
1. Frontend submits price → No operation or endpoint exists
2. Battle owner sets price manually → No such operation in contract
3. Use cached/stale price → Contract has no price storage except from messages

**Verdict:** Battle progression is gated by cross-chain messages, not contract calls.

---

### Proof 3: Frontend Has No Authority

**INVARIANT:** "Frontend is read-only, cannot forge messages or bypass state machine"

**Why Linera Only:**
- On EVM: Frontend submits transactions that call contract methods
  - User signs transaction, contract executes
  - If contract has bug, user can exploit
  - Frontend can craft malicious transaction data

- On Linera: Frontend can only call operations, messages come from chains
  - Operations are limited (see `battle/src/lib.rs:228`)
  - Messages require source chain signatures
  - Frontend has no signing keys for Bot/Oracle chains

**Code Evidence:**
```rust
// battle/src/lib.rs:228
pub enum Operation {
    CreateBattle { ... },      // User can create
    ResolveBattle { ... },     // User can trigger resolution
    CancelBattle { ... },      // User can cancel early
    TimeoutBattle { ... },     // Anyone can timeout
    TimeoutOracleRequest { ... }, // Anyone can timeout oracle
    Configure { ... },         // Admin only
}
```

Notice what's MISSING:
- ❌ `AcceptChallenge` - Only Bot chain can send `ChallengeAccepted` message
- ❌ `SubmitPrice` - Only Oracle chain can send `PriceResponse` message
- ❌ `DepositStake` - Only Player chain can send `StakeDeposit` message
- ❌ `SetWinner` - Determined automatically from Oracle prices

**Try to Break It:**
1. Open DevTools Network tab during demo
2. Look for POST to `/accept-challenge` or `/submit-price`
3. Only GraphQL reads exist for polling state
4. No write operations exposed

**Verdict:** Frontend is a view of on-chain state, not an authority.

---

## Comparison: Single-Chain Implementation

**Question:** "Why not deploy all 4 contracts on one chain?"

**Answer:** Then you lose the guarantees.

### Single-Chain FlashDuel (Hypothetical)

```
┌─────────────────────────────────┐
│      Ethereum / Solana          │
│                                 │
│  ┌──────────┐  ┌──────────┐    │
│  │  Battle  │  │  Oracle  │    │
│  │ Contract │  │ Contract │    │
│  └──────────┘  └──────────┘    │
│       ▲              ▲          │
│       │              │          │
│       │ (contract calls)        │
│       │              │          │
│  ┌────┴──────┐  ┌────┴──────┐  │
│  │  Player   │  │    Bot    │  │
│  │ Contract  │  │ Contract  │  │
│  └───────────┘  └───────────┘  │
└─────────────────────────────────┘
```

**What Breaks:**

1. **Token Sovereignty**
   - Player contract can have `transferFrom` approval
   - Battle contract can pull tokens anytime
   - User loses per-battle consent

2. **Oracle Independence**
   - Battle contract can call Oracle contract directly
   - Owner can upgrade Battle to use fake oracle
   - No guarantee of Oracle neutrality

3. **Bot Independence**
   - Battle contract can call Bot contract directly
   - Owner can make Bot always lose
   - No guarantee of fair opponent

4. **Synchronous Execution**
   - All contract calls happen in same transaction
   - No async blocking - frontend can skip steps
   - State transitions are not gated by external chains

**Verdict:** Single-chain = all contracts trust the deployer. Multi-chain = contracts trust each other, not deployer.

---

## The Linera Advantage: Message-Based Blocking

### How It Works

1. **Message Send (Async)**
   ```rust
   self.runtime
       .prepare_message(Message::PriceRequest { battle_id, market, ... })
       .with_authentication()
       .send_to(oracle_chain);
   ```
   - Battle chain sends message to Oracle chain
   - Signed by Battle chain's key
   - Delivered asynchronously

2. **Battle State BLOCKS**
   ```rust
   battle.status = BattleStatus::FullyStaked; // Waiting for Oracle
   // Cannot transition to Active until PriceResponse arrives
   ```

3. **Message Receive (Gated)**
   ```rust
   async fn execute_message(&mut self, message: Message) {
       let message_source = self.runtime.message_origin_chain_id();
       // Verify source chain ID
       if message_source != expected_chain {
           return; // Reject forged message
       }
       // Process message and update state
   }
   ```

**Key Property:** State transition requires external chain to send message. No bypass exists.

---

## Invariants Enforced by Architecture

### Invariant 1: Escrow Safety
**Statement:** "Stakes are only released to winner determined by Oracle prices"

**Enforcement:**
- Battle chain holds stakes (received via `StakeDeposit` messages)
- Winner calculated ONLY from `start_price` and `end_price` (set by Oracle messages)
- Settlement messages sent automatically, no manual override

**Code:** `battle/src/contract.rs:610-631` (calculate_winner function)

---

### Invariant 2: Price Integrity
**Statement:** "Prices come from Oracle chain only, never from user input"

**Enforcement:**
- `handle_price_response` verifies `message_source == oracle_chain`
- No operation exists to set prices manually
- Frontend has no authority to submit prices

**Code:** `battle/src/contract.rs:183-194` (source verification)

---

### Invariant 3: Bot Fairness
**Statement:** "Bot acceptance/rejection is determined by Bot chain logic, not Battle"

**Enforcement:**
- Battle sends `ChallengeRequest` to Bot chain
- Bot chain runs strategy logic to decide
- `ChallengeAccepted` message source verified

**Code:** `bot/src/contract.rs:176-235` (handle_challenge_request)

---

### Invariant 4: State Machine Integrity
**Statement:** "State transitions follow strict sequence, no skipping"

**Enforcement:**
```
CREATED → (StakeDeposit from both) → FULLY_STAKED
FULLY_STAKED → (PriceResponse:Start) → ACTIVE
ACTIVE → (time expires + ResolveBattle) → WAITING_FOR_FINAL_PRICE
WAITING_FOR_FINAL_PRICE → (PriceResponse:Final) → RESOLVED → SETTLED
```

Each arrow requires a specific message. No operation can skip.

**Code:** `battle/src/lib.rs:96-152` (BattleStatus enum with comments)

---

## Try to Break It: Attack Scenarios

### Attack 1: Steal Tokens
**Goal:** Get someone else's staked tokens

**Attempts:**
1. Forge `StakeDeposit` from victim's chain
   - ❌ Message source verification rejects it
2. Call operation to transfer tokens
   - ❌ No such operation exists
3. Upgrade Battle contract to steal
   - ❌ Linera contracts are immutable after deployment

**Verdict:** Tokens are safe on Player chain until explicit message sent.

---

### Attack 2: Manipulate Prices
**Goal:** Set fake price to win battle

**Attempts:**
1. Submit price via frontend
   - ❌ No operation or endpoint exists
2. Forge `PriceResponse` message
   - ❌ Source verification rejects messages not from Oracle chain
3. Compromise Oracle chain
   - ❌ Oracle chain has different owner/keys, isolated

**Verdict:** Prices are authoritative from Oracle only.

---

### Attack 3: Force Bot to Accept
**Goal:** Make Bot accept rigged battle

**Attempts:**
1. Forge `ChallengeAccepted` message
   - ❌ Source verification rejects messages not from Bot chain
2. Call operation to accept for Bot
   - ❌ No such operation exists
3. Deploy fake Bot chain
   - ❌ Battle configured with specific Bot chain ID at deployment

**Verdict:** Bot acceptance is autonomous, cannot be forced.

---

### Attack 4: Skip State Transitions
**Goal:** Go from CREATED directly to ACTIVE

**Attempts:**
1. Call operation to set status
   - ❌ No operation to set status directly
2. Submit all messages at once
   - ❌ State machine checks current status before transitions
   - ❌ Message handlers reject invalid state transitions

**Verdict:** State machine enforces strict sequence.

---

## Comparison with Other Chains

| Feature | Ethereum | Solana | Linera (FlashDuel) |
|---------|----------|--------|---------------------|
| Token custody | Contract holds | Program holds | User's chain holds |
| Oracle integration | Contract call | Program call | Cross-chain message |
| Bot independence | Same contract | Same program | Separate chain |
| State blocking | No (synchronous) | No (synchronous) | Yes (async messages) |
| Immutability | Upgradeable proxy | Upgradeable program | Immutable microchains |
| Frontend authority | Signs transactions | Signs transactions | Read-only view |

**Key Difference:** Linera's microchain architecture makes components independent by default.

---

## Summary: Why Linera is Mandatory

1. **Token Sovereignty**: Your chain, your tokens, your control
   - Linera: Each message requires your chain's signature
   - Others: Approval gives permanent access

2. **Cross-Chain Blocking**: State transitions gated by external chains
   - Linera: Battle BLOCKS until Oracle sends message
   - Others: Contract can have fallback or manual override

3. **Component Independence**: Oracle and Bot are separate chains
   - Linera: Different owners, different keys, cannot be controlled by Battle
   - Others: All contracts controlled by same deployer

4. **Immutable Architecture**: Guarantees hold forever
   - Linera: Contracts cannot be upgraded, chain IDs fixed at deployment
   - Others: Proxy patterns allow logic changes

**Verdict:** FlashDuel's correctness depends on Linera's multi-chain message architecture. Removing it breaks the game's fundamental guarantees.

---

## For Judges

**Question to Ask Yourself:**
"Can FlashDuel be built on Ethereum with the same guarantees?"

**Answer:**
- Same UX? Maybe (with centralized backend)
- Same performance? No (12s blocks vs sub-second)
- **Same correctness guarantees? NO**

Token sovereignty, oracle independence, and bot fairness ALL depend on separate chains with different owners. Single-chain implementations centralize trust.

**This is not "better with Linera."**
**This is "only correct with Linera."**

---

## Resources

- Architecture Diagrams: `/docs/ESCROW_FLOW_DIAGRAM.md`
- Code References: `/battle/src/contract.rs`, `/oracle/src/contract.rs`
- Demo Script: `/docs/DEMO_SCRIPT.md`
- Invariants: `/docs/INVARIANTS.md`
