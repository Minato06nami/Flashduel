# FlashDuel Demo Script - 60 Second Skeptic Killer

## Purpose
This demo proves that FlashDuel REQUIRES Linera's cross-chain architecture. Without it, the game breaks - not performance degrades, it BREAKS.

## Setup (Before Demo Starts)

1. Run health check:
   ```bash
   ./scripts/pre_demo_check.bash
   ```
   Ensure ALL checks pass (green).

2. Open frontend in browser: `http://localhost:5173`

3. Open DevTools:
   - Network tab (to show no hidden POST endpoints)
   - Console tab (to show message logs if needed)

4. Have this script open for reference

## The Demo (60 seconds)

### [0:00-0:10] The Architecture Claim

**SAY:** "FlashDuel runs on 4 SEPARATE Linera chains. Not contracts - CHAINS."

**SHOW:**
- Point to ChainStatus component showing 4 distinct chain IDs:
  - Battle Chain: `8d58c815...`
  - Oracle Chain: `8837bf0a...`
  - Player Chain: `1f473b24...`
  - Bot Chain: `c41bf468...`

**SAY:** "Each is an independent blockchain. Let me prove they're not decorative."

---

### [0:10-0:20] Start a Battle - The Block

**SAY:** "I'll create a battle against the bot."

**DO:**
- Click "Start Battle" or "Challenge AI"
- Select stake amount (e.g., 100 tokens)
- Choose prediction (UP or DOWN)
- Submit

**SHOW:**
- Battle appears in list
- Status: `CREATED` or `PENDING`
- Text shows: "Waiting for Bot response..." or "Bot must accept challenge"

**SAY:** "Notice: The battle is BLOCKED. It cannot proceed until the Bot chain responds."

---

### [0:20-0:30] Cross-Chain Blocking - The Proof

**SAY:** "This is a REAL cross-chain message, not a mock."

**SHOW:**
- Point to battle status remaining in `CREATED`
- Show message flow diagram (if available) or explain:
  1. Battle Chain sent `ChallengeRequest` to Bot Chain
  2. BLOCKED until Bot Chain sends `ChallengeAccepted`
  3. Frontend has NO way to bypass this

**SAY:** "The frontend CANNOT make the bot accept. Only the Bot chain can send that message."

**SHOW:**
- Open DevTools Network tab
- Show only GraphQL READ queries
- No POST to `/accept-challenge` or similar

**SAY:** "No endpoint exists for the frontend to fake bot acceptance."

---

### [0:30-0:40] Oracle Integration - Second Block

**WAIT:** Battle status changes to `FULLY_STAKED` or `WAITING_FOR_START_PRICE`

**SAY:** "Bot accepted. Now we need the starting price from Oracle."

**SHOW:**
- Status: `FULLY_STAKED` or `WAITING_FOR_START_PRICE`
- Text: "Waiting for Oracle price..."
- Battle CANNOT start countdown yet

**SAY:** "Again, BLOCKED. Battle cannot start until Oracle chain sends the price."

**SHOW:**
- DevTools Network tab - still only GraphQL reads
- No POST to `/submit-price` or `/oracle/price`

**SAY:** "The frontend has NO authority to provide this price. Only Oracle chain can."

---

### [0:40-0:50] The State Transition - The Unlock

**WAIT:** Battle status changes to `ACTIVE`

**SAY:** "NOW the battle is active. The countdown started ONLY after Oracle's message."

**SHOW:**
- Status: `ACTIVE`
- Countdown timer running (60 seconds, 30 seconds, whatever is configured)
- Start price displayed: e.g., "$97,234.56"

**SAY:** "This price came from a cross-chain message. Let me prove it."

**DO:**
- Open DevTools Network tab again
- Show GraphQL queries polling for battle state
- Show NO POST requests that could have submitted the price

**SAY:** "See? Only reads. No writes. The frontend is read-only."

---

### [0:50-0:60] Why Linera - The Conclusion

**SAY:** "This is why FlashDuel REQUIRES Linera."

**EXPLAIN:**
1. **Token Sovereignty**: Your tokens live on YOUR chain. No contract can move them without your signature.
2. **Cross-Chain Blocking**: Battle MUST wait for Bot's acceptance. No bypass exists in code.
3. **Oracle Authority**: Only Oracle can set prices. Frontend has no authority.
4. **State Progression**: Each state transition requires a message from the correct chain.

**SAY:** "Remove any chain, the game breaks. Frontend can't cheat - it has no signing keys."

**OPTIONAL (if time):**
- Point to contract code on screen:
  ```rust
  // Line 183 in battle/src/contract.rs
  if message_source != oracle_chain.unwrap() {
      log::warn!("Rejected forged PriceResponse");
      return;
  }
  ```
- **SAY:** "Source verification. Messages are signed by source chain. Frontend can't forge them."

---

## Objection Handlers

### "Can't you just fake the messages?"

**ANSWER:** "Messages are cryptographically signed by the source chain. Frontend doesn't have signing keys for Bot or Oracle chains. Linera runtime rejects unsigned or incorrectly signed messages."

**SHOW (if needed):**
- Point to `.with_authentication()` in contract code
- Explain Linera's message authentication system

---

### "Why not just use a normal oracle?"

**ANSWER:** "Single-chain oracles can be front-run or manipulated by the contract owner. Cross-chain forces asynchronous design - Oracle lives on its own chain, independent of Battle. No single entity controls both."

**SHOW:**
- Explain Oracle chain is separate
- Different signing key, different owner
- Battle contract CANNOT call Oracle contract directly

---

### "What if Oracle goes down?"

**ANSWER:** "Battle times out after 30 seconds, stakes are automatically refunded. It's in the contract."

**SHOW (if needed):**
```rust
// Line 75 in battle/src/contract.rs
Operation::TimeoutOracleRequest { battle_id } => {
    self.timeout_oracle_request(battle_id).await
}
```

**EXPLAIN:** "Anyone can call `TimeoutOracleRequest` after deadline. It's permissionless. Refunds happen automatically."

---

### "This is just for show. You could simplify it."

**ANSWER:** "Simplifying means removing cross-chain messages. That removes the guarantee that Bot and Oracle are independent. You're back to trusting the Battle contract owner."

**EXPLAIN:**
- On Ethereum: Contract owner can change oracle address, manipulate prices
- On Linera: Oracle is a separate chain with its own owner
- Immutable architecture - can't be changed after deployment

---

## Backup: Code Walkthrough (if demo fails)

If frontend isn't working, walk through the code:

### 1. Show Message Flow in `battle/src/lib.rs`

```rust
pub enum Message {
    ChallengeRequest { ... },        // Battle → Bot
    ChallengeAccepted { ... },       // Bot → Battle
    PriceRequest { ... },            // Battle → Oracle
    PriceResponse { price, ... },    // Oracle → Battle
    StakeDeposit { amount, ... },    // Token → Battle
}
```

**EXPLAIN:** "These are cross-chain messages. Each requires the source chain to sign and send."

### 2. Show State Machine in `battle/src/contract.rs`

```rust
async fn handle_price_response(&mut self, battle_id: u64, price: u64, ...) {
    // ONLY code path that sets start_price
    battle.start_price = Some(price);
    battle.status = BattleStatus::Active;
}
```

**EXPLAIN:** "No operation can set `start_price`. Only `handle_price_response` message handler. This is called when Oracle sends a message."

### 3. Show Source Verification

```rust
// Line 183
let oracle_chain = self.state.get_oracle_chain();
if message_source != oracle_chain.unwrap() {
    log::warn!("Rejected forged PriceResponse");
    return;
}
```

**EXPLAIN:** "Source chain ID verification. If message doesn't come from configured Oracle chain, it's rejected."

---

## Success Criteria

At the end of 60 seconds, the audience should understand:

1. FlashDuel uses 4 separate Linera chains
2. Each chain has a specific role (Battle, Oracle, Player, Bot)
3. Battle progression requires messages from each chain
4. Frontend cannot bypass or fake these messages
5. This architecture is ONLY possible on Linera (or similar multi-chain systems)
6. Removing Linera breaks correctness, not just performance

---

## Notes

- Keep it fast - 10 seconds per section
- Show, don't just tell (open DevTools, point to code)
- Handle objections confidently with technical details
- If demo fails, fall back to code walkthrough
- End with: "This is not Linera optional. This is Linera mandatory."
