/**
 * SplashScreen - Arena entrance animation for first impressions
 * Shows for 3 seconds with fire/ice effects and Wave 6 branding
 * Auto-advances or allows skip
 */

import { useEffect, useState } from 'react';
import { Swords, Zap } from 'lucide-react';

interface SplashScreenProps {
  onComplete: () => void;
  duration?: number; // milliseconds
}

export function SplashScreen({ onComplete, duration = 3000 }: SplashScreenProps) {
  const [isVisible, setIsVisible] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    // Progress bar animation
    const progressInterval = setInterval(() => {
      setProgress(prev => {
        const next = prev + (100 / (duration / 50));
        return next >= 100 ? 100 : next;
      });
    }, 50);

    // Auto-advance timer
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onComplete, 500); // Wait for fade-out animation
    }, duration);

    return () => {
      clearInterval(progressInterval);
      clearTimeout(timer);
    };
  }, [duration, onComplete]);

  const handleSkip = () => {
    setIsVisible(false);
    setTimeout(onComplete, 300);
  };

  if (!isVisible) {
    return (
      <div className="fixed inset-0 z-[9999] bg-black animate-fade-out pointer-events-none" />
    );
  }

  return (
    <div className="fixed inset-0 z-[9999] bg-black flex items-center justify-center overflow-hidden">
      {/* Animated background gradients */}
      <div className="absolute inset-0">
        <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-fire-900/30 via-transparent to-ice-900/30 animate-pulse" />
        <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-tl from-fire-700/20 via-transparent to-ice-700/20 animate-pulse" style={{ animationDelay: '0.5s' }} />
      </div>

      {/* Radial glow effects */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-fire-600/20 rounded-full blur-[120px] animate-pulse" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-ice-600/20 rounded-full blur-[120px] animate-pulse" style={{ animationDelay: '0.7s' }} />

      {/* Main content */}
      <div className="relative z-10 text-center space-y-8 animate-zoom-in px-8">
        {/* Arena entrance icon */}
        <div className="flex justify-center mb-6">
          <div className="relative group">
            {/* Outer glow ring */}
            <div className="absolute inset-0 bg-gradient-to-r from-fire-600 via-combat-amber to-ice-600 rounded-full blur-2xl opacity-50 animate-pulse-glow" />

            {/* Icon container */}
            <div className="relative w-32 h-32 bg-gradient-to-br from-combat-charcoal to-combat-steel border-4 border-ice-600 rounded-lg flex items-center justify-center transform rotate-45 animate-spin-slow">
              <Swords className="w-16 h-16 text-ice-600 transform -rotate-45 drop-shadow-[0_0_20px_rgba(0,229,255,0.8)]" strokeWidth={2.5} />
            </div>
          </div>
        </div>

        {/* Title */}
        <div className="space-y-2">
          <h1 className="text-7xl font-black heading-combat bg-gradient-to-r from-fire-600 via-white to-ice-600 bg-clip-text text-transparent drop-shadow-2xl animate-strike">
            WELCOME TO
          </h1>
          <h2 className="text-8xl font-black heading-combat bg-gradient-to-r from-ice-600 via-combat-amber to-fire-600 bg-clip-text text-transparent drop-shadow-2xl animate-strike" style={{ animationDelay: '0.1s' }}>
            FLASHDUEL
          </h2>
          <div className="flex items-center justify-center gap-3 mt-4">
            <div className="h-1 w-20 bg-gradient-to-r from-transparent via-fire-600 to-transparent" />
            <h3 className="text-2xl font-black heading-combat text-combat-amber drop-shadow-lg animate-strike" style={{ animationDelay: '0.2s' }}>
              ARENA
            </h3>
            <div className="h-1 w-20 bg-gradient-to-r from-transparent via-ice-600 to-transparent" />
          </div>
        </div>

        {/* Wave 6 badge */}
        <div className="flex justify-center animate-bounce-subtle" style={{ animationDelay: '0.3s' }}>
          <div className="relative inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-fire-700 via-fire-600 to-ice-700 rounded-sm border-2 border-combat-amber shadow-2xl glow-victory">
            <Zap className="w-5 h-5 text-white animate-pulse" strokeWidth={3} />
            <span className="text-white font-black text-lg tracking-wider uppercase">
              WAVE 6 BUILDATHON
            </span>
            <Zap className="w-5 h-5 text-white animate-pulse" strokeWidth={3} />
          </div>
        </div>

        {/* Subtitle */}
        <p className="text-ice-700 text-xl font-bold uppercase tracking-wider animate-fade-in" style={{ animationDelay: '0.4s' }}>
          60-Second Prediction Battles / Winner Takes All
        </p>

        {/* Progress bar */}
        <div className="max-w-md mx-auto mt-8">
          <div className="h-2 bg-combat-steel/30 rounded-full overflow-hidden backdrop-blur-sm">
            <div
              className="h-full bg-gradient-to-r from-fire-600 via-combat-amber to-ice-600 transition-all duration-100 ease-linear rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-ice-800 text-xs font-bold uppercase tracking-wider mt-2">
            Loading Arena...
          </p>
        </div>

        {/* Skip button */}
        <button
          onClick={handleSkip}
          className="text-ice-700 hover:text-ice-600 text-sm font-bold uppercase tracking-wider transition-all hover:scale-110 animate-fade-in"
          style={{ animationDelay: '1s' }}
        >
          Press any key to skip
        </button>
      </div>

      {/* Scanline effect */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="scanline" />
      </div>

      {/* Diagonal accent lines */}
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-fire-600 via-transparent to-ice-600 transform -skew-x-12" />
      <div className="absolute bottom-0 right-0 w-full h-1 bg-gradient-to-l from-fire-600 via-transparent to-ice-600 transform -skew-x-12" />
    </div>
  );
}

// Add spin-slow animation to tailwind config or use inline keyframes
// For now, we'll use CSS-in-JS style approach
const styles = `
  @keyframes spin-slow {
    from { transform: rotate(45deg); }
    to { transform: rotate(405deg); }
  }
  .animate-spin-slow {
    animation: spin-slow 8s linear infinite;
  }
`;

// Inject styles
if (typeof document !== 'undefined') {
  const styleSheet = document.createElement('style');
  styleSheet.textContent = styles;
  document.head.appendChild(styleSheet);
}
