import React from 'react';
import { Swords, Zap } from 'lucide-react';
import { StatusBadge } from './ui/StatusBadge';
import { useTxLog } from '../contexts/TxLogContext';
import { WalletButton } from './WalletButton';
import { ConnectionIndicator } from './ConnectionIndicator';

interface HeaderProps {
  title: string;
  subtitle: string;
}

export const Header: React.FC<HeaderProps> = ({ title, subtitle }) => {
  const { chainStatus } = useTxLog();

  // Determine overall system status based on chain statuses
  const allLive = chainStatus.battle === 'live' &&
                  chainStatus.oracle === 'live' &&
                  chainStatus.player === 'live';

  const anyConnecting = chainStatus.battle === 'connecting' ||
                        chainStatus.oracle === 'connecting' ||
                        chainStatus.player === 'connecting';

  const anyError = chainStatus.battle === 'error' ||
                   chainStatus.oracle === 'error' ||
                   chainStatus.player === 'error';

  const systemStatus = anyError ? 'error' : anyConnecting ? 'pending' : allLive ? 'live' : 'idle';

  return (
    <header className="border-b-2 border-fire-600/20 arena-glass-strong sticky top-0 z-40 shadow-xl">
      <div className="container mx-auto px-4 h-20 flex items-center justify-between">
        <div className="flex items-center gap-5 animate-slash-in">
          {/* Aggressive Logo Icon */}
          <div className="relative group">
            {/* Pulsing glow effect */}
            <div className="absolute -inset-2 bg-gradient-to-r from-fire-600 to-ice-700 rounded-sm blur-md opacity-40 group-hover:opacity-80 transition duration-500"></div>

            {/* Icon container with diagonal cut */}
            <div className="relative w-14 h-14 bg-gradient-to-br from-combat-charcoal to-combat-steel border-2 border-ice-600 corner-cut flex items-center justify-center transform group-hover:scale-110 transition-transform duration-300">
              <Swords className="w-8 h-8 text-ice-900 drop-shadow-[0_0_8px_rgba(0,229,255,0.8)]" />

              {/* Diagonal accent slash */}
              <div className="absolute top-0 right-0 w-full h-0.5 bg-gradient-to-r from-transparent via-fire-600 to-transparent transform rotate-45 origin-top-right"></div>
            </div>
          </div>

          {/* Title Section */}
          <div>
            <h1 className="text-4xl font-bold tracking-wider text-white flex items-center gap-3 heading-combat drop-shadow-lg">
              <span className="bg-gradient-to-r from-ice-900 via-white to-fire-600 bg-clip-text text-transparent">
                {title}
              </span>
              <span className="text-[10px] px-2.5 py-1 bg-gradient-to-r from-fire-700 to-fire-900 text-white rounded-sm border border-fire-600 font-bold shadow-lg animate-pulse-glow">
                WAVE 6
              </span>
            </h1>
            <div className="text-xs text-ice-600 font-bold tracking-[0.15em] uppercase flex items-center gap-2 mt-0.5">
              <Zap className="w-3.5 h-3.5 text-combat-amber animate-pulse" />
              <span className="text-combat-amber">{subtitle.split(' ')[0]}</span>
              <span className="text-ice-600">{subtitle.split(' ').slice(1).join(' ')}</span>
            </div>
          </div>
        </div>

        {/* Right side: WebSocket + Wallet + System Status */}
        <div className="flex items-center gap-4 animate-strike">
          {/* WebSocket Connection Indicator */}
          <ConnectionIndicator detailed={false} compact={false} />

          {/* Wallet Connection Button */}
          <WalletButton />

          {/* System Status Badge */}
          <StatusBadge
            status={systemStatus}
            label={
              systemStatus === 'live' ? 'ARENA ONLINE' :
              systemStatus === 'pending' ? 'CONNECTING' :
              systemStatus === 'error' ? 'SYSTEM ERROR' :
              'STANDBY'
            }
          />
        </div>
      </div>

      {/* Bottom accent line with gradient */}
      <div className="h-0.5 bg-gradient-to-r from-transparent via-ice-600 to-transparent opacity-50"></div>
    </header>
  );
};