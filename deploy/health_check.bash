#!/bin/bash
#
# FlashDuel Contract Health Check Script
#
# Verifies that all deployed contracts are responding to queries
# Can be run standalone or called from deploy_multichain.bash
#
# USAGE:
#   ./health_check.bash
#   ./health_check.bash <battle_chain> <battle_app> <oracle_chain> <oracle_app> ...
#

set -e
set -o pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATE_FILE="$SCRIPT_DIR/.deploy_state"
SERVICE_URL="${SERVICE_URL:-http://localhost:8080}"
TIMEOUT=5  # seconds
MAX_RETRIES=3

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

print_success() {
    echo -e "${GREEN}[✓]${NC} $1"
}

print_error() {
    echo -e "${RED}[✗]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[!]${NC} $1"
}

print_info() {
    echo -e "${CYAN}[i]${NC} $1"
}

# Load state helper
load_state() {
    local key="$1"
    if [[ -f "$STATE_FILE" ]]; then
        grep "^${key}=" "$STATE_FILE" | tail -1 | cut -d'=' -f2
    fi
}

# Check if linera service is running
check_service_running() {
    if ! curl -sf "$SERVICE_URL" >/dev/null 2>&1; then
        return 1
    fi
    return 0
}

# Health check a single contract using GraphQL introspection
check_contract_health() {
    local chain_id="$1"
    local app_id="$2"
    local name="$3"
    local retry_count=0

    print_info "Checking $name contract (chain: ${chain_id:0:12}..., app: ${app_id:0:12}...)"

    while [[ $retry_count -lt $MAX_RETRIES ]]; do
        # Try to query the contract's GraphQL schema (introspection query)
        local url="$SERVICE_URL/chains/$chain_id/applications/$app_id"
        local query='{"query":"{ __schema { queryType { name } } }"}'

        local response
        if response=$(curl -sf -X POST \
            -H "Content-Type: application/json" \
            -d "$query" \
            --max-time "$TIMEOUT" \
            "$url" 2>&1); then

            # Check if response contains data (indicating successful query)
            if echo "$response" | grep -q '"data"'; then
                print_success "$name contract is healthy"
                return 0
            fi
        fi

        retry_count=$((retry_count + 1))
        if [[ $retry_count -lt $MAX_RETRIES ]]; then
            print_warning "$name contract check failed (attempt $retry_count/$MAX_RETRIES), retrying..."
            sleep 1
        fi
    done

    print_error "$name contract health check failed after $MAX_RETRIES attempts"
    print_error "URL: $url"
    print_error "Response: ${response:0:200}"
    return 1
}

# Check contract state (more thorough than just connectivity)
check_contract_state() {
    local chain_id="$1"
    local app_id="$2"
    local name="$3"
    local state_query="$4"  # GraphQL query to check state

    local url="$SERVICE_URL/chains/$chain_id/applications/$app_id"

    local response
    if response=$(curl -sf -X POST \
        -H "Content-Type: application/json" \
        -d "{\"query\":\"$state_query\"}" \
        --max-time "$TIMEOUT" \
        "$url" 2>&1); then

        if echo "$response" | grep -q '"data"'; then
            print_success "$name contract state is valid"
            print_info "Response: ${response:0:200}"
            return 0
        fi
    fi

    print_warning "$name contract state check failed (may be normal for new contracts)"
    return 1
}

# ============================================================
# MAIN HEALTH CHECK FLOW
# ============================================================

echo "============================================================"
echo "   FlashDuel Contract Health Checks"
echo "============================================================"
echo ""
echo "Service URL: $SERVICE_URL"
echo "Timeout:     ${TIMEOUT}s"
echo ""

# Load chain/app IDs from arguments or state file
if [[ $# -ge 10 ]]; then
    # Arguments provided
    BATTLE_CHAIN="$1"
    BATTLE_APP="$2"
    ORACLE_CHAIN="$3"
    ORACLE_APP="$4"
    PLAYER_CHAIN="$5"
    PLAYER_APP="$6"
    BOT_CHAIN="$7"
    BOT_APP="$8"
    TOKEN_CHAIN="$9"
    TOKEN_APP="${10}"
else
    # Load from state file
    print_info "Loading deployment state from $STATE_FILE"

    BATTLE_CHAIN=$(load_state "BATTLE_CHAIN")
    BATTLE_APP=$(load_state "BATTLE_APP")
    ORACLE_CHAIN=$(load_state "ORACLE_CHAIN")
    ORACLE_APP=$(load_state "ORACLE_APP")
    PLAYER_CHAIN=$(load_state "PLAYER_CHAIN")
    PLAYER_APP=$(load_state "PLAYER_APP")
    BOT_CHAIN=$(load_state "BOT_CHAIN")
    BOT_APP=$(load_state "BOT_APP")
    TOKEN_CHAIN=$(load_state "TOKEN_CHAIN")
    TOKEN_APP=$(load_state "TOKEN_APP")

    if [[ -z "$BATTLE_CHAIN" || -z "$ORACLE_CHAIN" ]]; then
        print_error "No deployment state found. Run deploy_multichain.bash first."
        exit 1
    fi
fi

# Check if linera service is running
print_info "Checking if linera service is running at $SERVICE_URL..."
if ! check_service_running; then
    print_error "Linera service is not running or not accessible at $SERVICE_URL"
    print_info "Start the service with: linera service --port 8080"
    exit 1
fi
print_success "Linera service is running"
echo ""

# Track overall status
OVERALL_STATUS=0

# ------------------------------------------------------------
# Check Battle Contract
# ------------------------------------------------------------
echo "Checking Battle Contract..."
if ! check_contract_health "$BATTLE_CHAIN" "$BATTLE_APP" "Battle"; then
    OVERALL_STATUS=1
fi

# Try to check Battle contract state
BATTLE_STATE_QUERY='{ battles { id status } }'
check_contract_state "$BATTLE_CHAIN" "$BATTLE_APP" "Battle" "$BATTLE_STATE_QUERY" || true
echo ""

# ------------------------------------------------------------
# Check Oracle Contract
# ------------------------------------------------------------
echo "Checking Oracle Contract..."
if ! check_contract_health "$ORACLE_CHAIN" "$ORACLE_APP" "Oracle"; then
    OVERALL_STATUS=1
fi

# Try to check Oracle prices
ORACLE_STATE_QUERY='{ prices { market price timestamp } }'
check_contract_state "$ORACLE_CHAIN" "$ORACLE_APP" "Oracle" "$ORACLE_STATE_QUERY" || true
echo ""

# ------------------------------------------------------------
# Check Player Contract
# ------------------------------------------------------------
echo "Checking Player Contract..."
if ! check_contract_health "$PLAYER_CHAIN" "$PLAYER_APP" "Player"; then
    OVERALL_STATUS=1
fi

# Try to check Player stats
PLAYER_STATE_QUERY='{ stats { totalBattles wins losses } }'
check_contract_state "$PLAYER_CHAIN" "$PLAYER_APP" "Player" "$PLAYER_STATE_QUERY" || true
echo ""

# ------------------------------------------------------------
# Check Bot Contract
# ------------------------------------------------------------
echo "Checking Bot Contract..."
if ! check_contract_health "$BOT_CHAIN" "$BOT_APP" "Bot"; then
    OVERALL_STATUS=1
fi

# Try to check Bot configuration
BOT_STATE_QUERY='{ difficulty active battlesPlayed }'
check_contract_state "$BOT_CHAIN" "$BOT_APP" "Bot" "$BOT_STATE_QUERY" || true
echo ""

# ------------------------------------------------------------
# Check Token Contract
# ------------------------------------------------------------
echo "Checking Token Contract..."
if ! check_contract_health "$TOKEN_CHAIN" "$TOKEN_APP" "Token"; then
    OVERALL_STATUS=1
fi

# Try to check Token account
TOKEN_STATE_QUERY='{ account { balance totalLocked } }'
check_contract_state "$TOKEN_CHAIN" "$TOKEN_APP" "Token" "$TOKEN_STATE_QUERY" || true
echo ""

# ============================================================
# HEALTH CHECK SUMMARY
# ============================================================

echo "============================================================"
if [[ $OVERALL_STATUS -eq 0 ]]; then
    echo -e "${GREEN}   ALL HEALTH CHECKS PASSED${NC}"
else
    echo -e "${RED}   SOME HEALTH CHECKS FAILED${NC}"
fi
echo "============================================================"
echo ""

if [[ $OVERALL_STATUS -eq 0 ]]; then
    print_success "All contracts are healthy and responding"
    echo ""
    echo "Next steps:"
    echo "  - Start the frontend: cd frontend && npm run dev"
    echo "  - Test battle creation and oracle price feeds"
    echo "  - Monitor cross-chain messages in the activity feed"
else
    print_warning "Some contracts may not be responding correctly"
    echo ""
    echo "Troubleshooting:"
    echo "  1. Ensure linera service is running: linera service --port 8080"
    echo "  2. Check contract logs for errors"
    echo "  3. Verify chain IDs and app IDs are correct"
    echo "  4. Try redeploying failed contracts"
fi

echo ""
exit $OVERALL_STATUS
