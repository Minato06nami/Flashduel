import { useEffect, useState } from 'react';
import { CONFIG, getChainInfo, isMultiChainMode } from '../config';
import { useTxLog } from '../contexts/TxLogContext';
import { Swords, Activity, TrendingUp, ArrowRight, Wifi, WifiOff } from 'lucide-react';

interface ChainBadgeProps {
  name: string;
  chainId: string;
  shortId: string;
  role: 'battle' | 'oracle' | 'player' | 'bot';
  status: 'live' | 'connecting' | 'error';
  extra?: string;
}

function ChainBadge({ name, shortId, role, status, extra }: ChainBadgeProps) {
  const getIcon = () => {
    switch (role) {
      case 'battle':
        return <Swords className="w-4 h-4" />;
      case 'oracle':
        return <Activity className="w-4 h-4" />;
      case 'player':
        return <TrendingUp className="w-4 h-4" />;
    }
  };

  const getStatusColor = () => {
    switch (status) {
      case 'live':
        return 'bg-green-500';
      case 'connecting':
        return 'bg-yellow-500 animate-pulse';
      case 'error':
        return 'bg-red-500';
    }
  };

  const getBorderColor = () => {
    switch (role) {
      case 'battle':
        return 'border-cyan-500/50 hover:border-cyan-400';
      case 'oracle':
        return 'border-purple-500/50 hover:border-purple-400';
      case 'player':
        return 'border-green-500/50 hover:border-green-400';
    }
  };

  return (
    <div
      className={`
        relative group px-3 py-2 rounded-lg border bg-black/60 backdrop-blur-sm
        transition-all duration-300 cursor-default
        ${getBorderColor()}
      `}
    >
      {/* Status dot */}
      <div className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ${getStatusColor()}`} />

      <div className="flex items-center gap-2">
        <div className="text-gray-400">
          {getIcon()}
        </div>
        <div>
          <div className="text-xs font-bold text-white uppercase tracking-wider">
            {name}
          </div>
          <div className="text-[10px] font-mono text-gray-500">
            {shortId}
          </div>
        </div>
      </div>

      {extra && (
        <div className="mt-1 text-[10px] text-gray-400">
          {extra}
        </div>
      )}

      {/* Tooltip */}
      <div className="
        absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2
        bg-gray-900 border border-gray-700 rounded-lg
        opacity-0 group-hover:opacity-100 transition-opacity duration-200
        pointer-events-none whitespace-nowrap z-50
        text-xs text-gray-300
      ">
        <div className="font-semibold text-white mb-1">{name} Chain</div>
        <div className="text-gray-400">
          Runs on its own Linera microchain.
          <br />
          On Ethereum: would need bridge + gas.
        </div>
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 rotate-45 w-2 h-2 bg-gray-900 border-r border-b border-gray-700" />
      </div>
    </div>
  );
}

function AnimatedArrow() {
  return (
    <div className="flex items-center px-1">
      <ArrowRight className="w-4 h-4 text-cyan-500/50 animate-pulse" />
    </div>
  );
}

export function ChainStatus() {
  const { chainStatus, setChainStatus } = useTxLog();
  const [oraclePrice, setOraclePrice] = useState<string | null>(null);
  const chains = getChainInfo();
  const multiChain = isMultiChainMode();

  // Check chain health on mount and periodically
  useEffect(() => {
    const checkChain = async (
      chain: 'battle' | 'oracle' | 'player',
      endpoint: string
    ) => {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: '{ __typename }' }),
        });
        if (response.ok) {
          setChainStatus(chain, 'live');
        } else {
          setChainStatus(chain, 'error');
        }
      } catch {
        setChainStatus(chain, 'error');
      }
    };

    const checkAll = () => {
      checkChain('battle', `${CONFIG.SERVICE_URL}/chains/${CONFIG.BATTLE_CHAIN_ID}/applications/${CONFIG.BATTLE_APP_ID}`);
      checkChain('oracle', `${CONFIG.SERVICE_URL}/chains/${CONFIG.ORACLE_CHAIN_ID}/applications/${CONFIG.ORACLE_APP_ID}`);
      checkChain('player', `${CONFIG.SERVICE_URL}/chains/${CONFIG.PLAYER_CHAIN_ID}/applications/${CONFIG.PLAYER_APP_ID}`);
    };

    // Initial check
    checkAll();

    // Check every 10 seconds
    const interval = setInterval(checkAll, 10000);
    return () => clearInterval(interval);
  }, [setChainStatus]);

  // Fetch price FROM ORACLE ONLY - NO Binance
  // This proves the price comes from the Oracle chain via cross-chain messaging
  useEffect(() => {
    const fetchOraclePrice = async () => {
      try {
        const response = await fetch(`${CONFIG.SERVICE_URL}/chains/${CONFIG.ORACLE_CHAIN_ID}/applications/${CONFIG.ORACLE_APP_ID}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: `query { price(market: "BTC_USD") { price } }`
          }),
        });
        const data = await response.json();
        if (data.data?.price?.price) {
          // Price is in cents, convert to dollars
          const priceInDollars = data.data.price.price / 100;
          setOraclePrice(`$${priceInDollars.toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
        } else {
          setOraclePrice(null);
        }
      } catch {
        setOraclePrice(null);
      }
    };

    fetchOraclePrice();
    const interval = setInterval(fetchOraclePrice, 5000);
    return () => clearInterval(interval);
  }, []);

  const allLive = Object.values(chainStatus).every(s => s === 'live');
  const anyError = Object.values(chainStatus).some(s => s === 'error');

  return (
    <div className="border-b border-cyan-900/30 bg-black/40 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-4 py-3">
        <div className="flex items-center justify-between">
          {/* Chain badges */}
          <div className="flex items-center gap-1">
            <ChainBadge
              {...chains[0]}
              status={chainStatus.battle}
            />
            <AnimatedArrow />
            <ChainBadge
              {...chains[1]}
              status={chainStatus.oracle}
              extra={oraclePrice || undefined}
            />
            <AnimatedArrow />
            <ChainBadge
              {...chains[2]}
              status={chainStatus.player}
            />
          </div>

          {/* Overall status */}
          <div className="flex items-center gap-3">
            {multiChain && (
              <div className="px-2 py-1 bg-cyan-500/10 border border-cyan-500/30 rounded text-[10px] font-bold text-cyan-400 uppercase tracking-wider">
                3-Chain Mode
              </div>
            )}
            <div className={`
              flex items-center gap-2 px-3 py-1.5 rounded-lg border
              ${allLive
                ? 'border-green-500/30 bg-green-500/10 text-green-400'
                : anyError
                  ? 'border-red-500/30 bg-red-500/10 text-red-400'
                  : 'border-yellow-500/30 bg-yellow-500/10 text-yellow-400'
              }
            `}>
              {allLive ? (
                <Wifi className="w-3.5 h-3.5" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              <span className="text-xs font-bold uppercase tracking-wider">
                {allLive ? 'All Chains Live' : anyError ? 'Chain Error' : 'Connecting...'}
              </span>
            </div>
          </div>
        </div>

        {/* Multi-chain explainer */}
        {multiChain && (
          <div className="mt-2 text-center text-[10px] text-gray-500">
            The ONLY Wave-6 project running on 3 separate Linera microchains
          </div>
        )}
      </div>
    </div>
  );
}
