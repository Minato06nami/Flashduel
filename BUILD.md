# FlashDuel Build & Deployment Guide

## Prerequisites

Ensure you have the following installed:

```bash
# Check Rust version (need 1.86.0)
rustc --version

# Check if wasm32 target is installed
rustup target list --installed | grep wasm32

# Install wasm32 target if missing
rustup target add wasm32-unknown-unknown

# Check Linera CLI (if available)
linera --version
```

## Step 1: Build Contracts

```bash
cd /mnt/c/Users/prate/linera/flashduel

# Build all contracts to WASM
cargo build --release --target wasm32-unknown-unknown

# Expected outputs:
# target/wasm32-unknown-unknown/release/battle_contract.wasm
# target/wasm32-unknown-unknown/release/battle_service.wasm
# target/wasm32-unknown-unknown/release/player_contract.wasm
# target/wasm32-unknown-unknown/release/player_service.wasm
# target/wasm32-unknown-unknown/release/oracle_contract.wasm
# target/wasm32-unknown-unknown/release/oracle_service.wasm
# target/wasm32-unknown-unknown/release/bot_contract.wasm
# target/wasm32-unknown-unknown/release/bot_service.wasm
```

### Expected Errors to Fix

**1. Missing linera-views imports:**
If you see errors about `linera_views` macro not found, ensure all state.rs files have:
```rust
use linera_sdk::views::{linera_views, ...};
```

**2. Missing async-graphql derives:**
If GraphQL derives fail, check SimpleObject is imported:
```rust
use async_graphql::SimpleObject;
```

**3. SessionId/Timestamp unused:**
Remove unused imports:
```rust
// Remove if not used:
use linera_sdk::base::{SessionId, ...};
```

## Step 2: Local Testing (Optional)

### Start Local Linera Network

```bash
# Create and start local test network
linera net up --testing-prng-seed 37

# This will output:
# - Validator endpoints
# - Chain IDs for testing
# - GraphQL port (usually 8080)
```

### Deploy Contracts Locally

```bash
# Deploy battle contract
linera publish-and-create \
  target/wasm32-unknown-unknown/release/battle_{contract,service}.wasm \
  --json-parameters '{}'

# Deploy player contract
linera publish-and-create \
  target/wasm32-unknown-unknown/release/player_{contract,service}.wasm \
  --json-parameters '{}'

# Deploy oracle contract
linera publish-and-create \
  target/wasm32-unknown-unknown/release/oracle_{contract,service}.wasm \
  --json-parameters '{}'

# Deploy bot contract
linera publish-and-create \
  target/wasm32-unknown-unknown/release/bot_{contract,service}.wasm \
  --json-parameters '{}'
```

### Start Service

```bash
# Start Linera service on port 8080
linera service --port 8080

# Service will be available at:
# http://localhost:8080
# GraphQL playground: http://localhost:8080/graphiql
```

### Test Frontend

```bash
cd frontend

# Install dependencies
npm install

# Update .env with local chain ID
cp .env.example .env
# Edit .env and set VITE_CHAIN_ID to your test chain ID

# Start development server
npm run dev

# Frontend will be at http://localhost:5173
```

## Step 3: Deploy to Conway Testnet

### Initialize Wallet

```bash
# Initialize wallet for Conway Testnet
linera wallet init --faucet https://faucet.testnet-conway.linera.net

# Request a chain with tokens
linera wallet request-chain --faucet https://faucet.testnet-conway.linera.net

# Note your chain ID from the output
```

### Deploy Contracts to Testnet

```bash
# Deploy all contracts
linera publish-and-create \
  target/wasm32-unknown-unknown/release/battle_{contract,service}.wasm \
  --json-parameters '{}'

linera publish-and-create \
  target/wasm32-unknown-unknown/release/player_{contract,service}.wasm \
  --json-parameters '{}'

linera publish-and-create \
  target/wasm32-unknown-unknown/release/oracle_{contract,service}.wasm \
  --json-parameters '{}'

linera publish-and-create \
  target/wasm32-unknown-unknown/release/bot_{contract,service}.wasm \
  --json-parameters '{}'

# Save the Application IDs from each deployment
```

### Start Conway Service

```bash
# Start service pointing to Conway Testnet
linera service --port 8080

# Your service is now connected to Conway Testnet
```

### Deploy Frontend to Production

```bash
cd frontend

# Update .env for production
# Set VITE_CHAIN_ID to your Conway chain ID
# Set VITE_APP_ID to your battle app ID

# Build for production
npm run build

# Deploy to Vercel (or your preferred host)
vercel deploy --prod

# Or deploy to Netlify
netlify deploy --prod --dir=dist
```

## Step 4: Testing Checklist

### Contract Tests

- [ ] Battle contract compiles successfully
- [ ] Player contract compiles successfully
- [ ] Oracle contract compiles successfully
- [ ] Bot contract compiles successfully
- [ ] All GraphQL services export correctly
- [ ] No compilation warnings

### Local Integration Tests

- [ ] GraphQL playground accessible at localhost:8080/graphiql
- [ ] Can query battle state: `{ battles { id } }`
- [ ] Can query player stats: `{ stats { totalBattles wins } }`
- [ ] Can query oracle prices: `{ allPrices { market price } }`
- [ ] Can query bot info: `{ difficulty battlesPlayed }`

### Frontend Tests

- [ ] Frontend loads without errors
- [ ] All 4 tabs render (Battle/Stats/History/Leaderboard)
- [ ] BattleView shows challenge creation form
- [ ] StatsPanel shows player statistics
- [ ] HistoryPanel shows battle records
- [ ] LeaderboardPanel shows rankings
- [ ] No console errors

### End-to-End Flow

- [ ] Can create a challenge against AI bot
- [ ] Countdown timer displays and updates
- [ ] Live price updates during battle
- [ ] Battle resolves correctly after 60 seconds
- [ ] Winner determined based on prediction
- [ ] Stats update after battle
- [ ] History shows new battle record

## Troubleshooting

### Compilation Errors

**Error: `linera_views` macro not found**
```rust
// Add to state.rs:
use linera_sdk::views::linera_views;
```

**Error: `async_graphql::SimpleObject` not found**
```rust
// Add to lib.rs or state.rs:
use async_graphql::SimpleObject;
```

**Error: Unused imports**
```bash
# Run cargo clippy to find and fix:
cargo clippy --fix --target wasm32-unknown-unknown
```

### Runtime Errors

**GraphQL query fails**
- Check contract is deployed correctly
- Verify chain ID in frontend .env matches deployment
- Check GraphQL endpoint is accessible

**Frontend connection error**
- Ensure linera service is running on correct port
- Check CORS settings if deployed remotely
- Verify chain ID and app ID are correct

### Deployment Issues

**Faucet fails**
- Wait 24 hours between requests
- Try different faucet endpoint if available
- Check Conway Testnet status

**Service won't start**
- Kill existing linera processes: `pkill linera`
- Check port 8080 isn't in use: `lsof -i :8080`
- Verify wallet is initialized correctly

## Quick Commands Reference

```bash
# Build
cargo build --release --target wasm32-unknown-unknown

# Deploy local
linera net up --testing-prng-seed 37
linera publish-and-create target/.../battle_{contract,service}.wasm

# Start service
linera service --port 8080

# Frontend dev
cd frontend && npm install && npm run dev

# Frontend build
cd frontend && npm run build

# Deploy to Conway
linera wallet init --faucet https://faucet.testnet-conway.linera.net
linera publish-and-create target/.../battle_{contract,service}.wasm
```

## Next Steps After Successful Build

1. ✅ Fix all compilation errors
2. ✅ Test locally with linera service
3. ✅ Deploy to Conway Testnet
4. ✅ Deploy frontend to Vercel/Netlify
5. ✅ Record demo video
6. ✅ Submit to Wave 4

## Support

- **Linera Docs:** https://docs.linera.io
- **Discord:** Join Linera Discord for help
- **GitHub Issues:** Report bugs in this repo

---

**Good luck with your deployment! 🚀 Wave 4 submission deadline: Dec 14th**
