#!/bin/bash
# ==============================================================================
# FlashDuel Backend Entry Point
# Orchestrates: Deployment -> Service Start -> Background Jobs
# ==============================================================================

set -e  # Exit on error
set -u  # Exit on undefined variable
set -o pipefail  # Exit on pipe failure

# -----------------------------------------------------------------------------
# Configuration
# -----------------------------------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_FILE="/logs/backend.log"
FAUCET="${FAUCET_URL:-https://faucet.testnet-conway.linera.net}"
MAX_RETRIES=3
RETRY_DELAY=10

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m'

# -----------------------------------------------------------------------------
# Logging Functions
# -----------------------------------------------------------------------------
log() {
    echo -e "[$(date +'%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG_FILE"
}

log_info() {
    log "${CYAN}[INFO]${NC} $*"
}

log_success() {
    log "${GREEN}[SUCCESS]${NC} $*"
}

log_error() {
    log "${RED}[ERROR]${NC} $*"
}

log_warn() {
    log "${YELLOW}[WARN]${NC} $*"
}

# -----------------------------------------------------------------------------
# Error Handler
# -----------------------------------------------------------------------------
trap 'log_error "Script failed at line $LINENO with exit code $?"; exit 1' ERR

# -----------------------------------------------------------------------------
# Health Check Endpoint (Simple HTTP Server)
# -----------------------------------------------------------------------------
start_health_server() {
    log_info "Starting health check endpoint on port 8081..."

    # Simple HTTP server responding to /health
    while true; do
        echo -e "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\n\r\nOK" | nc -l -p 8081 -q 1 || true
        sleep 1
    done &

    HEALTH_PID=$!
    log_success "Health server started (PID: $HEALTH_PID)"
}

# -----------------------------------------------------------------------------
# Pre-flight Checks
# -----------------------------------------------------------------------------
preflight_checks() {
    log_info "Running pre-flight checks..."

    # Check Linera CLI
    if ! command -v linera &> /dev/null; then
        log_error "Linera CLI not found in PATH"
        exit 1
    fi

    LINERA_VERSION=$(linera --version 2>&1 | head -1)
    log_success "Linera CLI found: $LINERA_VERSION"

    # Check Node.js for background services
    if ! command -v node &> /dev/null; then
        log_error "Node.js not found in PATH"
        exit 1
    fi

    NODE_VERSION=$(node --version)
    log_success "Node.js found: $NODE_VERSION"

    # Check WASM artifacts
    WASM_DIR="/app/target/wasm32-unknown-unknown/release"
    REQUIRED_WASM=(
        "battle_contract.wasm"
        "battle_service.wasm"
        "oracle_contract.wasm"
        "oracle_service.wasm"
        "player_contract.wasm"
        "player_service.wasm"
        "bot_contract.wasm"
        "bot_service.wasm"
    )

    for wasm in "${REQUIRED_WASM[@]}"; do
        if [ ! -f "$WASM_DIR/$wasm" ]; then
            log_error "Missing WASM artifact: $wasm"
            exit 1
        fi
    done
    log_success "All WASM artifacts verified"

    # Check data directory permissions
    if [ ! -w /data ]; then
        log_error "Data directory /data is not writable"
        exit 1
    fi

    log_success "Pre-flight checks passed"
}

# -----------------------------------------------------------------------------
# Deploy Contracts to Conway Testnet
# -----------------------------------------------------------------------------
deploy_contracts() {
    log_info "Starting multi-chain deployment..."

    cd /app

    # Run deployment script with retry logic
    local attempt=1
    while [ $attempt -le $MAX_RETRIES ]; do
        log_info "Deployment attempt $attempt/$MAX_RETRIES..."

        if bash ./run_multichain.bash; then
            log_success "Deployment completed successfully"

            # Verify .env was generated
            if [ ! -f /app/frontend/.env ]; then
                log_error "Deployment script did not generate frontend/.env"
                exit 1
            fi

            # Copy .env to shared volume for frontend
            cp /app/frontend/.env /app/frontend/.env.backup
            log_success ".env backed up"

            return 0
        else
            log_warn "Deployment attempt $attempt failed"

            if [ $attempt -lt $MAX_RETRIES ]; then
                log_info "Retrying in $RETRY_DELAY seconds..."
                sleep $RETRY_DELAY
            fi
        fi

        ((attempt++))
    done

    log_error "Deployment failed after $MAX_RETRIES attempts"
    exit 1
}

# -----------------------------------------------------------------------------
# Configure Battle Contract
# -----------------------------------------------------------------------------
configure_battle() {
    log_info "Configuring Battle contract..."

    if [ ! -f /app/configure_battle.bash ]; then
        log_warn "configure_battle.bash not found, skipping configuration"
        return 0
    fi

    # Wait for linera service to be ready
    local max_wait=60
    local waited=0
    while ! curl -sf http://localhost:8080/ > /dev/null 2>&1; do
        if [ $waited -ge $max_wait ]; then
            log_error "Linera service did not start within $max_wait seconds"
            return 1
        fi
        sleep 2
        ((waited+=2))
    done

    log_info "Linera service is ready, applying configuration..."

    if bash /app/configure_battle.bash; then
        log_success "Battle contract configured"
    else
        log_warn "Battle contract configuration failed (non-fatal)"
    fi
}

# -----------------------------------------------------------------------------
# Start Linera Service
# -----------------------------------------------------------------------------
start_linera_service() {
    log_info "Starting Linera service on port 8080..."

    # Start service in background
    linera service --port 8080 >> "$LOG_FILE" 2>&1 &
    LINERA_PID=$!

    log_success "Linera service started (PID: $LINERA_PID)"

    # Wait for service to be ready
    local max_wait=60
    local waited=0
    while ! curl -sf http://localhost:8080/ > /dev/null 2>&1; do
        if [ $waited -ge $max_wait ]; then
            log_error "Linera service failed to start within $max_wait seconds"
            exit 1
        fi
        log_info "Waiting for Linera service... ($waited/$max_wait)"
        sleep 2
        ((waited+=2))
    done

    log_success "Linera service is responding"
}

# -----------------------------------------------------------------------------
# Start Background Services
# -----------------------------------------------------------------------------
start_background_services() {
    log_info "Starting background services..."

    # Create logs directory
    mkdir -p /app/scripts/logs

    # Start price feed
    if [ -f /app/scripts/price_feed.js ]; then
        log_info "Starting Oracle Price Feed..."
        node /app/scripts/price_feed.js >> /app/scripts/logs/price_feed.log 2>&1 &
        PRICE_FEED_PID=$!
        log_success "Price feed started (PID: $PRICE_FEED_PID)"
    else
        log_warn "price_feed.js not found, skipping"
    fi

    # Start battle monitor
    if [ -f /app/scripts/battle_monitor.js ]; then
        log_info "Starting Battle Monitor..."
        node /app/scripts/battle_monitor.js >> /app/scripts/logs/battle_monitor.log 2>&1 &
        BATTLE_MONITOR_PID=$!
        log_success "Battle monitor started (PID: $BATTLE_MONITOR_PID)"
    else
        log_warn "battle_monitor.js not found, skipping"
    fi

    # Start battle resolver
    if [ -f /app/scripts/battle_resolver.js ]; then
        log_info "Starting Battle Resolver..."
        node /app/scripts/battle_resolver.js >> /app/scripts/logs/battle_resolver.log 2>&1 &
        BATTLE_RESOLVER_PID=$!
        log_success "Battle resolver started (PID: $BATTLE_RESOLVER_PID)"
    else
        log_warn "battle_resolver.js not found, skipping"
    fi
}

# -----------------------------------------------------------------------------
# Signal Handlers for Graceful Shutdown
# -----------------------------------------------------------------------------
cleanup() {
    log_info "Received shutdown signal, cleaning up..."

    # Kill background services
    pkill -P $$ || true

    log_success "Cleanup complete"
    exit 0
}

trap cleanup SIGTERM SIGINT

# -----------------------------------------------------------------------------
# Main Execution
# -----------------------------------------------------------------------------
main() {
    log_info "=============================================="
    log_info "  FlashDuel Backend Starting..."
    log_info "=============================================="

    # Run all startup steps
    preflight_checks
    deploy_contracts
    start_linera_service
    configure_battle
    start_background_services

    log_success "=============================================="
    log_success "  FlashDuel Backend Ready!"
    log_success "=============================================="
    log_info "Linera service: http://localhost:8080"
    log_info "Logs: $LOG_FILE"
    log_info ""
    log_info "Press Ctrl+C to stop"

    # Keep container running and tail logs
    tail -f "$LOG_FILE" /app/scripts/logs/*.log 2>/dev/null || tail -f "$LOG_FILE"
}

# Start main execution
main
