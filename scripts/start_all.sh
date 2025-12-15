#!/bin/bash

# FlashDuel - Start All Background Services
# This script starts the oracle price feed, battle monitor, and battle resolver

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

echo "================================================================"
echo "  FlashDuel - Starting Background Services"
echo "================================================================"

# Check if frontend/.env exists
if [ ! -f "$PROJECT_DIR/frontend/.env" ]; then
    echo "Error: frontend/.env not found"
    echo "Run ./run.bash first to deploy contracts"
    exit 1
fi

# Check for Node.js
if ! command -v node &> /dev/null; then
    echo "Error: Node.js not found"
    echo "Please install Node.js v18+ and try again"
    exit 1
fi

echo "Starting services in background..."
echo ""

# Create logs directory
mkdir -p "$SCRIPT_DIR/logs"

# Start price feed
echo "Starting Oracle Price Feed..."
node "$SCRIPT_DIR/price_feed.js" > "$SCRIPT_DIR/logs/price_feed.log" 2>&1 &
PRICE_PID=$!
echo "  PID: $PRICE_PID (logs: scripts/logs/price_feed.log)"

# Start battle monitor
echo "Starting Battle Monitor..."
node "$SCRIPT_DIR/battle_monitor.js" > "$SCRIPT_DIR/logs/battle_monitor.log" 2>&1 &
MONITOR_PID=$!
echo "  PID: $MONITOR_PID (logs: scripts/logs/battle_monitor.log)"

# Start battle resolver
echo "Starting Battle Resolver..."
node "$SCRIPT_DIR/battle_resolver.js" > "$SCRIPT_DIR/logs/battle_resolver.log" 2>&1 &
RESOLVER_PID=$!
echo "  PID: $RESOLVER_PID (logs: scripts/logs/battle_resolver.log)"

echo ""
echo "================================================================"
echo "  All services started!"
echo "================================================================"
echo ""
echo "To monitor logs:"
echo "  tail -f $SCRIPT_DIR/logs/price_feed.log"
echo "  tail -f $SCRIPT_DIR/logs/battle_monitor.log"
echo "  tail -f $SCRIPT_DIR/logs/battle_resolver.log"
echo ""
echo "To stop all services:"
echo "  pkill -f 'node.*price_feed.js'"
echo "  pkill -f 'node.*battle_monitor.js'"
echo "  pkill -f 'node.*battle_resolver.js'"
echo ""
echo "Or kill by PID:"
echo "  kill $PRICE_PID $MONITOR_PID $RESOLVER_PID"
