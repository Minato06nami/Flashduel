#!/bin/bash
# FlashDuel Battle Orchestrator
# Coordinates the battle flow by simulating cross-chain responses
# This is needed because different apps on different chains can't communicate directly

set -e

# Load environment
if [ -f "frontend/.env" ]; then
    export $(grep -v '^#' frontend/.env | xargs)
fi

BATTLE_CHAIN="${VITE_BATTLE_CHAIN_ID:-}"
BATTLE_APP="${VITE_BATTLE_APP_ID:-}"
SERVICE_URL="${VITE_SERVICE_URL:-http://localhost:8080}"

if [ -z "$BATTLE_CHAIN" ] || [ -z "$BATTLE_APP" ]; then
    echo "Error: BATTLE_CHAIN or BATTLE_APP not set. Check frontend/.env"
    exit 1
fi

BATTLE_ENDPOINT="$SERVICE_URL/chains/$BATTLE_CHAIN/applications/$BATTLE_APP"
INTERVAL=3

echo "=============================================="
echo "  FlashDuel Battle Orchestrator"
echo "=============================================="
echo "Endpoint: $BATTLE_ENDPOINT"
echo "Interval: ${INTERVAL}s"
echo ""

# Track processed battle IDs to avoid duplicates
declare -A ACCEPTED_BATTLES
declare -A STARTED_BATTLES
declare -A RESOLVED_BATTLES

get_current_btc_price() {
    # Fetch BTC price from Binance
    local price_json=$(curl -s "https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT" 2>/dev/null)
    if [ -z "$price_json" ]; then
        echo "10000000" # Fallback price (100,000 cents = $1000)
        return
    fi
    local price=$(echo "$price_json" | jq -r '.price' 2>/dev/null | cut -d'.' -f1)
    if [ -z "$price" ] || [ "$price" = "null" ]; then
        echo "10000000"
        return
    fi
    echo "$((price * 100))" # Convert to cents
}

# Function to get random prediction (UP or DOWN)
get_random_prediction() {
    # Use multiple entropy sources for better randomness
    local entropy=$(( $(date +%s%N 2>/dev/null || date +%s)$$ ^ RANDOM ))
    if [ $((entropy % 2)) -eq 0 ]; then
        echo "UP"
    else
        echo "DOWN"
    fi
}

# Process battles
process_battles() {
    # Get all battles
    local battles_json=$(curl -s "$BATTLE_ENDPOINT" \
        -H "Content-Type: application/json" \
        -d '{"query":"{ battles { id status startedAt durationSeconds } }"}' 2>/dev/null)

    if [ -z "$battles_json" ]; then
        return
    fi

    # Parse battles and process each one
    local battles=$(echo "$battles_json" | jq -c '.data.battles[]' 2>/dev/null)

    while IFS= read -r battle; do
        [ -z "$battle" ] && continue

        local id=$(echo "$battle" | jq -r '.id')
        local status=$(echo "$battle" | jq -r '.status')
        local started_at=$(echo "$battle" | jq -r '.startedAt')
        local duration=$(echo "$battle" | jq -r '.durationSeconds')

        case "$status" in
            "CREATED")
                # Check if already accepted
                if [ "${ACCEPTED_BATTLES[$id]}" = "1" ]; then
                    continue
                fi

                # Accept challenge with random prediction
                local prediction=$(get_random_prediction)
                echo "[$(date +%H:%M:%S)] Battle $id: CREATED -> Accepting with prediction $prediction"

                curl -s "$BATTLE_ENDPOINT" \
                    -H "Content-Type: application/json" \
                    -d "{\"query\":\"mutation { acceptChallenge(battleId: $id, prediction: $prediction) }\"}" > /dev/null

                ACCEPTED_BATTLES[$id]=1
                ;;

            "FULLY_STAKED")
                # Check if already started
                if [ "${STARTED_BATTLES[$id]}" = "1" ]; then
                    continue
                fi

                # Submit start price
                local price=$(get_current_btc_price)
                echo "[$(date +%H:%M:%S)] Battle $id: FULLY_STAKED -> Submitting start price: $price cents"

                curl -s "$BATTLE_ENDPOINT" \
                    -H "Content-Type: application/json" \
                    -d "{\"query\":\"mutation { submitStartPrice(battleId: $id, price: $price) }\"}" > /dev/null

                STARTED_BATTLES[$id]=1
                ;;

            "ACTIVE")
                # Check if battle time has expired
                if [ "${RESOLVED_BATTLES[$id]}" = "1" ]; then
                    continue
                fi

                # Check if started_at is set
                if [ "$started_at" = "null" ] || [ -z "$started_at" ]; then
                    continue
                fi

                # Parse startedAt - it's a raw integer in microseconds
                local start_micros=$(echo "$started_at" | sed 's/[^0-9]//g')

                if [ -z "$start_micros" ] || [ "$start_micros" = "null" ]; then
                    continue
                fi

                local duration_micros=$((duration * 1000000))
                local end_time=$((start_micros + duration_micros))
                local now_micros=$(($(date +%s) * 1000000))

                if [ "$now_micros" -ge "$end_time" ]; then
                    # Battle expired - submit final price
                    local price=$(get_current_btc_price)
                    echo "[$(date +%H:%M:%S)] Battle $id: ACTIVE (expired) -> Submitting final price: $price cents"

                    curl -s "$BATTLE_ENDPOINT" \
                        -H "Content-Type: application/json" \
                        -d "{\"query\":\"mutation { submitFinalPrice(battleId: $id, price: $price) }\"}" > /dev/null

                    RESOLVED_BATTLES[$id]=1
                fi
                ;;

            "WAITING_FOR_FINAL_PRICE")
                # Battle transitioned to waiting for final price - submit it immediately
                if [ "${RESOLVED_BATTLES[$id]}" = "1" ]; then
                    continue
                fi

                local price=$(get_current_btc_price)
                echo "[$(date +%H:%M:%S)] Battle $id: WAITING_FOR_FINAL_PRICE -> Submitting final price: $price cents"

                curl -s "$BATTLE_ENDPOINT" \
                    -H "Content-Type: application/json" \
                    -d "{\"query\":\"mutation { submitFinalPrice(battleId: $id, price: $price) }\"}" > /dev/null

                RESOLVED_BATTLES[$id]=1
                ;;

            "SETTLED")
                # Only log once when we see a new settled battle
                if [ "${RESOLVED_BATTLES[$id]}" != "1" ]; then
                    echo "[$(date +%H:%M:%S)] Battle $id: SETTLED - Complete!"
                    RESOLVED_BATTLES[$id]=1
                fi
                ;;
        esac
    done <<< "$battles"
}

echo "Orchestrator starting... Press Ctrl+C to stop"
echo ""

while true; do
    process_battles
    sleep $INTERVAL
done
