# FlashDuel Deployment - Quick Start

## One-Command Deployment

```bash
cd /mnt/c/Users/prate/linera/flashduel
./deploy/deploy_multichain.bash
```

This will deploy all 5 contracts and generate `frontend/.env`.

## Post-Deployment

```bash
# 1. Start Linera service
linera service --port 8080

# 2. In another terminal, verify deployment
./deploy/health_check.bash

# 3. Start frontend
cd frontend && npm install && npm run dev

# 4. Open browser
# http://localhost:5173
```

## Common Commands

```bash
# Resume failed deployment
./deploy/deploy_multichain.bash --resume-from <step>

# Skip build (if WASM already compiled)
./deploy/deploy_multichain.bash --skip-build

# Clean and redeploy
rm ./deploy/.deploy_state && ./deploy/deploy_multichain.bash

# Health check only
./deploy/health_check.bash

# Help
./deploy/deploy_multichain.bash --help
```

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `linera CLI not found` | Install Linera SDK |
| `Failed to request chain` | Check internet, retry in 1 minute |
| `Contract WASM not found` | Run `cargo build --release --target wasm32-unknown-unknown` |
| `Health checks failed` | Start linera service: `linera service --port 8080` |

## Deployment Steps

1. **prereqs** - Check linera CLI, jq, curl
2. **chains** - Request 5 chains from faucet
3. **build** - Compile WASM contracts
4. **oracle** - Deploy Oracle contract
5. **token** - Deploy Token contract
6. **player** - Deploy Player contract
7. **bot** - Deploy Bot contract
8. **battle** - Deploy Battle contract
9. **health** - Verify all contracts
10. **config** - Generate frontend/.env

Total time: **1-2 minutes**

## Generated Files

- `deploy/.deploy_state` - Deployment progress (gitignored)
- `frontend/.env` - Frontend configuration (with chain/app IDs)

## Next Steps

See `deploy/README.md` for full documentation.
