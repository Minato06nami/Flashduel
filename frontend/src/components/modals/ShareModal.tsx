/**
 * ShareModal - Share battle results on social media
 * Twitter, Discord, and copy link functionality
 */

import { useState } from 'react';
import { X, Twitter, MessageCircle, Copy, Check } from 'lucide-react';
import {
  generateTwitterShare,
  generateDiscordShare,
  copyToClipboard,
  shareOnTwitter,
  type BattleShareData,
} from '../../lib/shareUtils';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: BattleShareData;
}

export function ShareModal({ isOpen, onClose, data }: ShareModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const twitterText = generateTwitterShare(data);
  const discordText = generateDiscordShare(data);

  const handleCopyTwitter = async () => {
    const success = await copyToClipboard(twitterText);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCopyDiscord = async () => {
    const success = await copyToClipboard(discordText);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShareTwitter = () => {
    shareOnTwitter(twitterText);
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
      />

      {/* Modal content */}
      <div className="relative max-w-lg w-full arena-glass-strong rounded-lg border-2 border-ice-600 shadow-2xl animate-zoom-in">
        {/* Header */}
        <div className="px-6 py-4 border-b-2 border-ice-600/20 flex items-center justify-between">
          <h3 className="text-2xl font-black heading-combat text-white">
            Share Your Battle
          </h3>
          <button
            onClick={onClose}
            className="text-ice-700 hover:text-ice-600 transition-colors p-2 rounded-sm hover:bg-ice-900/20"
            aria-label="Close"
          >
            <X size={24} strokeWidth={2.5} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {/* Twitter */}
          <div className="combat-border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Twitter size={20} className="text-[#1DA1F2]" strokeWidth={2.5} />
                <span className="font-black text-white text-sm">Twitter / X</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleCopyTwitter}
                  className="px-3 py-1.5 bg-combat-steel hover:bg-combat-steel/70 text-ice-600 text-xs font-bold rounded-sm transition-all flex items-center gap-1.5"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>Copy</span>
                </button>
                <button
                  onClick={handleShareTwitter}
                  className="px-3 py-1.5 bg-[#1DA1F2] hover:bg-[#1a8cd8] text-white text-xs font-bold rounded-sm transition-all"
                >
                  Share
                </button>
              </div>
            </div>
            <div className="bg-combat-charcoal/50 rounded-sm p-3 text-ice-300 text-xs font-mono whitespace-pre-wrap leading-relaxed">
              {twitterText}
            </div>
          </div>

          {/* Discord */}
          <div className="combat-border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle size={20} className="text-[#5865F2]" strokeWidth={2.5} />
                <span className="font-black text-white text-sm">Discord</span>
              </div>
              <button
                onClick={handleCopyDiscord}
                className="px-3 py-1.5 bg-[#5865F2] hover:bg-[#4752c4] text-white text-xs font-bold rounded-sm transition-all flex items-center gap-1.5"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>Copy</span>
              </button>
            </div>
            <div className="bg-combat-charcoal/50 rounded-sm p-3 text-ice-300 text-xs font-mono whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
              {discordText}
            </div>
          </div>

          {/* Info */}
          <div className="text-center text-xs text-ice-700 font-bold pt-2">
            Show off your battle skills to the community!
          </div>
        </div>
      </div>
    </div>
  );
}
