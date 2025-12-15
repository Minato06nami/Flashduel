/**
 * HowItWorksModal - Explains FlashDuel architecture and cross-chain flow
 * Shows 3-chain diagram and message flow
 */

import { X, Database, Bot, Swords, ArrowRight, Zap } from 'lucide-react';

interface HowItWorksModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HowItWorksModal({ isOpen, onClose }: HowItWorksModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/90 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
      />

      {/* Modal content */}
      <div className="relative max-w-4xl w-full arena-glass-strong rounded-lg border-2 border-ice-600 shadow-2xl max-h-[90vh] overflow-y-auto animate-zoom-in">
        {/* Header */}
        <div className="sticky top-0 bg-combat-charcoal/95 backdrop-blur-sm border-b-2 border-ice-600/20 px-8 py-6 flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-black heading-combat text-white mb-1">
              How FlashDuel Works
            </h2>
            <p className="text-ice-700 text-sm font-bold uppercase tracking-wider">
              3-Chain Cross-Chain Architecture
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-ice-700 hover:text-ice-600 transition-colors p-2 rounded-sm hover:bg-ice-900/20"
            aria-label="Close"
          >
            <X size={28} strokeWidth={2.5} />
          </button>
        </div>

        {/* Content */}
        <div className="p-8 space-y-8">
          {/* Architecture diagram */}
          <section>
            <h3 className="text-xl font-black heading-combat text-ice-600 mb-4">
              3-Chain Architecture
            </h3>
            <div className="combat-border rounded-lg p-6 space-y-6">
              {/* Chain boxes */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="border-2 border-ice-600 rounded-sm p-4 bg-ice-900/10">
                  <div className="flex items-center gap-3 mb-3">
                    <Swords className="w-8 h-8 text-ice-600" strokeWidth={2.5} />
                    <div>
                      <div className="text-lg font-black text-white heading-combat">BATTLE</div>
                      <div className="text-xs text-ice-700 font-bold">Main Chain</div>
                    </div>
                  </div>
                  <ul className="text-xs text-ice-300 space-y-1 font-semibold">
                    <li>• Creates battles</li>
                    <li>• Manages stakes</li>
                    <li>• Determines winners</li>
                    <li>• Distributes rewards</li>
                  </ul>
                </div>

                <div className="border-2 border-fire-600 rounded-sm p-4 bg-fire-900/10">
                  <div className="flex items-center gap-3 mb-3">
                    <Database className="w-8 h-8 text-fire-600" strokeWidth={2.5} />
                    <div>
                      <div className="text-lg font-black text-white heading-combat">ORACLE</div>
                      <div className="text-xs text-fire-700 font-bold">Price Chain</div>
                    </div>
                  </div>
                  <ul className="text-xs text-fire-300 space-y-1 font-semibold">
                    <li>• Fetches BTC prices</li>
                    <li>• Locks start price</li>
                    <li>• Provides final price</li>
                    <li>• Trustless oracle</li>
                  </ul>
                </div>

                <div className="border-2 border-combat-amber rounded-sm p-4 bg-combat-amber/10">
                  <div className="flex items-center gap-3 mb-3">
                    <Bot className="w-8 h-8 text-combat-amber" strokeWidth={2.5} />
                    <div>
                      <div className="text-lg font-black text-white heading-combat">BOT</div>
                      <div className="text-xs text-combat-amber font-bold">Opponent Chain</div>
                    </div>
                  </div>
                  <ul className="text-xs text-combat-amber/80 space-y-1 font-semibold">
                    <li>• Accepts challenges</li>
                    <li>• Makes predictions</li>
                    <li>• Stakes tokens</li>
                    <li>• Automated player</li>
                  </ul>
                </div>
              </div>

              <div className="text-center text-xs text-ice-700 font-bold uppercase tracking-wider">
                Each chain is fully independent - No shared state!
              </div>
            </div>
          </section>

          {/* Battle flow */}
          <section>
            <h3 className="text-xl font-black heading-combat text-ice-600 mb-4">
              Battle Flow (8 Messages)
            </h3>
            <div className="combat-border rounded-lg p-6 space-y-4">
              <div className="space-y-3">
                {[
                  { from: 'Battle', to: 'Bot', msg: '1. ChallengeRequest', desc: 'Player creates battle' },
                  { from: 'Bot', to: 'Battle', msg: '2. ChallengeAccepted', desc: 'Bot accepts and stakes' },
                  { from: 'Battle', to: 'Oracle', msg: '3. PriceRequest(Start)', desc: 'Request start price' },
                  { from: 'Oracle', to: 'Battle', msg: '4. PriceResponse(Start)', desc: 'Lock start price' },
                  { from: 'Battle', to: 'Oracle', msg: '5. PriceRequest(Final)', desc: 'After 60s timeout' },
                  { from: 'Oracle', to: 'Battle', msg: '6. PriceResponse(Final)', desc: 'Lock end price' },
                  { from: 'Battle', to: 'Players', msg: '7. BattleResultNotification', desc: 'Announce winner' },
                  { from: 'Players', to: 'Battle', msg: '8. StatsAcknowledged', desc: 'Confirm receipt' },
                ].map((step, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3 p-3 bg-combat-charcoal/50 rounded-sm border border-ice-700/20"
                  >
                    <div className="flex items-center gap-2 flex-1">
                      <div className="text-ice-600 font-black text-sm w-16">{step.from}</div>
                      <ArrowRight size={16} className="text-ice-700" strokeWidth={2.5} />
                      <div className="text-ice-600 font-black text-sm w-16">{step.to}</div>
                    </div>
                    <div className="flex-1">
                      <div className="text-white font-bold text-sm">{step.msg}</div>
                      <div className="text-ice-700 text-xs">{step.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="text-center pt-4 border-t border-ice-700/20">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-ice-900/20 rounded-sm">
                  <Zap size={16} className="text-combat-amber" strokeWidth={2.5} />
                  <span className="text-ice-600 text-xs font-black uppercase tracking-wider">
                    100% Cross-Chain • Zero Shared State
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Why it matters */}
          <section>
            <h3 className="text-xl font-black heading-combat text-ice-600 mb-4">
              Why This Proves Cross-Chain
            </h3>
            <div className="combat-border rounded-lg p-6 space-y-3">
              <div className="flex gap-3">
                <div className="text-ice-600 text-2xl font-black">1.</div>
                <div>
                  <div className="text-white font-bold mb-1">Independent Chains</div>
                  <div className="text-ice-300 text-sm">
                    Each chain runs its own application with separate state. No shared database.
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="text-ice-600 text-2xl font-black">2.</div>
                <div>
                  <div className="text-white font-bold mb-1">Message-Driven Coordination</div>
                  <div className="text-ice-300 text-sm">
                    All coordination happens via Linera messages. No REST APIs or centralized servers.
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="text-ice-600 text-2xl font-black">3.</div>
                <div>
                  <div className="text-white font-bold mb-1">Trustless Oracle</div>
                  <div className="text-ice-300 text-sm">
                    Oracle chain fetches prices independently. Battle chain trusts the source.
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="text-ice-600 text-2xl font-black">4.</div>
                <div>
                  <div className="text-white font-bold mb-1">Atomic Settlements</div>
                  <div className="text-ice-300 text-sm">
                    Linera guarantees message delivery and ordering. No race conditions.
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Footer */}
          <div className="text-center pt-4 border-t border-ice-700/20">
            <p className="text-ice-700 text-sm font-bold mb-2">
              Built for Linera Wave 6 Buildathon
            </p>
            <p className="text-ice-800 text-xs">
              FlashDuel showcases real-world cross-chain coordination with instant finality
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
