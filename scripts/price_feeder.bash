#!/bin/bash
# FlashDuel Oracle Price Feeder
# Fetches BTC price from Binance and submits to Oracle contract

set -e

# Load environment
if [ -f "frontend/.env" ]; then
    source frontend/.env
fi

ORACLE_CHAIN="${VITE_ORACLE_CHAIN_ID:-}"
ORACLE_APP="${VITE_ORACLE_APP_ID:-}"
SERVICE_URL="${VITE_SERVICE_URL:-http://localhost:8080}"
INTERVAL=10

if [ -z "$ORACLE_CHAIN" ] || [ -z "$ORACLE_APP" ]; then
    echo "Error: ORACLE_CHAIN or ORACLE_APP not set. Run deployment first."
    exit 1
fi

ORACLE_ENDPOINT="$SERVICE_URL/chains/$ORACLE_CHAIN/applications/$ORACLE_APP"

echo "Starting FlashDuel Oracle Price Feeder"
echo "Endpoint: $ORACLE_ENDPOINT"
echo "Interval: ${INTERVAL}s"
echo ""

while true; do
    # Fetch price from Binance
    PRICE_JSON=$(curl -s "https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT" 2>/dev/null)

    if [ -z "$PRICE_JSON" ]; then
        echo "[$(date)] Failed to fetch price from Binance"
        sleep $INTERVAL
        continue
    fi

    PRICE=$(echo "$PRICE_JSON" | jq -r '.price' 2>/dev/null | cut -d'.' -f1)

    if [ -z "$PRICE" ] || [ "$PRICE" = "null" ]; then
        echo "[$(date)] Invalid price data"
        sleep $INTERVAL
        continue
    fi

    PRICE_CENTS=$((PRICE * 100))

    # Submit to Oracle (async_graphql uses SCREAMING_SNAKE_CASE for enums)
    RESPONSE=$(curl -s -X POST "$ORACLE_ENDPOINT" \
        -H "Content-Type: application/json" \
        -d "{\"query\":\"mutation { submitPrice(market: BTC_USD, price: $PRICE_CENTS, source: \\\"binance\\\") }\"}" 2>/dev/null)

    echo "[$(date)] BTC: \$$PRICE ($PRICE_CENTS cents) - Response: $RESPONSE"

    sleep $INTERVAL
done
