#!/bin/bash
# FlashDuel Pre-Demo Health Check
# Run this before any demo to ensure all systems are operational

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Counters
PASSED=0
FAILED=0
WARNINGS=0

echo "================================================================"
echo "           FlashDuel Demo Readiness Check"
echo "================================================================"
echo "Time: $(date)"
echo ""

# Load environment
if [ ! -f frontend/.env ]; then
    echo -e "${RED}CRITICAL: frontend/.env not found${NC}"
    echo "Run deployment script first to create configuration"
    exit 1
fi

source frontend/.env

SERVICE_URL="${VITE_SERVICE_URL:-http://localhost:8080}"

echo -e "${BLUE}--- Service Configuration ---${NC}"
echo "Service URL: $SERVICE_URL"
echo ""

# Function to check chain health
check_chain() {
    local name=$1
    local chain_id_var=$2
    local chain_id=$(eval echo \$$chain_id_var)

    if [ -z "$chain_id" ]; then
        echo -e "${RED}  $name: Chain ID not configured (${chain_id_var})${NC}"
        ((FAILED++))
        return 1
    fi

    # Check if service is reachable
    local response=$(curl -s -o /dev/null -w "%{http_code}" "$SERVICE_URL/chains/$chain_id" 2>/dev/null || echo "000")

    if [ "$response" = "200" ]; then
        echo -e "${GREEN}  $name chain responding${NC} (${chain_id:0:16}...)"
        ((PASSED++))
        return 0
    else
        echo -e "${RED}  $name chain UNREACHABLE${NC} (HTTP $response)"
        echo "     Chain ID: $chain_id"
        ((FAILED++))
        return 1
    fi
}

# Function to check application ID
check_app_id() {
    local name=$1
    local app_id_var=$2
    local app_id=$(eval echo \$$app_id_var)

    if [ -z "$app_id" ]; then
        echo -e "${RED}  $name: App ID not configured (${app_id_var})${NC}"
        ((FAILED++))
        return 1
    fi

    # Validate format (should be 64 hex characters)
    if [[ ! $app_id =~ ^[0-9a-f]{64}$ ]]; then
        echo -e "${YELLOW}  $name: App ID format looks suspicious${NC}"
        echo "     Expected: 64 hex chars, got: ${#app_id} chars"
        ((WARNINGS++))
        return 1
    fi

    echo -e "${GREEN}  $name App ID configured${NC} (${app_id:0:16}...)"
    ((PASSED++))
    return 0
}

# Check GraphQL endpoint
check_graphql() {
    local chain_id=$1
    local app_id=$2
    local query='{"query":"{ __typename }"}'

    local response=$(curl -s -X POST \
        -H "Content-Type: application/json" \
        -d "$query" \
        "$SERVICE_URL/chains/$chain_id/applications/$app_id" 2>/dev/null || echo "")

    if [ -n "$response" ]; then
        echo -e "${GREEN}  GraphQL endpoint responding${NC}"
        ((PASSED++))
        return 0
    else
        echo -e "${RED}  GraphQL endpoint not responding${NC}"
        ((FAILED++))
        return 1
    fi
}

# Function to check Oracle price data
check_oracle_price() {
    if [ -z "$VITE_ORACLE_CHAIN_ID" ] || [ -z "$VITE_ORACLE_APP_ID" ]; then
        echo -e "${YELLOW}  Oracle not configured, skipping price check${NC}"
        ((WARNINGS++))
        return 1
    fi

    local query='{"query":"{ btcPrice { price timestamp market } }"}'
    local response=$(curl -s -X POST \
        -H "Content-Type: application/json" \
        -d "$query" \
        "$SERVICE_URL/chains/$VITE_ORACLE_CHAIN_ID/applications/$VITE_ORACLE_APP_ID" 2>/dev/null || echo "")

    if [ -n "$response" ] && [[ $response != *"error"* ]]; then
        echo -e "${GREEN}  Oracle has price data${NC}"
        # Extract price if possible (optional, not critical)
        ((PASSED++))
        return 0
    else
        echo -e "${YELLOW}  Oracle price query failed or no data${NC}"
        echo "     Response: ${response:0:100}"
        ((WARNINGS++))
        return 1
    fi
}

echo -e "${BLUE}--- Chain Health Check ---${NC}"
# Check all chains (note: using VITE_CHAIN_ID as battle chain for compatibility)
check_chain "BATTLE" "VITE_CHAIN_ID"
check_chain "PLAYER" "VITE_PLAYER_CHAIN_ID" || echo "     Note: Player chain may be same as Battle"
check_chain "BOT" "VITE_BOT_CHAIN_ID" || echo "     Note: Bot chain may be same as Battle"
check_chain "ORACLE" "VITE_ORACLE_CHAIN_ID" || echo "     Note: Oracle must be configured separately"

echo ""
echo -e "${BLUE}--- Application IDs ---${NC}"
check_app_id "BATTLE" "VITE_BATTLE_APP_ID"
check_app_id "PLAYER" "VITE_PLAYER_APP_ID"
check_app_id "ORACLE" "VITE_ORACLE_APP_ID"
check_app_id "BOT" "VITE_BOT_APP_ID"

echo ""
echo -e "${BLUE}--- Oracle Price Check ---${NC}"
check_oracle_price

echo ""
echo -e "${BLUE}--- Service URL Check ---${NC}"
if [ -n "$VITE_SERVICE_URL" ]; then
    echo -e "${GREEN}  Service URL configured: $VITE_SERVICE_URL${NC}"
    ((PASSED++))
else
    echo -e "${RED}  Service URL not configured${NC}"
    ((FAILED++))
fi

echo ""
echo -e "${BLUE}--- GraphQL Endpoint Test ---${NC}"
if [ -n "$VITE_BATTLE_APP_ID" ] && [ -n "$VITE_CHAIN_ID" ]; then
    check_graphql "$VITE_CHAIN_ID" "$VITE_BATTLE_APP_ID"
else
    echo -e "${YELLOW}  Skipping GraphQL test (missing config)${NC}"
    ((WARNINGS++))
fi

echo ""
echo "================================================================"
echo "                      RESULTS"
echo "================================================================"
echo -e "${GREEN}Passed:   $PASSED${NC}"
echo -e "${YELLOW}Warnings: $WARNINGS${NC}"
echo -e "${RED}Failed:   $FAILED${NC}"
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}================================================================${NC}"
    echo -e "${GREEN}      ALL CRITICAL CHECKS PASSED - READY FOR DEMO${NC}"
    echo -e "${GREEN}================================================================${NC}"
    if [ $WARNINGS -gt 0 ]; then
        echo ""
        echo -e "${YELLOW}Note: $WARNINGS warning(s) detected but not blocking${NC}"
    fi
    exit 0
else
    echo -e "${RED}================================================================${NC}"
    echo -e "${RED}      DEMO NOT READY - $FAILED CRITICAL FAILURES${NC}"
    echo -e "${RED}================================================================${NC}"
    echo ""
    echo "Fix the issues above before proceeding with demo"
    exit 1
fi
