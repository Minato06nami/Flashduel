# FlashDuel Deployment Scripts (Phase 7)

Production-ready deployment scripts for FlashDuel's 5-contract multi-chain architecture.

## Overview

FlashDuel consists of 5 separate contracts deployed on 5 separate chains:

```
┌─────────────┐
│   Battle    │ ◄─── Main game logic, state machine
│   Contract  │
└──────┬──────┘
       │
       ├──────► Oracle (price feeds)
       ├──────► Bot (AI opponent)
       ├──────► Token (escrow)
       └──────► Player (stats)
```

## Files

- **deploy_multichain.bash** - Main deployment orchestrator
- **health_check.bash** - Contract health verification
- **.deploy_state** - State tracking file (gitignored, auto-generated)

## Quick Start

### 1. Deploy All Contracts

```bash
cd /mnt/c/Users/prate/linera/flashduel
./deploy/deploy_multichain.bash
```

This will:
1. Check prerequisites (linera CLI, jq, curl)
2. Request 5 chains from testnet faucet
3. Build WASM contracts
4. Deploy all 5 contracts in correct dependency order
5. Run health checks
6. Generate `frontend/.env` configuration

### 2. Start Linera Service

```bash
linera service --port 8080
```

### 3. Verify Deployment

```bash
./deploy/health_check.bash
```

### 4. Start Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Deployment Order

Contracts are deployed in dependency order:

1. **Oracle** - No dependencies
   - Instantiation: `{admin_chain, initial_submitters, config}`
   - Provides: Price feeds for battles

2. **Token** - No dependencies
   - Instantiation: `{initial_balance: 1000000}`
   - Provides: User token balances with escrow

3. **Player** - No dependencies
   - Instantiation: `null` (unit type)
   - Provides: Player statistics tracking

4. **Bot** - No dependencies (conceptually knows Oracle)
   - Instantiation: `{admin_chain, initial_difficulty: "Medium", active: true}`
   - Provides: AI opponent for battles

5. **Battle** - Depends on Oracle + Bot
   - Instantiation: `{oracle_chain_id, bot_chain_id}`
   - Provides: Battle state machine and escrow coordination

## Advanced Usage

### Resume Failed Deployment

If deployment fails midway:

```bash
./deploy/deploy_multichain.bash --resume-from <step>
```

Steps: `prereqs`, `chains`, `build`, `oracle`, `token`, `player`, `bot`, `battle`, `health`, `config`

### Skip Build Step

If WASM contracts are already built:

```bash
./deploy/deploy_multichain.bash --skip-build
```

### Clean State and Redeploy

```bash
rm ./deploy/.deploy_state
./deploy/deploy_multichain.bash
```

### Custom Service URL

```bash
SERVICE_URL=http://localhost:9000 ./deploy/health_check.bash
```

## Error Handling

The deployment script implements robust error handling:

- **Prerequisite checks** - Validates linera CLI, jq, curl availability
- **Version checks** - Warns if linera version < 0.15
- **Chain ID validation** - Ensures 64-character hex format
- **Retry logic** - Retries chain requests up to 3 times
- **State tracking** - Saves progress to resume on failure
- **WASM verification** - Checks contract/service WASM files exist

## Health Checks

The health check script verifies:

1. **Service connectivity** - Linera service is running
2. **Contract responsiveness** - Each contract responds to GraphQL queries
3. **State validity** - Basic state queries return valid data

Health checks use:
- GraphQL introspection queries
- 5-second timeout per check
- 3 retry attempts with exponential backoff

## Troubleshooting

### "linera CLI not found"

Install Linera SDK:
```bash
git clone https://github.com/linera-io/linera-protocol
cd linera-protocol
cargo install --path linera-service
```

### "Failed to request chain from faucet"

- Check internet connectivity
- Verify faucet URL is accessible: https://faucet.testnet.linera.net
- Wait a few minutes and retry (faucet may be rate-limiting)

### "Contract WASM not found"

Build contracts first:
```bash
cargo build --release --target wasm32-unknown-unknown
```

### "Health checks failed"

1. Ensure linera service is running:
   ```bash
   linera service --port 8080
   ```

2. Check service logs for errors

3. Verify chain/app IDs in `.deploy_state`

### "Invalid chain ID format"

This indicates a parsing error. Check:
- Linera CLI version (>= 0.15 recommended)
- Faucet response format hasn't changed

## State File Format

`.deploy_state` tracks deployment progress:

```bash
BATTLE_CHAIN=<64-char-hex>
BATTLE_APP=<64-char-hex>
ORACLE_CHAIN=<64-char-hex>
ORACLE_APP=<64-char-hex>
...
completed_chains=true
completed_oracle=true
...
```

## Security Considerations

- Chain IDs are public on testnet (not sensitive)
- State file contains no secrets
- All chain requests go through official Linera faucet
- Instantiation arguments are validated before deployment

## Integration Testing

After deployment, test the full cross-chain flow:

1. **Submit Oracle Price**
   ```graphql
   mutation {
     submitPrice(market: BtcUsd, price: 9700000, source: "test")
   }
   ```

2. **Create Battle**
   ```graphql
   mutation {
     createBattle(
       opponent: "<bot_chain>",
       market: BtcUsd,
       stake: 100,
       prediction: Up,
       durationSeconds: 300
     )
   }
   ```

3. **Monitor State Transitions**
   - Created → ChallengerStaked → FullyStaked → Active → Resolved → Settled

4. **Verify Token Escrow**
   - Check token locks on user chain
   - Verify settlement payouts

## CI/CD Integration

For automated deployments:

```bash
#!/bin/bash
set -e

# Run deployment
./deploy/deploy_multichain.bash --skip-build

# Wait for service to start
sleep 5

# Run health checks
./deploy/health_check.bash

# Run integration tests
cd frontend && npm run test:integration
```

## Rollback Procedure

If deployment needs to be rolled back:

1. Stop linera service
2. Delete `.deploy_state` file
3. Request new chains from faucet
4. Redeploy from scratch

Note: There's no way to "undeploy" contracts on Linera testnet. The blockchain state is permanent.

## Performance Notes

- **Chain creation**: ~2-5 seconds per chain (network dependent)
- **Contract deployment**: ~3-10 seconds per contract
- **Total deployment time**: ~1-2 minutes for full deployment
- **Health checks**: ~5-15 seconds for all contracts

## Version History

- **Phase 7** (Current) - Production-ready deployment with robust error handling
- **Wave 6** - Multi-chain deployment with grep-based parsing (fragile)
- **Pre-Wave 6** - Single-chain deployment

## Support

For issues or questions:
1. Check this README's troubleshooting section
2. Review deployment logs in console output
3. Examine `.deploy_state` for current progress
4. Check Linera SDK documentation: https://docs.linera.io
