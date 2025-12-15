import { useState } from 'react';
import {
  ShieldAlert,
  XCircle,
  Lock,
  KeyRound,
  Ban,
  ChevronDown,
  ChevronUp,
  ExternalLink
} from 'lucide-react';

interface CannotDoItemProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  proof?: string;
}

function CannotDoItem({ icon, title, description, proof }: CannotDoItemProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className={`
        p-3 rounded-lg border border-red-500/20 bg-red-900/5
        ${proof ? 'cursor-pointer hover:bg-red-900/10' : ''}
        transition-all duration-200
      `}
      onClick={() => proof && setExpanded(!expanded)}
    >
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 text-red-400 mt-0.5">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <XCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
            <span className="text-sm font-medium text-red-300">{title}</span>
          </div>
          <div className="text-xs text-gray-400 mt-1 leading-relaxed">
            {description}
          </div>
          {expanded && proof && (
            <div className="mt-3 p-2 rounded bg-gray-900/50 border border-gray-700">
              <div className="text-[10px] text-gray-500 font-mono leading-relaxed">
                {proof}
              </div>
            </div>
          )}
        </div>
        {proof && (
          <div className="text-gray-600 flex-shrink-0">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        )}
      </div>
    </div>
  );
}

interface SecurityPanelProps {
  className?: string;
}

/**
 * SecurityPanel - Shows what the frontend CANNOT do
 *
 * This component explicitly lists all the things that are impossible
 * for the frontend to do, proving that Linera's architecture provides
 * real security guarantees.
 */
export function SecurityPanel({ className = '' }: SecurityPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  const cannotDoItems: CannotDoItemProps[] = [
    {
      icon: <Ban className="w-4 h-4" />,
      title: "Submit prices to Oracle",
      description: "No endpoint exists. Prices come from Oracle chain via cross-chain messages only.",
      proof: "See battle/src/lib.rs:228 - Operation enum has no SubmitPrice variant. All prices come from Message::PriceResponse which requires Oracle chain signature.",
    },
    {
      icon: <Lock className="w-4 h-4" />,
      title: "Resolve battles directly",
      description: "Resolution requires Oracle's PriceResponse message. Frontend can only trigger the request.",
      proof: "See battle/src/contract.rs:466 - handle_price_response() is the ONLY code path that sets end_price and calculates winner. No operation can bypass this.",
    },
    {
      icon: <KeyRound className="w-4 h-4" />,
      title: "Transfer your tokens",
      description: "Token transfers require YOUR chain's signature. Frontend has no signing keys.",
      proof: "Token contract runs on Player chain. Only messages signed by Player chain owner can decrease balance. Battle chain cannot pull tokens - only receive StakeDeposit messages.",
    },
    {
      icon: <Ban className="w-4 h-4" />,
      title: "Cancel opponent's battles",
      description: "Cancel operation requires the battle creator's chain authorization.",
      proof: "See battle/src/contract.rs:75 - CancelBattle verifies caller authorization. Each chain can only cancel its own battles.",
    },
    {
      icon: <Lock className="w-4 h-4" />,
      title: "Accept challenges for Bot",
      description: "ChallengeAccepted message can only come from Bot chain. No operation exists.",
      proof: "See battle/src/contract.rs:154 - Message source verification rejects any ChallengeAccepted not from configured Bot chain ID.",
    },
    {
      icon: <KeyRound className="w-4 h-4" />,
      title: "Forge cross-chain messages",
      description: "All messages are cryptographically signed by source chain. Runtime verifies signatures.",
      proof: "Linera runtime provides message_origin_chain_id() which is unforgeable. Contracts verify this against expected source before processing.",
    },
  ];

  return (
    <div className={`border border-red-900/30 rounded-lg bg-black/40 backdrop-blur-sm overflow-hidden ${className}`}>
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3 border-b border-red-900/30 cursor-pointer hover:bg-red-900/10"
        onClick={() => setCollapsed(!collapsed)}
      >
        <div className="flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-red-400" />
          <div>
            <h3 className="text-sm font-bold text-red-400 uppercase tracking-wider">
              Security Boundaries
            </h3>
            <p className="text-[10px] text-gray-500 mt-0.5">
              What this frontend CANNOT do
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-2 py-1 rounded bg-red-500/20 text-xs font-semibold text-red-400">
            6 Restrictions
          </div>
          <div className="text-gray-500">
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </div>
        </div>
      </div>

      {/* Content */}
      {!collapsed && (
        <div className="p-4 space-y-3">
          {cannotDoItems.map((item, index) => (
            <CannotDoItem key={index} {...item} />
          ))}

          {/* Footer with link to docs */}
          <div className="mt-4 pt-3 border-t border-gray-800">
            <div className="flex items-center justify-between">
              <div className="text-xs text-gray-400 leading-relaxed">
                <span className="text-red-400 font-semibold">Why this matters:</span> These restrictions
                are enforced by Linera's cross-chain architecture, not frontend code. Even a malicious
                frontend cannot bypass these boundaries.
              </div>
              <a
                href="https://linera.dev/developers/core_concepts/microchains.html"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-cyan-400 hover:underline ml-4 flex-shrink-0"
              >
                Learn More <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * SecurityPanelCompact - Minimal version for headers
 */
export function SecurityPanelCompact() {
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-red-500/30 bg-red-900/10">
      <ShieldAlert className="w-4 h-4 text-red-400 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold text-red-400">
          Frontend Read-Only
        </div>
        <div className="text-[10px] text-gray-500">
          6 operations impossible
        </div>
      </div>
      <Lock className="w-3 h-3 text-red-400 flex-shrink-0" />
    </div>
  );
}
