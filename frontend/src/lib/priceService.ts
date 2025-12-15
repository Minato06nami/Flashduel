/**
 * Real Market Price Service
 *
 * Fetches live cryptocurrency prices from public APIs:
 * - Primary: Binance API (faster, no auth required, high rate limits)
 * - Fallback: CoinGecko API (more reliable, has CORS enabled)
 *
 * Supports: BTC, ETH, SOL
 *
 * Security:
 * - Input validation with whitelisted symbols
 * - Response validation with Zod schemas
 * - Error handling with graceful fallbacks
 * - No API keys exposed (public endpoints only)
 */

import { z } from 'zod';

export type CryptoSymbol = 'BTC' | 'ETH' | 'SOL';
export type PriceSource = 'binance' | 'coingecko';

export interface MarketPrice {
  symbol: CryptoSymbol;
  price: number;
  change24h: number;
  source: PriceSource;
  timestamp: number;
}

// Binance API endpoint
const BINANCE_API = 'https://api.binance.com/api/v3';

// CoinGecko API endpoint
const COINGECKO_API = 'https://api.coingecko.com/api/v3';

// Zod schema for Binance ticker response
const BinanceTickerSchema = z.object({
  symbol: z.string(),
  lastPrice: z.string(),
  priceChangePercent: z.string(),
});

// Zod schema for CoinGecko simple price response
const CoinGeckoSimplePriceSchema = z.record(
  z.string(),
  z.object({
    usd: z.number(),
    usd_24h_change: z.number(),
  })
);

// Symbol mapping for different APIs
const SYMBOL_MAP: Record<CryptoSymbol, {
  binance: string;
  coingecko: string;
  display: string;
}> = {
  BTC: {
    binance: 'BTCUSDT',
    coingecko: 'bitcoin',
    display: 'Bitcoin',
  },
  ETH: {
    binance: 'ETHUSDT',
    coingecko: 'ethereum',
    display: 'Ethereum',
  },
  SOL: {
    binance: 'SOLUSDT',
    coingecko: 'solana',
    display: 'Solana',
  },
};

/**
 * Validate symbol is supported
 */
function validateSymbol(symbol: string): symbol is CryptoSymbol {
  return symbol === 'BTC' || symbol === 'ETH' || symbol === 'SOL';
}

/**
 * Fetch price from Binance API
 */
async function fetchFromBinance(symbol: CryptoSymbol): Promise<MarketPrice | null> {
  try {
    const binanceSymbol = SYMBOL_MAP[symbol].binance;
    const url = `${BINANCE_API}/ticker/24hr?symbol=${binanceSymbol}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      console.warn(`Binance API error: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json();

    // Validate response with Zod
    const parsed = BinanceTickerSchema.safeParse(data);
    if (!parsed.success) {
      console.warn('Binance response validation failed:', parsed.error);
      return null;
    }

    const price = parseFloat(parsed.data.lastPrice);
    const change24h = parseFloat(parsed.data.priceChangePercent);

    // Sanity check: price must be positive
    if (price <= 0 || isNaN(price)) {
      console.warn('Invalid price from Binance:', price);
      return null;
    }

    return {
      symbol,
      price,
      change24h,
      source: 'binance',
      timestamp: Date.now(),
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error(`Binance fetch error for ${symbol}:`, errorMessage);
    return null;
  }
}

/**
 * Fetch price from CoinGecko API
 */
async function fetchFromCoinGecko(symbol: CryptoSymbol): Promise<MarketPrice | null> {
  try {
    const coinId = SYMBOL_MAP[symbol].coingecko;
    const url = `${COINGECKO_API}/simple/price?ids=${coinId}&vs_currencies=usd&include_24hr_change=true`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      console.warn(`CoinGecko API error: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json();

    // Validate response with Zod
    const parsed = CoinGeckoSimplePriceSchema.safeParse(data);
    if (!parsed.success) {
      console.warn('CoinGecko response validation failed:', parsed.error);
      return null;
    }

    const coinData = parsed.data[coinId];
    if (!coinData) {
      console.warn(`No data for ${coinId} from CoinGecko`);
      return null;
    }

    const price = coinData.usd;
    const change24h = coinData.usd_24h_change ?? 0;

    // Sanity check: price must be positive
    if (price <= 0 || isNaN(price)) {
      console.warn('Invalid price from CoinGecko:', price);
      return null;
    }

    return {
      symbol,
      price,
      change24h,
      source: 'coingecko',
      timestamp: Date.now(),
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error(`CoinGecko fetch error for ${symbol}:`, errorMessage);
    return null;
  }
}

/**
 * Fetch market price with fallback strategy
 *
 * Strategy:
 * 1. Try Binance first (faster, higher rate limits)
 * 2. If Binance fails, try CoinGecko
 * 3. If both fail, return null
 *
 * @param symbol - Crypto symbol (BTC, ETH, SOL)
 * @returns MarketPrice or null if all sources fail
 */
export async function fetchMarketPrice(symbol: string): Promise<MarketPrice | null> {
  // Validate symbol
  if (!validateSymbol(symbol)) {
    console.error(`Invalid symbol: ${symbol}. Supported: BTC, ETH, SOL`);
    return null;
  }

  // Try Binance first
  const binancePrice = await fetchFromBinance(symbol);
  if (binancePrice) {
    return binancePrice;
  }

  // Fallback to CoinGecko
  console.warn(`Binance failed for ${symbol}, trying CoinGecko...`);
  const coingeckoPrice = await fetchFromCoinGecko(symbol);
  if (coingeckoPrice) {
    return coingeckoPrice;
  }

  // Both sources failed
  console.error(`All price sources failed for ${symbol}`);
  return null;
}

/**
 * Fetch all supported prices in parallel
 *
 * @returns Record of symbol to MarketPrice (only successful fetches)
 */
export async function fetchAllPrices(): Promise<Record<CryptoSymbol, MarketPrice | null>> {
  const symbols: CryptoSymbol[] = ['BTC', 'ETH', 'SOL'];

  const prices = await Promise.all(
    symbols.map(symbol => fetchMarketPrice(symbol))
  );

  return {
    BTC: prices[0],
    ETH: prices[1],
    SOL: prices[2],
  };
}

/**
 * Get symbol display name
 */
export function getSymbolDisplayName(symbol: CryptoSymbol): string {
  return SYMBOL_MAP[symbol]?.display || symbol;
}

/**
 * Get CoinGecko logo URL (for PriceTicker component)
 */
export function getCoinGeckoLogoUrl(symbol: CryptoSymbol): string {
  const coinId = SYMBOL_MAP[symbol].coingecko;
  return `https://assets.coingecko.com/coins/images/${
    symbol === 'BTC' ? '1' : symbol === 'ETH' ? '279' : '4128'
  }/small/${coinId}.png`;
}
