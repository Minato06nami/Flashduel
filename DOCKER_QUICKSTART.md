# FlashDuel Docker Quick Start Guide

**One-command deployment for Wave 6 judges**

## Prerequisites

- Docker Desktop 4.25+ installed and running
- 8GB RAM available
- 10GB free disk space
- Stable internet connection

## One-Command Deployment

```bash
cd C:\Users\prate\linera\flashduel
docker-compose up
```

That's it! Wait 2-3 minutes, then open http://localhost:5173

## What Happens Automatically

1. **Backend Container** (180 seconds startup):
   - Builds 5 Rust contracts to WASM
   - Requests 4 chains from Conway testnet faucet
   - Deploys contracts: Battle, Oracle, Player, Bot
   - Starts Linera service on port 8080
   - Configures cross-chain message routes
   - Starts background services:
     - Price feed (Binance → Oracle every 5s)
     - Battle monitor (state transition logging)
     - Battle resolver (auto-settlement)

2. **Frontend Container** (60 seconds startup):
   - Waits for backend to generate `.env`
   - Installs Node.js dependencies
   - Starts Vite dev server on port 5173
   - Opens React application

3. **Shared Configuration**:
   - Backend writes `.env` with chain/app IDs
   - Frontend reads `.env` to connect to testnet
   - All services communicate via Docker network

## Usage

### Start (Background Mode)

```bash
docker-compose up -d
```

Access at http://localhost:5173

### View Logs

```bash
# All services
docker-compose logs -f

# Backend only
docker-compose logs -f backend

# Frontend only
docker-compose logs -f frontend
```

### Stop

```bash
docker-compose down
```

### Full Reset (Redeploy Everything)

```bash
docker-compose down -v
docker-compose up
```

## Troubleshooting

### Backend Fails to Start

**Symptom:** "Faucet request failed" in logs

**Solution:**
```bash
# Conway testnet may be rate limiting
# Wait 2 minutes, then restart
docker-compose restart backend
```

### Frontend Shows "Waiting for backend .env"

**Symptom:** Frontend stuck waiting for configuration

**Solution:**
```bash
# Check if backend completed deployment
docker-compose logs backend | grep "DEPLOYMENT COMPLETE"

# If not found, check for errors
docker-compose logs backend
```

### Ports Already in Use

**Symptom:** "port is already allocated"

**Solution:**
```bash
# Check what's using the port
netstat -ano | findstr :8080
netstat -ano | findstr :5173

# Kill the process or change ports in docker-compose.yml
```

### Out of Memory

**Symptom:** Container crashes during build

**Solution:**
```bash
# Increase Docker Desktop memory:
# Docker Desktop → Settings → Resources → Memory → 8GB

# Or reduce resource limits in docker-compose.yml
```

## Advanced Usage

### Using Makefile (Recommended)

```bash
# Show all available commands
make help

# Build and start in background
make dev

# View logs
make logs

# Restart specific service
make restart-backend
make restart-frontend

# Check health
make health

# Full reset
make reset
```

### Manual Health Check

```bash
# Backend
curl http://localhost:8080/

# Frontend
curl http://localhost:5173/

# Detailed health check
docker-compose exec backend /app/docker/healthcheck.sh
```

### Access Container Shell

```bash
# Backend
docker-compose exec backend bash

# Frontend
docker-compose exec frontend sh
```

### Inspect Deployment State

```bash
# View generated .env
docker-compose exec backend cat /app/frontend/.env

# Check wallet
docker-compose exec backend linera wallet show

# View chain state
docker volume inspect flashduel_linera_data
```

### Backup Deployment

```bash
# Create backup
make backup

# Restore from backup
make restore BACKUP_FILE=backups/flashduel-backup-20251215-103000.tar.gz
```

## Configuration

### Environment Variables

Create `.env.docker` to customize:

```bash
# Copy example
cp .env.docker.example .env.docker

# Edit as needed
# RUST_LOG=debug
# FAUCET_URL=https://faucet.testnet-conway.linera.net
```

### Port Mapping

Edit `docker-compose.yml`:

```yaml
services:
  backend:
    ports:
      - "8081:8080"  # Use port 8081 instead

  frontend:
    ports:
      - "3000:5173"  # Use port 3000 instead
```

## Architecture Overview

```
┌─────────────────────────────────────────────────────┐
│              Docker Compose Stack                   │
├────────────────────┬────────────────────────────────┤
│  Backend Container │   Frontend Container           │
│  (Debian)          │   (Alpine)                     │
├────────────────────┼────────────────────────────────┤
│  Linera CLI        │   Node.js 20                   │
│  Rust Toolchain    │   React 19                     │
│  Node.js 20        │   Vite 7                       │
├────────────────────┼────────────────────────────────┤
│  Port 8080         │   Port 5173                    │
│  (Linera Service)  │   (Vite Dev Server)            │
├────────────────────┴────────────────────────────────┤
│              Shared Docker Volume                   │
│              (frontend/.env)                        │
└─────────────────────────────────────────────────────┘
```

## FAQ

**Q: How long does first startup take?**
A: 2-3 minutes (contract compilation + testnet deployment)

**Q: Is data preserved between restarts?**
A: Yes, wallet and chain data are stored in Docker volumes

**Q: Can I run multiple instances?**
A: Yes, change port mappings in docker-compose.yml

**Q: How do I update to latest code?**
A: `docker-compose down && docker-compose build --no-cache && docker-compose up`

**Q: Where are logs stored?**
A: `/logs` in containers, or use `docker-compose logs`

**Q: How do I reset to fresh state?**
A: `docker-compose down -v` (removes all volumes)

## Next Steps

1. **Test the Demo:**
   - Create a battle at http://localhost:5173
   - Watch cross-chain messages in activity feed
   - Observe state transitions (8-step flow)

2. **Monitor Services:**
   ```bash
   make logs  # or docker-compose logs -f
   ```

3. **Check Health:**
   ```bash
   make health  # or docker-compose ps
   ```

4. **Review Documentation:**
   - Full docs: `docker/README.md`
   - Makefile commands: `make help`

## Support

For issues:
1. Check logs: `docker-compose logs backend frontend`
2. Verify health: `make health`
3. Try clean restart: `docker-compose down -v && docker-compose up`

For Docker issues:
- [Docker Desktop Troubleshooting](https://docs.docker.com/desktop/troubleshoot/overview/)

For Linera issues:
- [Linera Documentation](https://linera.io/docs)
