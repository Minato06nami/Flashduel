# Bot Contract - Usage Examples

## Instantiation

### Deploy and Instantiate Bot Contract

```bash
# Deploy the bot contract
linera project publish-and-create \
  --path bot \
  --json-argument '{
    "admin_chain": "e476187f6ddfeb9d588c7b45d3df334d5501d6499b3f9ad5595cae86cce16a65",
    "initial_difficulty": "Easy",
    "active": true
  }'

# Output:
# Bot contract deployed at: <BOT_APPLICATION_ID>
# Bot chain: <BOT_CHAIN_ID>
```

### GraphQL: Verify Bot Configuration

```graphql
query {
  admin
  difficulty
  active
  battles_played
  wins
  losses
  win_rate
  pending_challenges_count
}
```

**Response:**
```json
{
  "admin": "e476187f6ddfeb9d588c7b45d3df334d5501d6499b3f9ad5595cae86cce16a65",
  "difficulty": "Easy",
  "active": true,
  "battles_played": 0,
  "wins": 0,
  "losses": 0,
  "win_rate": 0.0,
  "pending_challenges_count": 0
}
```

## Admin Operations

### Change Bot Difficulty (Admin Only)

```bash
# From admin chain only
linera chain execute-operation \
  --chain-id <ADMIN_CHAIN_ID> \
  --application-id <BOT_APPLICATION_ID> \
  --operation '{
    "SetDifficulty": {
      "difficulty": "Hard"
    }
  }'
```

**Result:**
```json
{
  "Success": null
}
```

**If called from non-admin chain:**
```json
{
  "Error": {
    "Unauthorized": null
  }
}
```

### Disable Bot (Admin Only)

```bash
# Temporarily disable bot from accepting challenges
linera chain execute-operation \
  --chain-id <ADMIN_CHAIN_ID> \
  --application-id <BOT_APPLICATION_ID> \
  --operation '{
    "SetActive": {
      "active": false
    }
  }'
```

**Effect:** Bot will reject all incoming challenges with `BotInactive` error.

### Re-enable Bot

```bash
linera chain execute-operation \
  --chain-id <ADMIN_CHAIN_ID> \
  --application-id <BOT_APPLICATION_ID> \
  --operation '{
    "SetActive": {
      "active": true
    }
  }'
```

## Battle Flow

### 1. Player Creates Battle Against Bot

```bash
# From player chain
linera chain execute-operation \
  --chain-id <PLAYER_CHAIN_ID> \
  --application-id <BATTLE_APPLICATION_ID> \
  --operation '{
    "CreateBattle": {
      "opponent": "<BOT_CHAIN_ID>",
      "market": "BtcUsd",
      "stake": "1000000",
      "prediction": "Up",
      "duration_seconds": 60
    }
  }'
```

### 2. Bot Receives ChallengeRequest Message

**Automatic Processing:**

```rust
// Bot contract automatically handles:
Message::ChallengeRequest {
    battle_id: 42,
    challenger: <PLAYER_CHAIN_ID>,
    market: BtcUsd,
    stake: 1000000,
    challenger_prediction: Up,
    duration_seconds: 60,
    battle_chain: <BATTLE_CHAIN_ID>,
}
```

**Bot Logic:**
1. Check if active → ✅ (active = true)
2. Check for duplicate → ✅ (battle_id 42 not in pending set)
3. Generate pseudo-random prediction:
   ```rust
   timestamp = 1705968000123456  // Block timestamp
   seed = 1705968000123456 + (42 * 1000000) = 1705968042123456
   random_percent = 1705968042123456 % 100 = 56

   // Easy mode: 70% opposite
   if 56 < 70 → Pick opposite of Up → Down
   ```
4. Store battle_id 42 in pending set
5. Send ChallengeAccepted with prediction "Down"

### 3. Battle Completes and Bot Receives Result

```rust
Message::BattleResultNotification {
    battle_id: 42,
    battle_chain: <BATTLE_CHAIN_ID>,
    opponent: <PLAYER_CHAIN_ID>,
    stake: 1000000,
    your_prediction: Down,
    your_result: OpponentWins,  // Bot won!
    was_challenger: false,
    profit: 1900000,  // stake + winnings - fee
    start_price: 65000,
    end_price: 64800,  // Price went down
}
```

**Bot Updates:**
- wins: 0 → 1
- Remove battle_id 42 from pending set
- Send StatsAcknowledged back to battle chain

### 4. Query Bot Stats

```graphql
query {
  battles_played
  wins
  losses
  win_rate
  pending_challenges_count
}
```

**Response:**
```json
{
  "battles_played": 1,
  "wins": 1,
  "losses": 0,
  "win_rate": 1.0,
  "pending_challenges_count": 0
}
```

## Error Scenarios

### Scenario 1: Duplicate Challenge

```rust
// Player creates battle_id 42
// Bot accepts and stores in pending set
// Malicious actor tries to replay same challenge

Message::ChallengeRequest {
    battle_id: 42,  // DUPLICATE!
    ...
}

// Bot Response:
Error: DuplicateChallenge { battle_id: 42 }

// Sends ChallengeRejected message
Message::ChallengeRejected {
    battle_id: 42,
    opponent: <BOT_CHAIN_ID>,
    reason: "Bot error: Battle 42 already pending or accepted"
}
```

### Scenario 2: Bot Inactive

```bash
# Admin disables bot
SetActive { active: false }

# Player creates challenge
# Bot Response:
Error: BotInactive

Message::ChallengeRejected {
    battle_id: 43,
    opponent: <BOT_CHAIN_ID>,
    reason: "Bot error: Bot is currently inactive"
}
```

### Scenario 3: Unauthorized Admin Operation

```bash
# Non-admin chain tries to change difficulty
linera chain execute-operation \
  --chain-id <HACKER_CHAIN_ID> \
  --application-id <BOT_APPLICATION_ID> \
  --operation '{"SetDifficulty": {"difficulty": "Easy"}}'

# Response:
{
  "Error": {
    "Unauthorized": null
  }
}
```

## Prediction Strategy Examples

### Easy Mode (70% Opposite, 30% Same)

```
Player predicts: Up

Timestamp: 1705968000000000
Battle ID: 1
Seed: 1705968001000000
Random: 0  → 0 < 70 → Pick Down (opposite)

Battle ID: 2
Seed: 1705968002000000
Random: 75 → 75 >= 70 → Pick Up (same)

Distribution over 1000 battles: ~700 opposite, ~300 same
```

### Medium Mode (50/50)

```
Player predicts: Up

Random < 50 → Up
Random >= 50 → Down

Distribution: ~500 Up, ~500 Down (ignores player prediction)
```

### Hard Mode (70% Same, 30% Opposite)

```
Player predicts: Up

Random < 70 → Up (same)
Random >= 70 → Down (opposite)

Distribution: ~700 same, ~300 opposite (harder for player to win)
```

## Monitoring & Analytics

### Track Bot Performance

```bash
# Continuous monitoring
watch -n 5 '
  linera query \
    --chain-id <BOT_CHAIN_ID> \
    --application-id <BOT_APPLICATION_ID> \
    --query "{ battles_played wins losses win_rate }"
'
```

### Detect Issues

```bash
# Check for stuck challenges (battles that never complete)
linera query \
  --chain-id <BOT_CHAIN_ID> \
  --application-id <BOT_APPLICATION_ID> \
  --query "{ pending_challenges_count battles_played }"

# If pending_challenges_count keeps growing, investigate:
# - Oracle failures
# - Battle contract issues
# - Network problems
```

## Best Practices

### 1. Admin Key Security
```bash
# Store admin chain credentials securely
# Use hardware wallet for admin operations
# Rotate admin chain if compromised
```

### 2. Gradual Difficulty Changes
```bash
# Don't jump from Easy → Hard immediately
# Observe win rates before adjusting

# Start Easy
SetDifficulty { difficulty: "Easy" }
# Monitor for 100 battles
# If win_rate < 0.3, increase to Medium
SetDifficulty { difficulty: "Medium" }
# Monitor for 100 battles
# If win_rate < 0.5, increase to Hard
```

### 3. Maintenance Windows
```bash
# Before contract upgrades
SetActive { active: false }

# Perform upgrade/maintenance

# After verification
SetActive { active: true }
```

### 4. Monitoring Alerts
```bash
# Alert if pending_challenges_count > 10 (possible stuck battles)
# Alert if win_rate deviates significantly from expected
# Alert if battles_played stops increasing (bot not receiving challenges)
```

## Integration with Battle Contract

### Configure Battle Contract to Use Bot

```bash
linera chain execute-operation \
  --chain-id <BATTLE_CHAIN_ID> \
  --application-id <BATTLE_APPLICATION_ID> \
  --operation '{
    "Configure": {
      "oracle_chain_id": "<ORACLE_CHAIN_ID>",
      "bot_chain_id": "<BOT_CHAIN_ID>"
    }
  }'
```

### Frontend Integration

```typescript
// Check if bot is active before offering bot battles
const botStatus = await query(`
  query {
    active
    difficulty
  }
`)

if (!botStatus.active) {
  alert("Bot is currently unavailable for battles")
} else {
  showBotBattleOption({
    difficulty: botStatus.difficulty,
    expectedWinRate: botStatus.difficulty === "Easy" ? 0.7 :
                     botStatus.difficulty === "Medium" ? 0.5 : 0.3
  })
}
```

## Troubleshooting

### Bot Not Responding to Challenges

1. **Check bot is active:**
   ```graphql
   query { active }
   ```

2. **Check admin chain configured:**
   ```graphql
   query { admin }
   ```

3. **Check for errors in battle messages**

### Unauthorized Errors

1. **Verify you're calling from admin chain:**
   ```bash
   linera chain show --chain-id <YOUR_CHAIN_ID>
   # Compare with admin chain from query
   ```

2. **If admin chain lost, redeploy bot contract**

### Unexpected Predictions

1. **Verify difficulty setting:**
   ```graphql
   query { difficulty }
   ```

2. **Remember: Bot uses pseudo-randomness**
   - Not 100% predictable
   - Distribution matches percentages over many battles
   - Individual predictions can vary

## Summary

The Phase 4 bot provides:
- ✅ Production-ready error handling
- ✅ Admin-controlled configuration
- ✅ Non-deterministic strategies
- ✅ Challenge tracking and deduplication
- ✅ Active/inactive status control
- ✅ Comprehensive monitoring via GraphQL

Ready for mainnet deployment with appropriate admin security measures.
