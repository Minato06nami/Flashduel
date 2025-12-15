# FlashDuel Docker Infrastructure

Production-ready Docker setup for one-command deployment of FlashDuel to Conway testnet for Wave 6 judges.

## Quick Start

```bash
# From the project root (C:\Users\prate\linera\flashduel)
docker-compose up
```

Wait 2-3 minutes for initial deployment, then open http://localhost:5173 in your browser.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Docker Compose                          │
├──────────────────────────┬──────────────────────────────────┤
│   Backend Container      │     Frontend Container           │
│   (Port 8080)            │     (Port 5173)                  │
├──────────────────────────┼──────────────────────────────────┤
│ 1. Build WASM contracts  │ 1. Wait for backend .env         │
│ 2. Deploy to Conway      │ 2. Copy .env to local            │
│ 3. Start linera service  │ 3. Start Vite dev server         │
│ 4. Configure contracts   │ 4. Serve React app               │
│ 5. Start background jobs │                                  │
│    - Price feed          │                                  │
│    - Battle monitor      │                                  │
│    - Battle resolver     │                                  │
└──────────────────────────┴──────────────────────────────────┘
         │                              │
         └──────────[Shared Volume]─────┘
                   (frontend/.env)
```

## System Requirements

- **Docker Desktop**: 4.25+ (with Docker Compose V2)
- **RAM**: 6GB minimum, 8GB recommended
- **Disk**: 10GB free space for images and volumes
- **Network**: Stable internet for Conway testnet faucet

## Components

### Backend Service (`Dockerfile.backend`)

**Base Image:** `rust:1.75-slim` → `debian:bookworm-slim`

**Build Process:**
1. Multi-stage build (builder → runtime)
2. Install Rust + wasm32-unknown-unknown target
3. Build all 5 contracts (battle, oracle, player, bot, token)
4. Install Linera CLI (v0.15.6) in runtime stage
5. Install Node.js 20 for background services

**Runtime Operations:**
1. Run `run_multichain.bash`:
   - Request 4 chains from Conway faucet
   - Deploy contracts to respective chains
   - Generate `frontend/.env` with chain/app IDs
2. Start Linera service on port 8080
3. Configure Battle contract with cross-chain routes
4. Start background services:
   - `price_feed.js`: Feeds Binance prices to Oracle (5s interval)
   - `battle_monitor.js`: Monitors battle state transitions
   - `battle_resolver.js`: Auto-resolves battles ready for settlement

**Health Check:** `curl http://localhost:8080/` (30s interval, 180s start period)

### Frontend Service (`Dockerfile.frontend`)

**Base Image:** `node:20-alpine`

**Build Process:**
1. Copy `package.json` and run `npm ci`
2. Copy frontend source code
3. Create placeholder `.env` (replaced at runtime)

**Runtime Operations:**
1. Wait for backend to generate `frontend/.env` (max 5 minutes)
2. Copy `.env` from shared volume to local directory
3. Start Vite dev server with COOP/COEP headers
4. Serve React app on port 5173

**Health Check:** `curl http://localhost:5173/` (30s interval, 60s start period)

### Shared Resources

**Volumes:**
- `linera_data`: Persistent wallet + chain state
- `shared_config`: Backend-to-frontend `.env` synchronization
- `backend_logs`: Backend service logs
- `frontend_logs`: Frontend server logs

**Network:**
- `flashduel_network`: Bridge network for inter-container communication

## Usage

### Start Services

```bash
# Foreground (see logs in terminal)
docker-compose up

# Background
docker-compose up -d

# Rebuild images before starting
docker-compose up --build
```

### View Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend
docker-compose logs -f frontend

# Last 100 lines
docker-compose logs --tail=100 backend
```

### Stop Services

```bash
# Stop containers (preserve volumes)
docker-compose down

# Stop and remove volumes (full reset)
docker-compose down -v
```

### Restart Services

```bash
# Restart specific service
docker-compose restart backend

# Restart all services
docker-compose restart
```

### Access Container Shell

```bash
# Backend shell
docker-compose exec backend bash

# Frontend shell
docker-compose exec frontend sh
```

## Troubleshooting

### Backend Issues

**Problem:** Backend container exits with "Faucet request failed"

```bash
# Check backend logs
docker-compose logs backend | grep -i "faucet"

# Common causes:
# - Conway testnet faucet rate limiting (wait 1-2 minutes)
# - Network connectivity issues
# - Invalid Linera CLI version
```

**Solution:**
```bash
# Retry with exponential backoff (built-in)
docker-compose restart backend

# Or full reset
docker-compose down -v
docker-compose up
```

**Problem:** "Health check failed"

```bash
# Check if Linera service is running
docker-compose exec backend curl http://localhost:8080/

# Check process status
docker-compose exec backend ps aux | grep linera
```

**Solution:**
```bash
# View detailed logs
docker-compose exec backend cat /logs/backend.log

# Check data directory permissions
docker-compose exec backend ls -la /data
```

### Frontend Issues

**Problem:** "Waiting for backend .env timeout"

```bash
# Check if backend completed deployment
docker-compose logs backend | grep "DEPLOYMENT COMPLETE"

# Check shared volume
docker-compose exec frontend ls -la /app/shared/
```

**Solution:**
```bash
# Ensure backend is healthy first
docker-compose ps

# Restart frontend after backend is ready
docker-compose restart frontend
```

**Problem:** Vite server not accessible

```bash
# Check port binding
docker ps | grep 5173

# Test from inside container
docker-compose exec frontend curl http://localhost:5173/
```

**Solution:**
```bash
# Check firewall rules (Windows)
netsh advfirewall firewall show rule name=all | findstr 5173

# Restart with clean state
docker-compose restart frontend
```

### Network Issues

**Problem:** Cannot access services from host

```bash
# Check port mappings
docker-compose ps

# Test connectivity
curl http://localhost:8080/
curl http://localhost:5173/
```

**Solution:**
```bash
# Verify Docker network
docker network inspect flashduel_flashduel_network

# Check Docker Desktop settings:
# Settings -> Resources -> Network -> Enable host networking
```

### Volume Issues

**Problem:** Persistent data not saved

```bash
# List volumes
docker volume ls | grep flashduel

# Inspect volume
docker volume inspect flashduel_linera_data
```

**Solution:**
```bash
# Backup data before reset
docker run --rm -v flashduel_linera_data:/data -v $(pwd):/backup alpine tar czf /backup/linera_backup.tar.gz /data

# Reset volumes
docker-compose down -v
docker-compose up
```

## Performance Tuning

### Resource Limits

Edit `docker-compose.yml` to adjust limits:

```yaml
deploy:
  resources:
    limits:
      cpus: '4.0'      # Increase for faster builds
      memory: 8G       # Increase if running out of memory
    reservations:
      cpus: '2.0'
      memory: 4G
```

### Build Caching

Speed up rebuilds by preserving Rust dependencies:

```bash
# Build with cache
docker-compose build --no-cache=false

# Use BuildKit for better caching
DOCKER_BUILDKIT=1 docker-compose build
```

### Log Management

Prevent disk space issues:

```yaml
logging:
  driver: "json-file"
  options:
    max-size: "50m"    # Increase for more history
    max-file: "5"      # Keep more log files
```

## Development Workflow

### Hot Reload (Frontend)

Mount source directory for live updates:

```yaml
# Add to frontend service in docker-compose.yml
volumes:
  - ./frontend/src:/app/src:ro
```

Restart Vite server when files change:

```bash
docker-compose restart frontend
```

### Testing Contract Changes

1. Modify Rust contracts locally
2. Rebuild backend image:
   ```bash
   docker-compose build backend
   ```
3. Redeploy:
   ```bash
   docker-compose down
   docker-compose up
   ```

### Persistent Deployment

Skip redeployment on restart (use existing chains):

1. Comment out deployment step in `backend-entrypoint.sh`
2. Manually copy existing `.env` to shared volume
3. Start services

## Security Considerations

### Non-Root Users

Both containers run as non-root users:
- Backend: `linera` user (UID 1000)
- Frontend: `frontend` user (UID 1001)

### Secrets Management

Never commit sensitive data:
- `.env` files generated at runtime
- Wallet stored in Docker volume (not in image)
- Testnet faucet URL configurable via environment variable

### Network Isolation

Services communicate via internal Docker network. Only exposed ports:
- 8080 (Linera service)
- 5173 (Vite dev server)

## Production Deployment

For production use (beyond local judging):

1. **Use production Vite build:**
   ```dockerfile
   RUN npm run build
   CMD ["npm", "run", "preview"]
   ```

2. **Add reverse proxy (nginx/Traefik)**
3. **Enable HTTPS with Let's Encrypt**
4. **Set resource limits based on load testing**
5. **Configure log aggregation (ELK stack, Splunk)**
6. **Set up monitoring (Prometheus + Grafana)**

## FAQ

**Q: How long does initial deployment take?**
A: 2-3 minutes (contract compilation + faucet requests + deployment)

**Q: Can I deploy to a different testnet?**
A: Yes, set `FAUCET_URL` environment variable in `docker-compose.yml`

**Q: Why does backend use Debian instead of Alpine?**
A: Linera CLI has glibc dependencies not available in Alpine

**Q: How do I preserve deployment state across restarts?**
A: Wallet and chain data are stored in `linera_data` volume

**Q: Can I run multiple instances on the same host?**
A: Yes, change port mappings in `docker-compose.yml`:
   ```yaml
   ports:
     - "8081:8080"  # Backend
     - "5174:5173"  # Frontend
   ```

## Support

For issues specific to FlashDuel:
- Check logs: `docker-compose logs -f`
- Review health checks: `docker-compose ps`
- Inspect volumes: `docker volume inspect flashduel_linera_data`

For Docker issues:
- [Docker Documentation](https://docs.docker.com/)
- [Docker Compose Reference](https://docs.docker.com/compose/)

For Linera issues:
- [Linera Documentation](https://linera.io/docs)
- [Linera GitHub](https://github.com/linera-io/linera-protocol)
