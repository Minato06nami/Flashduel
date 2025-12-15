#!/bin/bash
# ==============================================================================
# FlashDuel Frontend Entry Point
# Waits for backend .env generation, then starts Vite dev server
# ==============================================================================

set -e
set -u
set -o pipefail

# -----------------------------------------------------------------------------
# Configuration
# -----------------------------------------------------------------------------
LOG_FILE="/logs/frontend.log"
SHARED_ENV="/app/shared/.env"
LOCAL_ENV="/app/.env"
MAX_WAIT=300  # 5 minutes timeout
VITE_PORT="${VITE_PORT:-5173}"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m'

# -----------------------------------------------------------------------------
# Logging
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
# Wait for Backend .env Generation
# -----------------------------------------------------------------------------
wait_for_env() {
    log_info "Waiting for backend to generate .env file..."
    log_info "Timeout: ${MAX_WAIT}s"

    local waited=0
    while [ $waited -lt $MAX_WAIT ]; do
        if [ -f "$SHARED_ENV" ]; then
            # Verify .env has content
            if [ -s "$SHARED_ENV" ]; then
                log_success "Backend .env found and non-empty"

                # Copy to local directory
                cp "$SHARED_ENV" "$LOCAL_ENV"
                log_success "Copied .env to frontend directory"

                # Display configuration (sanitized)
                log_info "Environment configuration:"
                grep "^VITE_" "$LOCAL_ENV" | while read -r line; do
                    log_info "  $line"
                done

                return 0
            else
                log_warn ".env exists but is empty, waiting..."
            fi
        fi

        sleep 5
        ((waited+=5))

        if [ $((waited % 30)) -eq 0 ]; then
            log_info "Still waiting... (${waited}/${MAX_WAIT}s)"
        fi
    done

    log_error "Backend .env not generated within ${MAX_WAIT}s timeout"
    log_error "Backend may have failed to deploy. Check backend logs:"
    log_error "  docker-compose logs backend"
    exit 1
}

# -----------------------------------------------------------------------------
# Configure Vite Server with COOP/COEP Headers
# -----------------------------------------------------------------------------
configure_vite() {
    log_info "Configuring Vite server..."

    # Verify vite.config.ts exists
    if [ ! -f /app/vite.config.ts ]; then
        log_error "vite.config.ts not found"
        exit 1
    fi

    # Check if COOP/COEP headers are configured
    if ! grep -q "Cross-Origin-Opener-Policy" /app/vite.config.ts; then
        log_warn "COOP/COEP headers not configured in vite.config.ts"
        log_warn "SharedArrayBuffer may not be available"
    else
        log_success "COOP/COEP headers configured for SharedArrayBuffer support"
    fi
}

# -----------------------------------------------------------------------------
# Start Vite Dev Server
# -----------------------------------------------------------------------------
start_vite() {
    log_info "Starting Vite dev server on port ${VITE_PORT}..."

    # Set environment variables for Vite
    export VITE_PORT
    export VITE_HOST=0.0.0.0

    # Start Vite with proper error handling
    if npm run dev -- --host 0.0.0.0 --port "${VITE_PORT}" 2>&1 | tee -a "$LOG_FILE"; then
        log_success "Vite dev server exited normally"
    else
        log_error "Vite dev server crashed"
        exit 1
    fi
}

# -----------------------------------------------------------------------------
# Pre-flight Checks
# -----------------------------------------------------------------------------
preflight_checks() {
    log_info "Running pre-flight checks..."

    # Check Node.js
    if ! command -v node &> /dev/null; then
        log_error "Node.js not found"
        exit 1
    fi
    log_success "Node.js: $(node --version)"

    # Check npm
    if ! command -v npm &> /dev/null; then
        log_error "npm not found"
        exit 1
    fi
    log_success "npm: $(npm --version)"

    # Verify dependencies installed
    if [ ! -d /app/node_modules ]; then
        log_error "node_modules not found. Dependencies not installed."
        exit 1
    fi
    log_success "Dependencies installed"

    # Check write permissions
    if [ ! -w /app ]; then
        log_error "Application directory not writable"
        exit 1
    fi

    log_success "Pre-flight checks passed"
}

# -----------------------------------------------------------------------------
# Signal Handlers
# -----------------------------------------------------------------------------
cleanup() {
    log_info "Received shutdown signal, stopping Vite server..."
    pkill -P $$ || true
    exit 0
}

trap cleanup SIGTERM SIGINT

# -----------------------------------------------------------------------------
# Main Execution
# -----------------------------------------------------------------------------
main() {
    log_info "=============================================="
    log_info "  FlashDuel Frontend Starting..."
    log_info "=============================================="

    preflight_checks
    wait_for_env
    configure_vite

    log_success "=============================================="
    log_success "  FlashDuel Frontend Ready!"
    log_success "=============================================="
    log_info "Vite server: http://localhost:${VITE_PORT}"
    log_info "Logs: $LOG_FILE"
    log_info ""

    start_vite
}

main
