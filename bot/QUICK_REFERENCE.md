# Bot Contract - Quick Reference

## Instantiation

```rust
InstantiationArgument {
    admin_chain: ChainId,        // Your admin chain ID
    initial_difficulty: Difficulty,  // Easy, Medium, or Hard
    active: bool,                // true to accept challenges
}
```

## Operations

### SetDifficulty (Admin Only)
```rust
Operation::SetDifficulty {
    difficulty: Difficulty::Easy | Difficulty::Medium | Difficulty::Hard
}
```

### SetActive (Admin Only)
```rust
Operation::SetActive {
    active: true | false
}
```

## Error Types

```rust
BotError::Unauthorized           // Non-admin tried admin operation
BotError::AdminNotConfigured     // Admin not set during instantiation
BotError::DuplicateChallenge     // Battle ID already accepted
BotError::ChallengeNotFound      // Battle ID not in pending set
BotError::BotInactive            // Bot is disabled
BotError::InvalidDifficulty      // Invalid difficulty value
BotError::Internal(String)       // System error
```

## GraphQL Queries

```graphql
query BotStatus {
  admin                        # Admin chain ID
  difficulty                   # Easy, Medium, or Hard
  active                       # true if accepting challenges
  battles_played               # Total battles
  wins                         # Win count
  losses                       # Loss count
  win_rate                     # Win percentage (0.0-1.0)
  pending_challenges_count     # Active battles
}
```

## Prediction Strategy

| Difficulty | Strategy | Player Advantage |
|------------|----------|------------------|
| Easy       | 70% opposite, 30% same | 70% win rate |
| Medium     | 50/50 random | 50% win rate |
| Hard       | 70% same, 30% opposite | 30% win rate |

## Message Flow

### Incoming Messages
- `ChallengeRequest` - Player challenges bot
- `BattleResultNotification` - Battle completed

### Outgoing Messages
- `ChallengeAccepted` - Bot accepts with prediction
- `ChallengeRejected` - Bot rejects (inactive/duplicate/error)
- `StatsAcknowledged` - Bot confirms result received

## State Fields

```rust
admin: RegisterView<Option<ChainId>>   // Admin chain
difficulty: RegisterView<Difficulty>   // Bot difficulty
active: RegisterView<bool>             // Active status
battles_played: RegisterView<u64>      // Total battles
wins: RegisterView<u64>                // Win count
losses: RegisterView<u64>              // Loss count
pending_challenges: SetView<u64>       // Active battle IDs
```

## Common Tasks

### Deploy Bot
```bash
linera project publish-and-create \
  --path bot \
  --json-argument '{
    "admin_chain": "<YOUR_ADMIN_CHAIN>",
    "initial_difficulty": "Easy",
    "active": true
  }'
```

### Change Difficulty
```bash
linera chain execute-operation \
  --chain-id <ADMIN_CHAIN> \
  --application-id <BOT_APP_ID> \
  --operation '{"SetDifficulty": {"difficulty": "Hard"}}'
```

### Disable Bot
```bash
linera chain execute-operation \
  --chain-id <ADMIN_CHAIN> \
  --application-id <BOT_APP_ID> \
  --operation '{"SetActive": {"active": false}}'
```

### Check Status
```bash
linera query \
  --chain-id <BOT_CHAIN> \
  --application-id <BOT_APP_ID> \
  --query '{ active difficulty battles_played wins losses }'
```

## Pseudo-Random Formula

```rust
timestamp_micros = runtime.system_time().micros()
seed = timestamp_micros + (battle_id * 1_000_000)
random_percent = (seed % 100) as u8

if random_percent < threshold {
    // Action 1
} else {
    // Action 2
}
```

## Security Notes

⚠️ **Pseudo-randomness** is manipulable by validators (block timestamps)
✅ **Admin operations** protected by chain-level authentication
✅ **Challenge replay** prevented by SetView deduplication
✅ **DoS protection** via battle contract stake requirements

## Troubleshooting

| Problem | Check | Solution |
|---------|-------|----------|
| Bot not responding | `active` query | `SetActive { active: true }` |
| Unauthorized error | Verify admin chain | Call from correct chain |
| Duplicate challenge | Check pending count | Wait for battle completion |
| Unexpected predictions | Verify `difficulty` | Remember: pseudo-random |

## Files

- `/mnt/c/Users/prate/linera/flashduel/bot/src/lib.rs` - Types & errors
- `/mnt/c/Users/prate/linera/flashduel/bot/src/state.rs` - State structure
- `/mnt/c/Users/prate/linera/flashduel/bot/src/contract.rs` - Core logic
- `/mnt/c/Users/prate/linera/flashduel/bot/src/service.rs` - GraphQL API

## Documentation

- `PHASE4_IMPROVEMENTS.md` - Technical details
- `USAGE_EXAMPLE.md` - Usage examples
- `PHASE4_SUMMARY.md` - Implementation summary
- `QUICK_REFERENCE.md` - This file
