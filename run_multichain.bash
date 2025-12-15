#!/bin/bash
set -e

echo "=============================================="
echo "  FlashDuel Multi-Chain Deployment (Wave 6)  "
echo "=============================================="
echo ""

# Configuration
FAUCET="https://faucet.testnet-conway.linera.net"
WASM_DIR="target/wasm32-unknown-unknown/release"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

print_step() {
    echo -e "${CYAN}[STEP $1]${NC} $2"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_info() {
    echo -e "${YELLOW}[INFO]${NC} $1"
}

# Check if linera CLI is available
if ! command -v linera &> /dev/null; then
    print_error "linera CLI not found. Please install Linera SDK first."
    exit 1
fi

# Step 1: Request 4 separate chains (Battle, Oracle, Player, Bot)
print_step "1/11" "Requesting Battle chain from faucet..."
BATTLE_CHAIN_OUTPUT=$(linera wallet request-chain --faucet $FAUCET 2>&1)
BATTLE_CHAIN=$(echo "$BATTLE_CHAIN_OUTPUT" | grep -oE '[a-f0-9]{64}' | head -1)
if [ -z "$BATTLE_CHAIN" ]; then
    print_error "Failed to get Battle chain. Output: $BATTLE_CHAIN_OUTPUT"
    exit 1
fi
print_success "Battle chain: ${BATTLE_CHAIN:0:12}..."

print_step "2/11" "Requesting Oracle chain from faucet..."
ORACLE_CHAIN_OUTPUT=$(linera wallet request-chain --faucet $FAUCET 2>&1)
ORACLE_CHAIN=$(echo "$ORACLE_CHAIN_OUTPUT" | grep -oE '[a-f0-9]{64}' | head -1)
if [ -z "$ORACLE_CHAIN" ]; then
    print_error "Failed to get Oracle chain. Output: $ORACLE_CHAIN_OUTPUT"
    exit 1
fi
print_success "Oracle chain: ${ORACLE_CHAIN:0:12}..."

print_step "3/11" "Requesting Player chain from faucet..."
PLAYER_CHAIN_OUTPUT=$(linera wallet request-chain --faucet $FAUCET 2>&1)
PLAYER_CHAIN=$(echo "$PLAYER_CHAIN_OUTPUT" | grep -oE '[a-f0-9]{64}' | head -1)
if [ -z "$PLAYER_CHAIN" ]; then
    print_error "Failed to get Player chain. Output: $PLAYER_CHAIN_OUTPUT"
    exit 1
fi
print_success "Player chain: ${PLAYER_CHAIN:0:12}..."

print_step "4/11" "Requesting Bot chain from faucet..."
BOT_CHAIN_OUTPUT=$(linera wallet request-chain --faucet $FAUCET 2>&1)
BOT_CHAIN=$(echo "$BOT_CHAIN_OUTPUT" | grep -oE '[a-f0-9]{64}' | head -1)
if [ -z "$BOT_CHAIN" ]; then
    print_error "Failed to get Bot chain. Output: $BOT_CHAIN_OUTPUT"
    exit 1
fi
print_success "Bot chain: ${BOT_CHAIN:0:12}..."

# Step 2: Build contracts
print_step "5/11" "Building WASM contracts..."
cargo build --release --target wasm32-unknown-unknown
print_success "Contracts built successfully"

# Step 3: Deploy Battle contract to Battle chain
# IMPORTANT: Deploy without chain IDs first, then configure after all chains are deployed
print_step "6/11" "Deploying Battle contract to Battle chain..."
BATTLE_DEPLOY_OUTPUT=$(linera publish-and-create \
    $WASM_DIR/battle_contract.wasm \
    $WASM_DIR/battle_service.wasm \
    $BATTLE_CHAIN \
    --json-argument '{}' 2>&1)
BATTLE_APP=$(echo "$BATTLE_DEPLOY_OUTPUT" | grep -oE '[a-f0-9]{64}' | tail -1)
if [ -z "$BATTLE_APP" ]; then
    print_error "Failed to deploy Battle contract. Output: $BATTLE_DEPLOY_OUTPUT"
    exit 1
fi
print_success "Battle app: ${BATTLE_APP:0:12}..."

# Step 4: Deploy Oracle contract to Oracle chain
print_step "7/11" "Deploying Oracle contract to Oracle chain..."
ORACLE_INSTANTIATION_ARG="{\"admin_chain\":\"$BATTLE_CHAIN\",\"initial_submitters\":[\"$BATTLE_CHAIN\"],\"config\":null}"
ORACLE_DEPLOY_OUTPUT=$(linera publish-and-create \
    $WASM_DIR/oracle_contract.wasm \
    $WASM_DIR/oracle_service.wasm \
    $ORACLE_CHAIN \
    --json-argument "$ORACLE_INSTANTIATION_ARG" 2>&1)
ORACLE_APP=$(echo "$ORACLE_DEPLOY_OUTPUT" | grep -oE '[a-f0-9]{64}' | tail -1)
if [ -z "$ORACLE_APP" ]; then
    print_error "Failed to deploy Oracle contract. Output: $ORACLE_DEPLOY_OUTPUT"
    exit 1
fi
print_success "Oracle app: ${ORACLE_APP:0:12}..."

# Step 5: Deploy Player contract to Player chain
print_step "8/11" "Deploying Player contract to Player chain..."
# Player contract expects () as instantiation argument
PLAYER_DEPLOY_OUTPUT=$(linera publish-and-create \
    $WASM_DIR/player_contract.wasm \
    $WASM_DIR/player_service.wasm \
    $PLAYER_CHAIN \
    --json-argument "null" 2>&1)
PLAYER_APP=$(echo "$PLAYER_DEPLOY_OUTPUT" | grep -oE '[a-f0-9]{64}' | tail -1)
if [ -z "$PLAYER_APP" ]; then
    print_error "Failed to deploy Player contract. Output: $PLAYER_DEPLOY_OUTPUT"
    exit 1
fi
print_success "Player app: ${PLAYER_APP:0:12}..."

# Step 6: Deploy Bot contract to Bot chain
print_step "9/11" "Deploying Bot contract to Bot chain..."
BOT_INSTANTIATION_ARG="{\"admin_chain\":\"$BATTLE_CHAIN\",\"initial_difficulty\":\"Easy\",\"active\":true}"
BOT_DEPLOY_OUTPUT=$(linera publish-and-create \
    $WASM_DIR/bot_contract.wasm \
    $WASM_DIR/bot_service.wasm \
    $BOT_CHAIN \
    --json-argument "$BOT_INSTANTIATION_ARG" 2>&1)
BOT_APP=$(echo "$BOT_DEPLOY_OUTPUT" | grep -oE '[a-f0-9]{64}' | tail -1)
if [ -z "$BOT_APP" ]; then
    print_error "Failed to deploy Bot contract. Output: $BOT_DEPLOY_OUTPUT"
    exit 1
fi
print_success "Bot app: ${BOT_APP:0:12}..."

# Step 7: Document Configure command for after service starts
# IMPORTANT: Configure cannot run until linera service is started!
print_step "10/11" "Preparing Battle contract configuration..."
print_info "NOTE: Configuration must be run AFTER 'linera service --port 8080' is started"

# Build the Configure operation JSON
CONFIGURE_JSON="{\"Configure\":{\"oracle_chain_id\":\"$ORACLE_CHAIN\",\"bot_chain_id\":\"$BOT_CHAIN\"}}"

# Save configure command to a script for later use
cat > configure_battle.bash << CONFIGURE_EOF
#!/bin/bash
# Run this AFTER starting: linera service --port 8080

echo "Configuring Battle contract with cross-chain routes..."
curl -s -X POST \\
    "http://localhost:8080/chains/${BATTLE_CHAIN}/applications/${BATTLE_APP}" \\
    -H "Content-Type: application/json" \\
    -d '{"operation":{"Configure":{"oracle_chain_id":"${ORACLE_CHAIN}","bot_chain_id":"${BOT_CHAIN}"}}}'

echo ""
echo "Configuration complete!"
echo "  Oracle chain: ${ORACLE_CHAIN}"
echo "  Bot chain: ${BOT_CHAIN}"
CONFIGURE_EOF

chmod +x configure_battle.bash
print_success "Created configure_battle.bash script"
print_info "Run './configure_battle.bash' AFTER starting the linera service"

# Step 8: Write frontend configuration
print_step "11/11" "Writing frontend/.env configuration..."
cat > frontend/.env << EOF
# FlashDuel Multi-Chain Configuration (Wave 6)
# Auto-generated by run_multichain.bash
# DO NOT EDIT MANUALLY
#
# ARCHITECTURE:
# - Battle chain: Manages battle state machine, sends cross-chain messages
# - Oracle chain: Stores prices, responds to PriceRequest with PriceResponse
# - Bot chain: AI opponent, responds to ChallengeRequest with ChallengeAccepted
# - Player chain: User stats, receives BattleResultNotification
#
# CROSS-CHAIN MESSAGE FLOW:
# 1. CreateBattle -> ChallengeRequest -> Bot
# 2. Bot -> ChallengeAccepted -> Battle
# 3. Battle -> PriceRequest(Start) -> Oracle
# 4. Oracle -> PriceResponse(Start) -> Battle (ACTIVE)
# 5. ResolveBattle -> PriceRequest(Final) -> Oracle
# 6. Oracle -> PriceResponse(Final) -> Battle
# 7. Battle -> BattleResultNotification -> Players
# 8. Players -> StatsAcknowledged -> Battle (FULLY_SETTLED)

# Service URL
VITE_SERVICE_URL=http://localhost:8080

# Chain IDs (4 separate chains for full cross-chain demo)
VITE_BATTLE_CHAIN_ID=$BATTLE_CHAIN
VITE_ORACLE_CHAIN_ID=$ORACLE_CHAIN
VITE_PLAYER_CHAIN_ID=$PLAYER_CHAIN
VITE_BOT_CHAIN_ID=$BOT_CHAIN

# Application IDs
VITE_BATTLE_APP_ID=$BATTLE_APP
VITE_ORACLE_APP_ID=$ORACLE_APP
VITE_PLAYER_APP_ID=$PLAYER_APP
VITE_BOT_APP_ID=$BOT_APP

# Legacy compatibility (uses Battle chain as default)
VITE_CHAIN_ID=$BATTLE_CHAIN
VITE_OWNER=
EOF

print_success "frontend/.env written"

# Print summary
echo ""
echo "=============================================="
echo "        MULTI-CHAIN DEPLOYMENT COMPLETE      "
echo "=============================================="
echo ""
echo -e "${CYAN}Chain Architecture (4 chains):${NC}"
echo "  Battle Chain:  $BATTLE_CHAIN"
echo "  Oracle Chain:  $ORACLE_CHAIN"
echo "  Player Chain:  $PLAYER_CHAIN"
echo "  Bot Chain:     $BOT_CHAIN"
echo ""
echo -e "${CYAN}Application IDs:${NC}"
echo "  Battle App:    $BATTLE_APP"
echo "  Oracle App:    $ORACLE_APP"
echo "  Player App:    $PLAYER_APP"
echo "  Bot App:       $BOT_APP"
echo ""
echo -e "${CYAN}Cross-Chain Configuration:${NC}"
echo "  Battle -> Oracle: $ORACLE_CHAIN"
echo "  Battle -> Bot:    $BOT_CHAIN"
echo ""
echo -e "${GREEN}Ready for demo!${NC}"
echo ""
echo "Next steps:"
echo "  1. Start Linera service: linera service --port 8080"
echo "  2. Configure Battle contract: ./configure_battle.bash"
echo "  3. Start frontend: cd frontend && npm run dev"
echo "  4. Open http://localhost:5173"
echo ""
echo "The frontend will:"
echo "  - Feed Binance prices to Oracle every 5 seconds"
echo "  - Display blocking states as battles progress through the 8-message flow"
echo "  - Show cross-chain messages in the activity feed"
echo ""
echo "=============================================="
