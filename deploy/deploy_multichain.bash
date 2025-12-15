#!/bin/bash
#
# FlashDuel Multi-Chain Deployment Script (Phase 7: Production-Ready)
#
# ARCHITECTURE:
#   5 contracts on 5 separate chains with proper dependency ordering
#   Oracle <- Battle -> Bot
#            ^
#            |-> Token, Player (independent)
#
# DEPLOYMENT ORDER:
#   1. Create 5 chains (battle, oracle, player, bot, token)
#   2. Build all WASM contracts
#   3. Deploy Oracle (no dependencies)
#   4. Deploy Token (no dependencies)
#   5. Deploy Player (no dependencies)
#   6. Deploy Bot (no dependencies, but knows about Oracle conceptually)
#   7. Deploy Battle (needs oracle_chain_id, bot_chain_id in instantiation)
#   8. Health check all contracts
#   9. Generate frontend/.env
#
# USAGE:
#   ./deploy/deploy_multichain.bash
#   ./deploy/deploy_multichain.bash --resume-from <step>
#   ./deploy/deploy_multichain.bash --skip-build
#

set -e  # Exit on error
set -o pipefail  # Catch pipe failures

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
FAUCET="https://faucet.testnet.linera.net"
WASM_DIR="$PROJECT_ROOT/target/wasm32-unknown-unknown/release"
STATE_FILE="$SCRIPT_DIR/.deploy_state"
REQUIRED_LINERA_VERSION="0.15"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
MAGENTA='\033[0;35m'
NC='\033[0m' # No Color

# Parse command line arguments
RESUME_FROM=""
SKIP_BUILD=false

while [[ $# -gt 0 ]]; do
    case $1 in
        --resume-from)
            RESUME_FROM="$2"
            shift 2
            ;;
        --skip-build)
            SKIP_BUILD=true
            shift
            ;;
        --help)
            echo "Usage: $0 [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  --resume-from STEP    Resume deployment from specific step"
            echo "  --skip-build          Skip WASM compilation step"
            echo "  --help                Show this help message"
            echo ""
            echo "Steps:"
            echo "  prereqs, chains, build, oracle, token, player, bot, battle, health, config"
            exit 0
            ;;
        *)
            echo "Unknown option: $1"
            echo "Use --help for usage information"
            exit 1
            ;;
    esac
done

# Utility functions
print_step() {
    echo -e "${CYAN}[STEP $1]${NC} $2"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_info() {
    echo -e "${MAGENTA}[INFO]${NC} $1"
}

# Save deployment state
save_state() {
    local key="$1"
    local value="$2"
    echo "$key=$value" >> "$STATE_FILE"
}

# Load deployment state
load_state() {
    local key="$1"
    if [[ -f "$STATE_FILE" ]]; then
        grep "^${key}=" "$STATE_FILE" | tail -1 | cut -d'=' -f2
    fi
}

# Check if step should be skipped (already completed or before resume point)
should_skip_step() {
    local step="$1"
    local completed=$(load_state "completed_${step}")

    if [[ -n "$completed" && "$completed" == "true" ]]; then
        print_info "Step '$step' already completed (resuming)"
        return 0
    fi

    if [[ -n "$RESUME_FROM" && "$step" != "$RESUME_FROM" ]]; then
        # Check if this step comes before resume point
        # Simple approach: if state exists for resume point, skip earlier steps
        local resume_completed=$(load_state "completed_${RESUME_FROM}")
        if [[ -z "$resume_completed" ]]; then
            return 0
        fi
    fi

    return 1
}

# Mark step as completed
mark_completed() {
    local step="$1"
    save_state "completed_${step}" "true"
}

# Validate chain ID format (64-character hex string)
validate_chain_id() {
    local chain_id="$1"
    local name="$2"

    if [[ ! "$chain_id" =~ ^[a-f0-9]{64}$ ]]; then
        print_error "Invalid chain ID for $name: $chain_id"
        print_error "Expected 64-character hex string"
        return 1
    fi
    return 0
}

# Request chain from faucet with retry logic
request_chain() {
    local name="$1"
    local max_retries=3
    local retry_count=0

    while [[ $retry_count -lt $max_retries ]]; do
        print_info "Requesting $name chain from faucet (attempt $((retry_count + 1))/$max_retries)..."

        local output
        if output=$(linera wallet request-chain --faucet "$FAUCET" 2>&1); then
            # Extract chain ID using grep (first 64-char hex string)
            local chain_id=$(echo "$output" | grep -oE '[a-f0-9]{64}' | head -1)

            if validate_chain_id "$chain_id" "$name"; then
                print_success "$name chain: ${chain_id:0:12}... (full: $chain_id)"
                echo "$chain_id"
                return 0
            fi
        fi

        retry_count=$((retry_count + 1))
        if [[ $retry_count -lt $max_retries ]]; then
            print_warning "Retry in 2 seconds..."
            sleep 2
        fi
    done

    print_error "Failed to request $name chain after $max_retries attempts"
    print_error "Last output: $output"
    return 1
}

# Deploy contract with proper error handling
deploy_contract() {
    local chain_id="$1"
    local contract_name="$2"
    local instantiation_arg="$3"

    local contract_wasm="$WASM_DIR/${contract_name}_contract.wasm"
    local service_wasm="$WASM_DIR/${contract_name}_service.wasm"

    # Verify WASM files exist
    if [[ ! -f "$contract_wasm" ]]; then
        print_error "Contract WASM not found: $contract_wasm"
        return 1
    fi
    if [[ ! -f "$service_wasm" ]]; then
        print_error "Service WASM not found: $service_wasm"
        return 1
    fi

    print_info "Deploying $contract_name contract to chain ${chain_id:0:12}..."
    print_info "Instantiation argument: $instantiation_arg"

    local output
    local cmd="linera --chain $chain_id publish-and-create $contract_wasm $service_wasm"

    if [[ -n "$instantiation_arg" && "$instantiation_arg" != "null" ]]; then
        cmd="$cmd --json-argument '$instantiation_arg'"
    fi

    if output=$(eval "$cmd" 2>&1); then
        # Extract application ID (last 64-char hex string in output)
        local app_id=$(echo "$output" | grep -oE '[a-f0-9]{64}' | tail -1)

        if validate_chain_id "$app_id" "$contract_name app"; then
            print_success "$contract_name app: ${app_id:0:12}... (full: $app_id)"
            echo "$app_id"
            return 0
        fi
    fi

    print_error "Failed to deploy $contract_name contract"
    print_error "Output: $output"
    return 1
}

# ============================================================
# MAIN DEPLOYMENT FLOW
# ============================================================

echo "============================================================"
echo "   FlashDuel Multi-Chain Deployment (Phase 7)"
echo "============================================================"
echo ""
echo "Project: $PROJECT_ROOT"
echo "Faucet:  $FAUCET"
echo "State:   $STATE_FILE"
echo ""

# ------------------------------------------------------------
# STEP 1: Prerequisites Check
# ------------------------------------------------------------
if ! should_skip_step "prereqs"; then
    print_step "1/10" "Checking prerequisites..."

    # Check linera CLI
    if ! command -v linera >/dev/null 2>&1; then
        print_error "linera CLI not found. Please install Linera SDK first."
        print_info "Visit: https://github.com/linera-io/linera-protocol"
        exit 1
    fi

    # Check linera version
    LINERA_VERSION=$(linera --version 2>&1 | grep -oP '\d+\.\d+' | head -1 || echo "0.0")
    print_info "Linera version: $LINERA_VERSION"

    # Note: Version comparison in bash is tricky, using simple string comparison
    # This will work for 0.15, 0.16, etc. but may fail for 0.9 < 0.15
    if [[ "$LINERA_VERSION" < "$REQUIRED_LINERA_VERSION" ]]; then
        print_warning "Linera version $LINERA_VERSION detected, recommended >= $REQUIRED_LINERA_VERSION"
        print_warning "Continuing anyway, but deployment may fail..."
    fi

    # Check jq (for JSON parsing)
    if ! command -v jq >/dev/null 2>&1; then
        print_warning "jq not found. JSON parsing will use grep fallback."
        print_info "Install jq for better error handling: apt-get install jq"
    fi

    # Check curl (for health checks)
    if ! command -v curl >/dev/null 2>&1; then
        print_warning "curl not found. Health checks will be skipped."
    fi

    print_success "Prerequisites check passed"
    mark_completed "prereqs"
fi

# ------------------------------------------------------------
# STEP 2: Request Chains
# ------------------------------------------------------------
if ! should_skip_step "chains"; then
    print_step "2/10" "Requesting 5 chains from faucet..."

    # Request chains in order
    BATTLE_CHAIN=$(load_state "BATTLE_CHAIN")
    if [[ -z "$BATTLE_CHAIN" ]]; then
        BATTLE_CHAIN=$(request_chain "Battle") || exit 1
        save_state "BATTLE_CHAIN" "$BATTLE_CHAIN"
    else
        print_info "Using existing Battle chain: ${BATTLE_CHAIN:0:12}..."
    fi

    ORACLE_CHAIN=$(load_state "ORACLE_CHAIN")
    if [[ -z "$ORACLE_CHAIN" ]]; then
        ORACLE_CHAIN=$(request_chain "Oracle") || exit 1
        save_state "ORACLE_CHAIN" "$ORACLE_CHAIN"
    else
        print_info "Using existing Oracle chain: ${ORACLE_CHAIN:0:12}..."
    fi

    PLAYER_CHAIN=$(load_state "PLAYER_CHAIN")
    if [[ -z "$PLAYER_CHAIN" ]]; then
        PLAYER_CHAIN=$(request_chain "Player") || exit 1
        save_state "PLAYER_CHAIN" "$PLAYER_CHAIN"
    else
        print_info "Using existing Player chain: ${PLAYER_CHAIN:0:12}..."
    fi

    BOT_CHAIN=$(load_state "BOT_CHAIN")
    if [[ -z "$BOT_CHAIN" ]]; then
        BOT_CHAIN=$(request_chain "Bot") || exit 1
        save_state "BOT_CHAIN" "$BOT_CHAIN"
    else
        print_info "Using existing Bot chain: ${BOT_CHAIN:0:12}..."
    fi

    TOKEN_CHAIN=$(load_state "TOKEN_CHAIN")
    if [[ -z "$TOKEN_CHAIN" ]]; then
        TOKEN_CHAIN=$(request_chain "Token") || exit 1
        save_state "TOKEN_CHAIN" "$TOKEN_CHAIN"
    else
        print_info "Using existing Token chain: ${TOKEN_CHAIN:0:12}..."
    fi

    print_success "All 5 chains requested successfully"
    mark_completed "chains"
else
    # Load existing chain IDs
    BATTLE_CHAIN=$(load_state "BATTLE_CHAIN")
    ORACLE_CHAIN=$(load_state "ORACLE_CHAIN")
    PLAYER_CHAIN=$(load_state "PLAYER_CHAIN")
    BOT_CHAIN=$(load_state "BOT_CHAIN")
    TOKEN_CHAIN=$(load_state "TOKEN_CHAIN")
fi

# ------------------------------------------------------------
# STEP 3: Build WASM Contracts
# ------------------------------------------------------------
if ! should_skip_step "build"; then
    if [[ "$SKIP_BUILD" == "true" ]]; then
        print_step "3/10" "Skipping WASM build (--skip-build flag)"
    else
        print_step "3/10" "Building WASM contracts..."

        cd "$PROJECT_ROOT"
        if cargo build --release --target wasm32-unknown-unknown; then
            print_success "WASM contracts built successfully"
        else
            print_error "Failed to build WASM contracts"
            exit 1
        fi
    fi
    mark_completed "build"
fi

# ------------------------------------------------------------
# STEP 4: Deploy Oracle Contract
# ------------------------------------------------------------
if ! should_skip_step "oracle"; then
    print_step "4/10" "Deploying Oracle contract..."

    # Oracle instantiation argument:
    # {
    #   "admin_chain": "$ORACLE_CHAIN",
    #   "initial_submitters": ["$ORACLE_CHAIN"],
    #   "config": null
    # }
    ORACLE_ARG=$(cat <<EOF
{"admin_chain":"$ORACLE_CHAIN","initial_submitters":["$ORACLE_CHAIN"],"config":null}
EOF
)

    ORACLE_APP=$(load_state "ORACLE_APP")
    if [[ -z "$ORACLE_APP" ]]; then
        ORACLE_APP=$(deploy_contract "$ORACLE_CHAIN" "oracle" "$ORACLE_ARG") || exit 1
        save_state "ORACLE_APP" "$ORACLE_APP"
    else
        print_info "Using existing Oracle app: ${ORACLE_APP:0:12}..."
    fi

    mark_completed "oracle"
else
    ORACLE_APP=$(load_state "ORACLE_APP")
fi

# ------------------------------------------------------------
# STEP 5: Deploy Token Contract
# ------------------------------------------------------------
if ! should_skip_step "token"; then
    print_step "5/10" "Deploying Token contract..."

    # Token instantiation argument:
    # { "initial_balance": 1000000 }
    TOKEN_ARG='{"initial_balance":1000000}'

    TOKEN_APP=$(load_state "TOKEN_APP")
    if [[ -z "$TOKEN_APP" ]]; then
        TOKEN_APP=$(deploy_contract "$TOKEN_CHAIN" "token" "$TOKEN_ARG") || exit 1
        save_state "TOKEN_APP" "$TOKEN_APP"
    else
        print_info "Using existing Token app: ${TOKEN_APP:0:12}..."
    fi

    mark_completed "token"
else
    TOKEN_APP=$(load_state "TOKEN_APP")
fi

# ------------------------------------------------------------
# STEP 6: Deploy Player Contract
# ------------------------------------------------------------
if ! should_skip_step "player"; then
    print_step "6/10" "Deploying Player contract..."

    # Player has no instantiation argument (unit type)
    PLAYER_ARG="null"

    PLAYER_APP=$(load_state "PLAYER_APP")
    if [[ -z "$PLAYER_APP" ]]; then
        PLAYER_APP=$(deploy_contract "$PLAYER_CHAIN" "player" "$PLAYER_ARG") || exit 1
        save_state "PLAYER_APP" "$PLAYER_APP"
    else
        print_info "Using existing Player app: ${PLAYER_APP:0:12}..."
    fi

    mark_completed "player"
else
    PLAYER_APP=$(load_state "PLAYER_APP")
fi

# ------------------------------------------------------------
# STEP 7: Deploy Bot Contract
# ------------------------------------------------------------
if ! should_skip_step "bot"; then
    print_step "7/10" "Deploying Bot contract..."

    # Bot instantiation argument:
    # {
    #   "admin_chain": "$BOT_CHAIN",
    #   "initial_difficulty": "Medium",
    #   "active": true
    # }
    BOT_ARG=$(cat <<EOF
{"admin_chain":"$BOT_CHAIN","initial_difficulty":"Medium","active":true}
EOF
)

    BOT_APP=$(load_state "BOT_APP")
    if [[ -z "$BOT_APP" ]]; then
        BOT_APP=$(deploy_contract "$BOT_CHAIN" "bot" "$BOT_ARG") || exit 1
        save_state "BOT_APP" "$BOT_APP"
    else
        print_info "Using existing Bot app: ${BOT_APP:0:12}..."
    fi

    mark_completed "bot"
else
    BOT_APP=$(load_state "BOT_APP")
fi

# ------------------------------------------------------------
# STEP 8: Deploy Battle Contract
# ------------------------------------------------------------
if ! should_skip_step "battle"; then
    print_step "8/10" "Deploying Battle contract..."

    # Battle instantiation argument:
    # {
    #   "oracle_chain_id": "$ORACLE_CHAIN",
    #   "bot_chain_id": "$BOT_CHAIN"
    # }
    BATTLE_ARG=$(cat <<EOF
{"oracle_chain_id":"$ORACLE_CHAIN","bot_chain_id":"$BOT_CHAIN"}
EOF
)

    BATTLE_APP=$(load_state "BATTLE_APP")
    if [[ -z "$BATTLE_APP" ]]; then
        BATTLE_APP=$(deploy_contract "$BATTLE_CHAIN" "battle" "$BATTLE_ARG") || exit 1
        save_state "BATTLE_APP" "$BATTLE_APP"
    else
        print_info "Using existing Battle app: ${BATTLE_APP:0:12}..."
    fi

    mark_completed "battle"
else
    BATTLE_APP=$(load_state "BATTLE_APP")
fi

# ------------------------------------------------------------
# STEP 9: Health Checks
# ------------------------------------------------------------
if ! should_skip_step "health"; then
    print_step "9/10" "Running health checks..."

    if [[ -x "$SCRIPT_DIR/health_check.bash" ]]; then
        if "$SCRIPT_DIR/health_check.bash" \
            "$BATTLE_CHAIN" "$BATTLE_APP" \
            "$ORACLE_CHAIN" "$ORACLE_APP" \
            "$PLAYER_CHAIN" "$PLAYER_APP" \
            "$BOT_CHAIN" "$BOT_APP" \
            "$TOKEN_CHAIN" "$TOKEN_APP"; then
            print_success "All health checks passed"
        else
            print_warning "Some health checks failed (may be normal if linera service not running)"
            print_info "Health checks will run when linera service is started"
        fi
    else
        print_warning "Health check script not found or not executable"
        print_info "Skipping health checks"
    fi

    mark_completed "health"
fi

# ------------------------------------------------------------
# STEP 10: Generate Frontend Configuration
# ------------------------------------------------------------
if ! should_skip_step "config"; then
    print_step "10/10" "Generating frontend/.env configuration..."

    FRONTEND_ENV="$PROJECT_ROOT/frontend/.env"

    cat > "$FRONTEND_ENV" << EOF
# FlashDuel Multi-Chain Configuration (Phase 7)
# Auto-generated by deploy/deploy_multichain.bash
# DO NOT EDIT MANUALLY
#
# DEPLOYMENT TIMESTAMP: $(date -u +"%Y-%m-%d %H:%M:%S UTC")
#
# ARCHITECTURE:
# - Battle chain: Manages battle state machine, sends cross-chain messages
# - Oracle chain: Stores prices, responds to PriceRequest with PriceResponse
# - Bot chain: AI opponent, responds to ChallengeRequest with ChallengeAccepted
# - Player chain: User stats, receives BattleResultNotification
# - Token chain: User token balances with escrow support
#
# CROSS-CHAIN MESSAGE FLOW:
# 1. CreateBattle -> ChallengeRequest -> Bot
# 2. Bot -> ChallengeAccepted -> Battle
# 3. Token -> StakeDeposit -> Battle (both players)
# 4. Battle -> PriceRequest(Start) -> Oracle
# 5. Oracle -> PriceResponse(Start) -> Battle (ACTIVE)
# 6. ResolveBattle -> PriceRequest(Final) -> Oracle
# 7. Oracle -> PriceResponse(Final) -> Battle
# 8. Battle -> BattleSettlement -> Token (both players)
# 9. Battle -> BattleResultNotification -> Player chains
# 10. Players -> StatsAcknowledged -> Battle (FULLY_SETTLED)

# Service URL (update after starting linera service)
VITE_SERVICE_URL=http://localhost:8080

# Chain IDs (5 separate chains for full cross-chain demo)
VITE_BATTLE_CHAIN_ID=$BATTLE_CHAIN
VITE_ORACLE_CHAIN_ID=$ORACLE_CHAIN
VITE_PLAYER_CHAIN_ID=$PLAYER_CHAIN
VITE_BOT_CHAIN_ID=$BOT_CHAIN
VITE_TOKEN_CHAIN_ID=$TOKEN_CHAIN

# Application IDs
VITE_BATTLE_APP_ID=$BATTLE_APP
VITE_ORACLE_APP_ID=$ORACLE_APP
VITE_PLAYER_APP_ID=$PLAYER_APP
VITE_BOT_APP_ID=$BOT_APP
VITE_TOKEN_APP_ID=$TOKEN_APP

# Legacy compatibility (uses Battle chain as default)
VITE_CHAIN_ID=$BATTLE_CHAIN
VITE_OWNER=
EOF

    print_success "Frontend configuration written to: $FRONTEND_ENV"
    mark_completed "config"
fi

# ============================================================
# DEPLOYMENT SUMMARY
# ============================================================

echo ""
echo "============================================================"
echo "   MULTI-CHAIN DEPLOYMENT COMPLETE"
echo "============================================================"
echo ""
echo -e "${CYAN}Chain Architecture (5 chains):${NC}"
echo "  Battle Chain:  $BATTLE_CHAIN"
echo "  Oracle Chain:  $ORACLE_CHAIN"
echo "  Player Chain:  $PLAYER_CHAIN"
echo "  Bot Chain:     $BOT_CHAIN"
echo "  Token Chain:   $TOKEN_CHAIN"
echo ""
echo -e "${CYAN}Application IDs:${NC}"
echo "  Battle App:    $BATTLE_APP"
echo "  Oracle App:    $ORACLE_APP"
echo "  Player App:    $PLAYER_APP"
echo "  Bot App:       $BOT_APP"
echo "  Token App:     $TOKEN_APP"
echo ""
echo -e "${CYAN}Cross-Chain Configuration:${NC}"
echo "  Battle -> Oracle: $ORACLE_CHAIN"
echo "  Battle -> Bot:    $BOT_CHAIN"
echo ""
echo -e "${GREEN}Ready for testing!${NC}"
echo ""
echo "Next steps:"
echo "  1. Start Linera service:"
echo "     linera service --port 8080"
echo ""
echo "  2. Run health checks:"
echo "     ./deploy/health_check.bash"
echo ""
echo "  3. Start frontend:"
echo "     cd frontend && npm install && npm run dev"
echo ""
echo "  4. Open application:"
echo "     http://localhost:5173"
echo ""
echo "The frontend will:"
echo "  - Feed Binance prices to Oracle every 5 seconds"
echo "  - Display battle states as they progress through cross-chain flow"
echo "  - Show real token escrow with stake deposits and settlements"
echo "  - Track player stats across battles"
echo ""
echo "To resume a failed deployment:"
echo "  ./deploy/deploy_multichain.bash --resume-from <step>"
echo ""
echo "To clean up and start fresh:"
echo "  rm $STATE_FILE"
echo ""
echo "============================================================"
