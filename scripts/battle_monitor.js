#!/usr/bin/env node

/**
 * FlashDuel Battle Monitor
 *
 * Monitors for pending battles and auto-starts them with the current price.
 * Also handles bot acceptance of challenges.
 *
 * Usage:
 *   node scripts/battle_monitor.js
 */

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Configuration
const CONFIG_PATH = path.join(__dirname, '../frontend/.env');
const POLL_INTERVAL = 1000;
const BINANCE_API = 'https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT';

// Load config from frontend/.env
function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    console.error('frontend/.env not found. Run ./run.bash first.');
    process.exit(1);
  }

  const envContent = fs.readFileSync(CONFIG_PATH, 'utf8');
  const chainId = envContent.match(/VITE_CHAIN_ID=([a-f0-9]{64})/)?.[1];
  const battleAppId = envContent.match(/VITE_BATTLE_APP_ID=([a-f0-9]{64})/)?.[1];
  const botAppId = envContent.match(/VITE_BOT_APP_ID=([a-f0-9]{64})/)?.[1];
  const serviceUrl = envContent.match(/VITE_SERVICE_URL=(.+)/)?.[1] || 'http://localhost:8080';

  if (!chainId || !battleAppId || !botAppId) {
    console.error('Missing required config in frontend/.env');
    process.exit(1);
  }

  return { chainId, battleAppId, botAppId, serviceUrl: serviceUrl.trim() };
}

// HTTP POST helper
function httpPost(url, data) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(data);
    const urlObj = new URL(url);

    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || 8080,
      path: urlObj.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = http.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => responseData += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ success: true, data: responseData });
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${responseData}`));
        }
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

// GraphQL query helper
function graphqlQuery(url, query, variables = {}) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({ query, variables });
    const urlObj = new URL(url);

    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || 8080,
      path: urlObj.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.errors) {
            reject(new Error(json.errors[0]?.message || 'GraphQL error'));
          } else {
            resolve(json.data);
          }
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

// Fetch BTC price from Binance
function fetchBtcPrice() {
  return new Promise((resolve, reject) => {
    https.get(BINANCE_API, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          const priceUsd = parseFloat(json.price);
          if (!priceUsd || isNaN(priceUsd)) {
            reject(new Error('Invalid Binance response'));
            return;
          }
          resolve(Math.round(priceUsd * 100)); // Return cents
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

// Get pending battles
async function getPendingBattles(config) {
  const url = `${config.serviceUrl}/chains/${config.chainId}/applications/${config.battleAppId}`;
  const query = `
    query {
      battles {
        id
        challenger
        opponent
        status
        challengerPrediction
        opponentPrediction
      }
    }
  `;

  try {
    const data = await graphqlQuery(url, query);
    return (data.battles || []).filter(b =>
      b.status === 'Pending' || b.status === 'PENDING'
    );
  } catch (e) {
    return [];
  }
}

// Accept battle as bot (opposite prediction)
async function acceptBattleAsBot(config, battle) {
  const url = `${config.serviceUrl}/chains/${config.chainId}/applications/${config.battleAppId}`;

  // Bot picks opposite of challenger
  const botPrediction = battle.challengerPrediction === 'Up' ? 'Down' : 'Up';

  const operation = {
    operation: {
      AcceptBattle: {
        battle_id: battle.id,
        prediction: botPrediction
      }
    }
  };

  await httpPost(url, operation);
  console.log(`  Bot accepted battle #${battle.id} with prediction: ${botPrediction}`);
}

// Start a battle with current price
async function startBattle(config, battleId, price) {
  const url = `${config.serviceUrl}/chains/${config.chainId}/applications/${config.battleAppId}`;

  const operation = {
    operation: {
      StartBattle: {
        battle_id: battleId,
        start_price: price
      }
    }
  };

  await httpPost(url, operation);
  console.log(`  Battle #${battleId} started at price: $${(price / 100).toLocaleString()}`);
}

// Tracked battles to avoid duplicate processing
const processedBattles = new Set();

// Main loop
async function main() {
  const config = loadConfig();

  console.log('================================================================');
  console.log('  FlashDuel Battle Monitor');
  console.log('================================================================');
  console.log(`Chain ID: ${config.chainId}`);
  console.log(`Battle App: ${config.battleAppId}`);
  console.log(`Bot App: ${config.botAppId}`);
  console.log('----------------------------------------------------------------');
  console.log('Monitoring for pending battles... Press Ctrl+C to stop\n');

  while (true) {
    try {
      const pendingBattles = await getPendingBattles(config);

      for (const battle of pendingBattles) {
        const battleKey = `${battle.id}`;

        if (processedBattles.has(battleKey)) {
          continue;
        }

        console.log(`[${new Date().toLocaleTimeString()}] Found pending battle #${battle.id}`);

        try {
          // If opponent hasn't accepted yet, bot accepts
          if (!battle.opponentPrediction) {
            await acceptBattleAsBot(config, battle);
            await new Promise(r => setTimeout(r, 500)); // Brief delay
          }

          // Fetch current price and start the battle
          const price = await fetchBtcPrice();
          await startBattle(config, battle.id, price);

          processedBattles.add(battleKey);
        } catch (e) {
          console.error(`  Error processing battle #${battle.id}:`, e.message);
        }
      }
    } catch (error) {
      // Silently continue on errors
    }

    await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL));
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nBattle monitor stopped');
  process.exit(0);
});

// Run
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
