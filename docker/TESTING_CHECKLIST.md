# FlashDuel Docker Infrastructure Testing Checklist

## Pre-Deployment Validation

### System Requirements
- [ ] Docker Desktop 4.25+ installed
- [ ] Docker Desktop is running
- [ ] At least 8GB RAM available
- [ ] At least 10GB free disk space
- [ ] Internet connection active
- [ ] Ports 8080 and 5173 available

**Validation Command:**
```bash
cd C:\Users\prate\linera\flashduel
bash docker/validate-setup.sh
```

Expected: All checks pass (green checkmarks)

---

## File Verification

### Docker Files
- [ ] `Dockerfile.backend` exists
- [ ] `Dockerfile.frontend` exists
- [ ] `docker-compose.yml` exists
- [ ] `.dockerignore` exists
- [ ] `frontend/.dockerignore` exists

**Verification Command:**
```bash
ls -la Dockerfile.backend Dockerfile.frontend docker-compose.yml .dockerignore frontend/.dockerignore
```

### Entry Point Scripts
- [ ] `docker/backend-entrypoint.sh` exists and is executable
- [ ] `docker/frontend-entrypoint.sh` exists and is executable
- [ ] `docker/healthcheck.sh` exists and is executable
- [ ] `docker/validate-setup.sh` exists and is executable

**Verification Command:**
```bash
ls -la docker/*.sh
```

Expected: `-rwxr-xr-x` permissions

### Documentation
- [ ] `DOCKER_QUICKSTART.md` exists
- [ ] `docker/README.md` exists
- [ ] `DOCKER_DEPLOYMENT_SUMMARY.md` exists
- [ ] `Makefile` exists

**Verification Command:**
```bash
ls -la DOCKER_QUICKSTART.md docker/README.md DOCKER_DEPLOYMENT_SUMMARY.md Makefile
```

---

## Build Testing

### Backend Image Build
- [ ] Backend image builds without errors
- [ ] Multi-stage build completes
- [ ] WASM artifacts are included
- [ ] Linera CLI is installed
- [ ] Node.js is installed
- [ ] Image size is reasonable (~2.5GB)

**Test Command:**
```bash
docker-compose build backend
```

Expected: "Successfully built" message

**Verification:**
```bash
docker images flashduel-backend
docker inspect flashduel-backend | grep -A5 "Env"
```

### Frontend Image Build
- [ ] Frontend image builds without errors
- [ ] Dependencies installed
- [ ] Image size is reasonable (~450MB)

**Test Command:**
```bash
docker-compose build frontend
```

Expected: "Successfully built" message

**Verification:**
```bash
docker images flashduel-frontend
```

### Docker Compose Validation
- [ ] docker-compose.yml syntax is valid
- [ ] All services defined correctly
- [ ] Volumes configured properly
- [ ] Networks configured properly

**Test Command:**
```bash
docker-compose config
```

Expected: Valid YAML output without errors

---

## Deployment Testing

### Initial Startup
- [ ] Both containers start successfully
- [ ] Backend container starts first
- [ ] Frontend waits for backend health

**Test Command:**
```bash
docker-compose up -d
```

**Monitor:**
```bash
docker-compose ps
docker-compose logs -f
```

Expected:
- Backend shows "FlashDuel Backend Starting..."
- Frontend shows "Waiting for backend to generate .env file..."

### Backend Deployment
- [ ] Pre-flight checks pass
- [ ] Faucet requests succeed (4 chains)
- [ ] Contracts deploy successfully
- [ ] .env file is generated
- [ ] Linera service starts on port 8080
- [ ] Battle contract is configured
- [ ] Background services start

**Monitor Backend Logs:**
```bash
docker-compose logs -f backend
```

Expected outputs:
```
[INFO] Running pre-flight checks...
[SUCCESS] Linera CLI found
[INFO] Requesting Battle chain from faucet...
[SUCCESS] Battle chain: abc123...
[INFO] Deploying Battle contract...
[SUCCESS] Battle app: def456...
[SUCCESS] .env written
[INFO] Starting Linera service on port 8080...
[SUCCESS] Linera service is responding
[INFO] Starting Oracle Price Feed...
[SUCCESS] Price feed started
```

### Backend Health Check
- [ ] Health check passes after startup
- [ ] Linera service responds on port 8080
- [ ] .env file exists and is valid

**Test Commands:**
```bash
# Wait for healthy status
docker-compose ps

# Manual health check
curl http://localhost:8080/

# Detailed health
docker-compose exec backend /app/docker/healthcheck.sh
```

Expected: HTTP 200 response, all checks green

### Frontend Deployment
- [ ] Frontend starts after backend is healthy
- [ ] .env is copied from shared volume
- [ ] All required env vars present
- [ ] Vite server starts on port 5173
- [ ] Frontend serves React app

**Monitor Frontend Logs:**
```bash
docker-compose logs -f frontend
```

Expected outputs:
```
[INFO] Waiting for backend to generate .env file...
[SUCCESS] Backend .env found and non-empty
[SUCCESS] Copied .env to frontend directory
[INFO] Starting Vite dev server on port 5173...
```

### Frontend Health Check
- [ ] Health check passes
- [ ] Vite server responds on port 5173
- [ ] React app loads

**Test Commands:**
```bash
# Manual health check
curl http://localhost:5173/

# Open in browser
start http://localhost:5173
```

Expected: HTTP 200 response, React app visible

---

## Runtime Testing

### Service Communication
- [ ] Backend is accessible from frontend container
- [ ] Shared volume is writable from backend
- [ ] Shared volume is readable from frontend
- [ ] Docker network routing works

**Test Commands:**
```bash
# Test inter-container communication
docker-compose exec frontend curl http://backend:8080/

# Check shared volume
docker-compose exec backend ls -la /app/frontend/.env
docker-compose exec frontend ls -la /app/shared/.env
```

### Background Services
- [ ] Price feed is running
- [ ] Battle monitor is running
- [ ] Battle resolver is running
- [ ] Logs are being written

**Test Commands:**
```bash
# Check processes
docker-compose exec backend ps aux | grep node

# Check logs
docker-compose exec backend ls -la /app/scripts/logs/
docker-compose exec backend tail -n 20 /app/scripts/logs/price_feed.log
```

Expected: 3 Node.js processes running

### Configuration Validation
- [ ] .env contains all required variables
- [ ] Chain IDs are valid (64 hex chars)
- [ ] App IDs are valid (64 hex chars)
- [ ] Service URL points to localhost:8080

**Test Command:**
```bash
docker-compose exec backend cat /app/frontend/.env
```

Expected variables:
```
VITE_SERVICE_URL=http://localhost:8080
VITE_BATTLE_CHAIN_ID=<64 hex chars>
VITE_ORACLE_CHAIN_ID=<64 hex chars>
VITE_PLAYER_CHAIN_ID=<64 hex chars>
VITE_BOT_CHAIN_ID=<64 hex chars>
VITE_BATTLE_APP_ID=<64 hex chars>
VITE_ORACLE_APP_ID=<64 hex chars>
VITE_PLAYER_APP_ID=<64 hex chars>
VITE_BOT_APP_ID=<64 hex chars>
```

---

## End-to-End Testing

### Application Functionality
- [ ] Frontend loads without errors
- [ ] Can connect to Linera service
- [ ] Can query contracts
- [ ] Can send transactions
- [ ] Price updates appear

**Manual Test:**
1. Open http://localhost:5173
2. Open browser console (F12)
3. Check for errors
4. Attempt to create a battle
5. Verify price updates

### Log Verification
- [ ] Backend logs show no errors
- [ ] Frontend logs show no errors
- [ ] Background service logs show activity
- [ ] No crash/restart loops

**Test Commands:**
```bash
# Check for errors in last 100 lines
docker-compose logs --tail=100 | grep -i error

# Check container restart count
docker-compose ps
```

Expected: Restart count = 0

---

## Persistence Testing

### Data Persistence
- [ ] Wallet data persists across restarts
- [ ] Chain data persists across restarts
- [ ] .env persists across restarts
- [ ] Logs persist across restarts

**Test Commands:**
```bash
# Record initial state
docker-compose exec backend linera wallet show

# Restart services
docker-compose restart

# Verify data persists
docker-compose exec backend linera wallet show
docker-compose exec backend cat /app/frontend/.env
```

Expected: Same wallet and .env after restart

### Volume Inspection
- [ ] linera_data volume exists
- [ ] shared_config volume exists
- [ ] backend_logs volume exists
- [ ] frontend_logs volume exists

**Test Command:**
```bash
docker volume ls | grep flashduel
docker volume inspect flashduel_linera_data
```

---

## Error Recovery Testing

### Faucet Failure Recovery
- [ ] Retries on faucet timeout
- [ ] Retries on rate limiting
- [ ] Fails gracefully after max retries

**Simulate:**
```bash
# Temporarily block faucet (requires manual intervention)
# Or check logs for natural retry behavior
docker-compose logs backend | grep -i retry
```

### Container Crash Recovery
- [ ] Backend restarts on crash
- [ ] Frontend restarts on crash
- [ ] Health checks detect failures

**Simulate:**
```bash
# Kill backend process
docker-compose exec backend pkill -9 linera

# Wait and verify auto-restart
docker-compose ps
docker-compose logs backend | tail -20
```

Expected: Container restarts automatically

### Resource Limit Testing
- [ ] Containers respect CPU limits
- [ ] Containers respect memory limits
- [ ] No OOM kills under normal load

**Test Command:**
```bash
docker stats --no-stream flashduel-backend flashduel-frontend
```

Expected: Within configured limits (2 CPU / 4GB backend)

---

## Cleanup Testing

### Graceful Shutdown
- [ ] Services stop cleanly
- [ ] No orphan processes
- [ ] Logs written before exit

**Test Command:**
```bash
docker-compose down
```

Expected: Clean shutdown messages in logs

### Volume Cleanup
- [ ] Volumes removed with -v flag
- [ ] Data deleted successfully
- [ ] Clean slate for next deployment

**Test Command:**
```bash
docker-compose down -v
docker volume ls | grep flashduel
```

Expected: No flashduel volumes listed

### Complete Reset
- [ ] Full reset works
- [ ] Redeployment succeeds
- [ ] New chain IDs generated

**Test Command:**
```bash
make reset
# or
docker-compose down -v && docker-compose up
```

Expected: Fresh deployment with new chains

---

## Advanced Testing

### Hot Reload (Development)
- [ ] Frontend source changes trigger reload
- [ ] No container restart required

**Test:**
1. Uncomment hot reload volume in docker-compose.override.yml
2. Modify frontend/src file
3. Observe Vite HMR

### Makefile Targets
- [ ] `make help` shows all commands
- [ ] `make build` builds images
- [ ] `make up-d` starts in background
- [ ] `make logs` follows logs
- [ ] `make health` checks health
- [ ] `make restart` restarts services
- [ ] `make clean` removes containers
- [ ] `make backup` creates backup

**Test Each:**
```bash
make help
make build
make health
# etc.
```

### Port Customization
- [ ] Can change ports in docker-compose.yml
- [ ] Services bind to new ports
- [ ] No conflicts

**Test:**
```yaml
# Edit docker-compose.yml
services:
  backend:
    ports:
      - "8081:8080"
```

```bash
docker-compose up -d
curl http://localhost:8081/
```

---

## Performance Testing

### Build Time
- [ ] First build completes in <10 minutes
- [ ] Subsequent builds use cache (<2 minutes)

**Measure:**
```bash
time docker-compose build
```

### Startup Time
- [ ] Backend ready in <180 seconds
- [ ] Frontend ready in <60 seconds after backend

**Measure:**
```bash
time docker-compose up -d
docker-compose logs -f | grep -E "Ready|Started"
```

### Resource Usage
- [ ] Backend uses <4GB RAM
- [ ] Frontend uses <2GB RAM
- [ ] Total disk usage <10GB

**Measure:**
```bash
docker stats --no-stream
docker system df
```

---

## Security Testing

### Non-Root User
- [ ] Backend runs as linera user
- [ ] Frontend runs as frontend user
- [ ] No root processes

**Test:**
```bash
docker-compose exec backend whoami
docker-compose exec frontend whoami
docker-compose exec backend ps aux
```

Expected: linera / frontend (not root)

### Secrets Management
- [ ] No secrets in images
- [ ] .env not in Docker layers
- [ ] Wallet not in images

**Test:**
```bash
docker history flashduel-backend | grep -i env
docker history flashduel-backend | grep -i wallet
```

Expected: No matches

### Network Isolation
- [ ] Only 8080 and 5173 exposed
- [ ] Internal network isolated

**Test:**
```bash
docker network inspect flashduel_flashduel_network
docker port flashduel-backend
docker port flashduel-frontend
```

---

## Documentation Testing

### README Accuracy
- [ ] One-command deployment works as documented
- [ ] Requirements are accurate
- [ ] Links are valid

### Troubleshooting Guide
- [ ] Common issues documented
- [ ] Solutions work as described
- [ ] Error messages match documentation

### Example Commands
- [ ] All example commands work
- [ ] Output matches documentation
- [ ] No typos or errors

---

## Final Verification

### Complete Workflow Test
1. [ ] Fresh start (no volumes, no images)
2. [ ] Run: `docker-compose up`
3. [ ] Wait 2-3 minutes
4. [ ] Open: http://localhost:5173
5. [ ] Create a battle
6. [ ] Verify price updates
7. [ ] Complete battle
8. [ ] Check logs: `make logs`
9. [ ] Stop: `docker-compose down`
10. [ ] Restart: `docker-compose up -d`
11. [ ] Verify persistence
12. [ ] Full cleanup: `docker-compose down -v`

### Judge Experience Simulation
- [ ] Clone repository
- [ ] Read DOCKER_QUICKSTART.md
- [ ] Run validation: `bash docker/validate-setup.sh`
- [ ] Start deployment: `docker-compose up`
- [ ] Access application: http://localhost:5173
- [ ] Test functionality
- [ ] Review logs
- [ ] Stop: `docker-compose down`

**Target Time:** <5 minutes from clone to running app

---

## Success Criteria

### Must Pass
- ✓ All Docker files present and valid
- ✓ Images build successfully
- ✓ Services start without errors
- ✓ Health checks pass
- ✓ Application accessible at localhost:5173
- ✓ Contracts deployed to Conway testnet
- ✓ Background services running
- ✓ Logs show no critical errors
- ✓ Documentation accurate

### Should Pass
- ✓ Startup time <3 minutes
- ✓ Resource usage within limits
- ✓ Error recovery works
- ✓ Persistence works
- ✓ Security best practices followed
- ✓ All Makefile targets work
- ✓ Troubleshooting guide accurate

### Nice to Have
- ✓ Hot reload works
- ✓ CI/CD pipeline passes
- ✓ Performance metrics acceptable
- ✓ Advanced features documented

---

## Test Results Template

```
Date: _______________
Tester: _______________
Environment: Windows/Linux/macOS

Pre-Deployment:        PASS / FAIL
Build Testing:         PASS / FAIL
Deployment Testing:    PASS / FAIL
Runtime Testing:       PASS / FAIL
End-to-End Testing:    PASS / FAIL
Persistence Testing:   PASS / FAIL
Error Recovery:        PASS / FAIL
Cleanup Testing:       PASS / FAIL
Security Testing:      PASS / FAIL
Documentation:         PASS / FAIL

Overall Result:        PASS / FAIL

Notes:
_________________________________
_________________________________
_________________________________
```

---

## Automated Testing Script

```bash
#!/bin/bash
# Run all tests automatically

echo "Starting automated test suite..."

# Pre-deployment
bash docker/validate-setup.sh || exit 1

# Build
docker-compose build || exit 1

# Deploy
docker-compose up -d || exit 1

# Wait for health
sleep 180

# Test health
curl -f http://localhost:8080/ || exit 1
curl -f http://localhost:5173/ || exit 1

# Test persistence
docker-compose restart
sleep 60
curl -f http://localhost:8080/ || exit 1

# Cleanup
docker-compose down

echo "All tests passed!"
```

Save as `docker/run-tests.sh` and execute:
```bash
bash docker/run-tests.sh
```
