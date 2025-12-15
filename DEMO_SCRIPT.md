# FlashDuel Wave-6 Demo Script

## Pre-Demo Setup Checklist

```bash
# 1. Ensure you have 4 terminals ready
# 2. Have the frontend running at http://localhost:5173
# 3. Have Conway testnet explorer open: https://linera.dev/explorer
```

---

## DEMO FLOW (2 minutes)

### STEP 1: Show the Architecture (15 seconds)

**SAY:** "FlashDuel uses 4 separate Linera chains that communicate via cross-chain messaging."

**SHOW:** Point to the TxFeed footer showing:
- Battle Chain (cyan)
- Oracle Chain (purple)
- Player Chain (green)
- Bot Chain (orange)

**SAY:** "Each battle requires 8 cross-chain messages to complete. The frontend can only TRIGGER actions - all coordination happens between contracts."

---

### STEP 2: Create a Battle (30 seconds)

**ACTION:**
1. Select "Easy Bot"
2. Predict "UP" on BTC
3. Set stake to 100 tokens
4. Click "Start Battle"

**SAY:** "When I create a battle, the frontend sends ONE operation to the Battle contract."

**POINT TO:** The Message Flow Diagram showing:
- Step 1: Battle → Bot (ChallengeRequest) ⏳ waiting

**SAY:** "The battle is now BLOCKED. It cannot proceed until the Bot chain responds."

---

### STEP 3: Watch Bot Accept (15 seconds)

**WAIT:** for status to change from "Pending" to "WaitingForStartPrice"

**SAY:** "The Bot chain received the challenge and sent back ChallengeAccepted. Now we're blocked waiting for the Oracle."

**POINT TO:** Message Flow showing steps 1-2 complete, step 3-4 in progress

---

### STEP 4: Oracle Provides Start Price (15 seconds)

**WAIT:** for status to change to "Active"

**SAY:** "The Oracle chain received a PriceRequest and sent back PriceResponse with the current BTC price. NOW the battle can start."

**POINT TO:**
- Start Price showing (from Oracle, NOT Binance)
- Countdown timer running
- Message Flow showing 4/8 complete

---

### STEP 5: During Countdown (30 seconds)

**SAY:** "For 60 seconds, the battle runs. The frontend is just polling - it cannot affect the outcome."

**POINT TO:**
- Live BTC price from Oracle (purple highlight)
- Your prediction vs Bot's prediction
- Countdown timer

**SAY:** "Notice the Bot made the OPPOSITE prediction. This happened via cross-chain message - the frontend never knew what the Bot would choose."

---

### STEP 6: Resolution (15 seconds)

**WHEN:** Countdown hits 0

**SAY:** "Now the frontend triggers resolution. But it can't SET the final price - it can only ask the Oracle."

**POINT TO:** Message Flow showing steps 5-6 in progress (Final PriceRequest/Response)

---

### STEP 7: Stats Recording (15 seconds)

**SAY:** "Winner is determined from Oracle prices ONLY. Now Battle sends results to both player chains."

**POINT TO:** Message Flow showing steps 7-8 (BattleResultNotification, StatsAcknowledged)

**SAY:** "Player chains acknowledge receipt. This proves full round-trip cross-chain coordination."

---

### STEP 8: Fully Settled (15 seconds)

**WHEN:** Status changes to "FullySettled"

**SAY:** "8 messages completed! This battle was IMPOSSIBLE without Linera's native cross-chain messaging."

**POINT TO:**
- "8/8 messages" indicator
- Final result (Won/Lost/Draw)
- TxFeed showing all message types

---

## KEY TALKING POINTS

### "Why couldn't this be single-chain?"

**ANSWER:** "The Battle contract's state machine BLOCKS at each step. It literally cannot transition to Active without receiving a PriceResponse message from Oracle chain. Single-chain deployment means no message sender, so battles would be stuck forever."

### "Couldn't the frontend fake this?"

**ANSWER:** "No. The frontend can't:
- Set the start_price (requires Oracle PriceResponse)
- Set opponent_prediction (requires Bot ChallengeAccepted)
- Calculate the winner (requires end_price from Oracle)

All these values come FROM MESSAGES, not from frontend parameters."

### "Why not just use Solana?"

**ANSWER:** "Solana has no native async cross-program messaging. You'd need CPIs which are synchronous and within a single transaction. Linera's prepare_message().send_to() + execute_message() pattern allows async coordination across blocks. It's fundamentally different."

### "Prove the chains are really separate"

**ACTION:** Click explorer links in TxFeed to show:
- Different chain IDs
- Different block heights
- Message entries in each chain's history

---

## RECOVERY SCRIPTS

### If Battle Gets Stuck

```bash
# Cancel the battle (only works if Pending)
curl -X POST "http://localhost:8080/chains/$BATTLE_CHAIN/applications/$BATTLE_APP" \
  -H "Content-Type: application/json" \
  -d '{"operation":{"CancelBattle":{"battle_id":0}}}'
```

### If Oracle Has No Price

```bash
# Manually submit a price
curl -X POST "http://localhost:8080/chains/$ORACLE_CHAIN/applications/$ORACLE_APP" \
  -H "Content-Type: application/json" \
  -d '{"operation":{"SubmitPrice":{"market":"BtcUsd","price":9700000,"source":"manual"}}}'
```

### If Service Crashes

```bash
# Restart the service
linera service --port 8080

# Refresh frontend - it will reconnect
```

---

## EMERGENCY: Pre-Recorded Demo

If live demo fails, show the 2-minute video backup at:
`/videos/flashduel_demo_backup.mp4`

The video shows:
1. Full 8-message flow
2. TxFeed activity
3. Message Flow diagram progression
4. Final settlement

---

## APPENDIX: Technical Proof Points

### Message Types (8 total)

| # | Direction | Message | Purpose |
|---|-----------|---------|---------|
| 1 | Battle → Bot | ChallengeRequest | Invite Bot to battle |
| 2 | Bot → Battle | ChallengeAccepted | Bot accepts with prediction |
| 3 | Battle → Oracle | PriceRequest(Start) | Get opening price |
| 4 | Oracle → Battle | PriceResponse(Start) | Opening price locked |
| 5 | Battle → Oracle | PriceRequest(Final) | Get closing price |
| 6 | Oracle → Battle | PriceResponse(Final) | Closing price, winner determined |
| 7 | Battle → Players | BattleResultNotification | Notify both players |
| 8 | Players → Battle | StatsAcknowledged | Confirm stats recorded |

### State Machine

```
Pending → WaitingForStartPrice → Active → WaitingForFinalPrice → WaitingForStatsAck → FullySettled
   ↓              ↓                           ↓                       ↓
[ChallengeAccepted] [PriceResponse]    [PriceResponse]     [StatsAck x2]
  from Bot          from Oracle          from Oracle        from Players
```

### Chain Configuration

```
Battle Chain: Manages battle state, sends/receives cross-chain messages
Oracle Chain: Stores BTC price, responds to PriceRequests
Bot Chain: AI opponent, accepts challenges, sends predictions
Player Chain: User stats, receives results, sends acknowledgments
```
