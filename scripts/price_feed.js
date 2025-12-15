#!/usr/bin/env node

/**
 * FlashDuel Oracle Price Feed
 *
 * Fetches real-time BTC/USD prices from Binance and submits to Oracle contract
 * via HTTP POST (not CLI commands).
 *
 * Usage:
 *   node scripts/price_feed.js
 *
 * Environment:
 *   UPDATE_INTERVAL - Price update interval in ms (default: 3000)
 */

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Configuration
const CONFIG_PATH = path.join(__dirname, '../frontend/.env');
const UPDATE_INTERVAL = parseInt(process.env.UPDATE_INTERVAL) || 3000;
const BINANCE_API = 'https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT';

// Load config from frontend/.env
function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    console.error('frontend/.env not found. Run ./run.bash first to deploy contracts.');
    process.exit(1);
  }

  const envContent = fs.readFileSync(CONFIG_PATH, 'utf8');
  const chainId = envContent.match(/VITE_CHAIN_ID=([a-f0-9]{64})/)?.[1];
  const oracleAppId = envContent.match(/VITE_ORACLE_APP_ID=([a-f0-9]{64})/)?.[1];
  const serviceUrl = envContent.match(/VITE_SERVICE_URL=(.+)/)?.[1] || 'http://localhost:8080';

  if (!chainId || !oracleAppId) {
    console.error('Missing CHAIN_ID or ORACLE_APP_ID in frontend/.env');
    process.exit(1);
  }

  return { chainId, oracleAppId, serviceUrl: serviceUrl.trim() };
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
            reject(new Error('Invalid response from Binance'));
            return;
          }
          resolve(priceUsd);
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

// Submit price to Oracle contract via HTTP POST
function submitPrice(config, priceUsd) {
  return new Promise((resolve, reject) => {
    const priceCents = Math.round(priceUsd * 100);

    const operation = {
      operation: {
        SubmitPrice: {
          market: 'BtcUsd',
          price: priceCents,
          source: 'Binance'
        }
      }
    };

    const postData = JSON.stringify(operation);
    const url = new URL(`${config.serviceUrl}/chains/${config.chainId}/applications/${config.oracleAppId}`);

    const options = {
      hostname: url.hostname,
      port: url.port || 8080,
      path: url.pathname,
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
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ success: true });
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        }
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

// Main loop
async function main() {
  const config = loadConfig();

  console.log('================================================================');
  console.log('  FlashDuel Oracle Price Feed');
  console.log('================================================================');
  console.log(`Chain ID: ${config.chainId}`);
  console.log(`Oracle App: ${config.oracleAppId}`);
  console.log(`Service URL: ${config.serviceUrl}`);
  console.log(`Update Interval: ${UPDATE_INTERVAL}ms`);
  console.log('----------------------------------------------------------------');
  console.log('Starting price feed... Press Ctrl+C to stop\n');

  let updateCount = 0;
  let consecutiveErrors = 0;

  while (true) {
    try {
      const priceUsd = await fetchBtcPrice();
      await submitPrice(config, priceUsd);

      updateCount++;
      consecutiveErrors = 0;
      const timestamp = new Date().toLocaleTimeString();
      console.log(`[${timestamp}] #${updateCount} BTC/USD: $${priceUsd.toLocaleString()}`);

    } catch (error) {
      consecutiveErrors++;
      console.error(`[${new Date().toLocaleTimeString()}] Error:`, error.message);

      if (consecutiveErrors >= 10) {
        console.error('Too many consecutive errors, exiting...');
        process.exit(1);
      }
    }

    await new Promise(resolve => setTimeout(resolve, UPDATE_INTERVAL));
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nPrice feed stopped');
  process.exit(0);
});

// Run
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
