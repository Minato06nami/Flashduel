/**
 * PriceChart - Real-time price movement visualization
 * Shows line chart from start price → current price with animation
 */

import { useEffect, useRef, useState } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface PriceChartProps {
  startPrice: number;
  currentPrice: number;
  endPrice?: number;
  prediction: 'Up' | 'Down';
  className?: string;
}

interface PricePoint {
  timestamp: number;
  price: number;
}

export function PriceChart({ startPrice, currentPrice, endPrice, prediction, className = '' }: PriceChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [priceHistory, setPriceHistory] = useState<PricePoint[]>([]);

  // Track price changes
  useEffect(() => {
    const now = Date.now();
    setPriceHistory(prev => {
      // Initialize with start price if empty
      if (prev.length === 0) {
        return [{ timestamp: now, price: startPrice }];
      }

      // Add current price (max 60 points for 60 seconds)
      const newHistory = [...prev, { timestamp: now, price: currentPrice }];
      return newHistory.slice(-60);
    });
  }, [currentPrice, startPrice]);

  // Draw chart on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || priceHistory.length < 2) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();

    // Set canvas size for retina displays
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    // Clear canvas
    ctx.clearRect(0, 0, rect.width, rect.height);

    // Calculate bounds
    const prices = priceHistory.map(p => p.price);
    const minPrice = Math.min(...prices, startPrice);
    const maxPrice = Math.max(...prices, startPrice);
    const priceRange = maxPrice - minPrice || 1; // Avoid division by zero

    const padding = 20;
    const chartWidth = rect.width - padding * 2;
    const chartHeight = rect.height - padding * 2;

    // Helper to convert price to Y coordinate
    const priceToY = (price: number) => {
      const normalized = (price - minPrice) / priceRange;
      return rect.height - padding - normalized * chartHeight;
    };

    // Helper to convert index to X coordinate
    const indexToX = (index: number) => {
      return padding + (index / (priceHistory.length - 1)) * chartWidth;
    };

    // Draw grid lines
    ctx.strokeStyle = 'rgba(55, 71, 79, 0.2)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padding + (i / 4) * chartHeight;
      ctx.beginPath();
      ctx.moveTo(padding, y);
      ctx.lineTo(rect.width - padding, y);
      ctx.stroke();
    }

    // Draw price line
    ctx.beginPath();
    ctx.strokeStyle = currentPrice >= startPrice
      ? 'rgba(34, 197, 94, 0.8)' // Green
      : 'rgba(239, 68, 68, 0.8)'; // Red
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    priceHistory.forEach((point, index) => {
      const x = indexToX(index);
      const y = priceToY(point.price);

      if (index === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });

    ctx.stroke();

    // Draw gradient fill
    const gradient = ctx.createLinearGradient(0, padding, 0, rect.height - padding);
    if (currentPrice >= startPrice) {
      gradient.addColorStop(0, 'rgba(34, 197, 94, 0.2)');
      gradient.addColorStop(1, 'rgba(34, 197, 94, 0.0)');
    } else {
      gradient.addColorStop(0, 'rgba(239, 68, 68, 0.2)');
      gradient.addColorStop(1, 'rgba(239, 68, 68, 0.0)');
    }

    ctx.fillStyle = gradient;
    ctx.lineTo(rect.width - padding, rect.height - padding);
    ctx.lineTo(padding, rect.height - padding);
    ctx.closePath();
    ctx.fill();

    // Draw start price line
    const startY = priceToY(startPrice);
    ctx.strokeStyle = 'rgba(255, 171, 0, 0.6)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(padding, startY);
    ctx.lineTo(rect.width - padding, startY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw current price dot
    if (priceHistory.length > 0) {
      const lastPoint = priceHistory[priceHistory.length - 1];
      const x = indexToX(priceHistory.length - 1);
      const y = priceToY(lastPoint.price);

      ctx.fillStyle = currentPrice >= startPrice ? '#22c55e' : '#ef4444';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, 2 * Math.PI);
      ctx.fill();

      // Glow effect
      ctx.fillStyle = currentPrice >= startPrice
        ? 'rgba(34, 197, 94, 0.3)'
        : 'rgba(239, 68, 68, 0.3)';
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, 2 * Math.PI);
      ctx.fill();
    }
  }, [priceHistory, startPrice, currentPrice]);

  // Calculate stats
  const priceChange = currentPrice - startPrice;
  const priceChangePercent = (priceChange / startPrice) * 100;
  const isWinning = (prediction === 'Up' && priceChange > 0) || (prediction === 'Down' && priceChange < 0);

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Stats header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-sm text-sm font-black ${
            isWinning
              ? 'bg-green-500/20 text-green-400 border border-green-500/30'
              : 'bg-red-500/20 text-red-400 border border-red-500/30'
          }`}>
            {priceChange >= 0 ? <TrendingUp size={16} strokeWidth={2.5} /> : <TrendingDown size={16} strokeWidth={2.5} />}
            <span>{priceChange >= 0 ? '+' : ''}{priceChangePercent.toFixed(2)}%</span>
          </div>

          <div className="text-sm font-bold text-ice-700">
            {isWinning ? 'Winning!' : 'Losing'}
          </div>
        </div>

        <div className="text-right">
          <div className="text-2xl font-black text-white display-combat">
            ${currentPrice.toLocaleString()}
          </div>
          <div className="text-xs text-ice-700 font-bold">Current BTC Price</div>
        </div>
      </div>

      {/* Canvas chart */}
      <div className="combat-border rounded-lg p-4 bg-combat-charcoal/50">
        <canvas
          ref={canvasRef}
          className="w-full h-40"
          style={{ display: 'block' }}
        />

        {/* Price labels */}
        <div className="flex items-center justify-between mt-2 text-xs font-bold">
          <div className="text-combat-amber">
            Start: ${startPrice.toLocaleString()}
          </div>
          {endPrice && (
            <div className="text-ice-600">
              End: ${endPrice.toLocaleString()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
