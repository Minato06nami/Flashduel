#!/bin/bash
# ==============================================================================
# FlashDuel Health Check Script
# Comprehensive health verification for backend service
# ==============================================================================

set -e

# Configuration
SERVICE_URL="${SERVICE_URL:-http://localhost:8080}"
ENV_FILE="${ENV_FILE:-/app/frontend/.env}"
TIMEOUT=5

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Health check result
HEALTHY=true

# Check 1: Linera service HTTP endpoint
check_service() {
    if curl -sf --max-time $TIMEOUT "$SERVICE_URL/" > /dev/null 2>&1; then
        echo -e "${GREEN}✓${NC} Linera service responding"
        return 0
    else
        echo -e "${RED}✗${NC} Linera service not responding"
        HEALTHY=false
        return 1
    fi
}

# Check 2: .env file exists and has content
check_env() {
    if [ -f "$ENV_FILE" ]; then
        if [ -s "$ENV_FILE" ]; then
            echo -e "${GREEN}✓${NC} .env file exists and non-empty"
            return 0
        else
            echo -e "${YELLOW}⚠${NC} .env file exists but is empty"
            HEALTHY=false
            return 1
        fi
    else
        echo -e "${RED}✗${NC} .env file not found"
        HEALTHY=false
        return 1
    fi
}

# Check 3: Required environment variables in .env
check_env_vars() {
    local required_vars=(
        "VITE_BATTLE_CHAIN_ID"
        "VITE_ORACLE_CHAIN_ID"
        "VITE_PLAYER_CHAIN_ID"
        "VITE_BOT_CHAIN_ID"
        "VITE_BATTLE_APP_ID"
        "VITE_ORACLE_APP_ID"
        "VITE_PLAYER_APP_ID"
        "VITE_BOT_APP_ID"
    )

    if [ ! -f "$ENV_FILE" ]; then
        echo -e "${RED}✗${NC} Cannot check env vars (.env missing)"
        return 1
    fi

    local missing=0
    for var in "${required_vars[@]}"; do
        if ! grep -q "^$var=" "$ENV_FILE"; then
            echo -e "${RED}✗${NC} Missing env var: $var"
            HEALTHY=false
            ((missing++))
        fi
    done

    if [ $missing -eq 0 ]; then
        echo -e "${GREEN}✓${NC} All required env vars present"
        return 0
    else
        return 1
    fi
}

# Check 4: Linera process running
check_process() {
    if pgrep -f "linera service" > /dev/null; then
        echo -e "${GREEN}✓${NC} Linera service process running"
        return 0
    else
        echo -e "${RED}✗${NC} Linera service process not found"
        HEALTHY=false
        return 1
    fi
}

# Check 5: Background services running
check_background_services() {
    local services=("price_feed" "battle_monitor" "battle_resolver")
    local running=0

    for service in "${services[@]}"; do
        if pgrep -f "$service.js" > /dev/null; then
            ((running++))
        fi
    done

    if [ $running -eq ${#services[@]} ]; then
        echo -e "${GREEN}✓${NC} All background services running ($running/${#services[@]})"
        return 0
    elif [ $running -gt 0 ]; then
        echo -e "${YELLOW}⚠${NC} Some background services running ($running/${#services[@]})"
        return 0
    else
        echo -e "${YELLOW}⚠${NC} No background services running (non-fatal)"
        return 0
    fi
}

# Run all checks
main() {
    echo "FlashDuel Health Check"
    echo "======================"

    check_service
    check_env
    check_env_vars
    check_process
    check_background_services

    echo ""
    if [ "$HEALTHY" = true ]; then
        echo -e "${GREEN}Status: HEALTHY${NC}"
        exit 0
    else
        echo -e "${RED}Status: UNHEALTHY${NC}"
        exit 1
    fi
}

main
