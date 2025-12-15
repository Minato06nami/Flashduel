/**
 * Share utilities for battle results
 * Generates shareable URLs and social media posts
 */

export interface BattleShareData {
  battleId: number;
  result: 'victory' | 'defeat' | 'draw';
  priceStart: number;
  priceEnd: number;
  prediction: 'Up' | 'Down';
  stake: number;
  tokensWon?: number;
}

/**
 * Generate share URL for a battle result
 */
export function generateShareUrl(data: BattleShareData): string {
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const params = new URLSearchParams({
    battle: data.battleId.toString(),
    result: data.result,
    stake: data.stake.toString(),
  });

  return `${baseUrl}?${params.toString()}`;
}

/**
 * Generate Twitter share text
 */
export function generateTwitterShare(data: BattleShareData): string {
  const priceChange = data.priceEnd - data.priceStart;
  const priceChangePercent = ((priceChange / data.priceStart) * 100).toFixed(2);
  const direction = priceChange >= 0 ? '📈' : '📉';

  if (data.result === 'victory') {
    return [
      `🏆 VICTORY in FlashDuel Arena!`,
      ``,
      `Predicted: ${data.prediction === 'Up' ? '📈 UP' : '📉 DOWN'}`,
      `BTC moved: ${direction} ${priceChangePercent}%`,
      `Stake: ${data.stake} tokens`,
      `Won: ${data.tokensWon || 0} tokens 💰`,
      ``,
      `Think you can do better? Battle me! 👇`,
      `#FlashDuel #LineraWave6 #PredictionBattle`,
    ].join('\n');
  } else if (data.result === 'defeat') {
    return [
      `⚔️ Fought hard in FlashDuel Arena`,
      ``,
      `Predicted: ${data.prediction === 'Up' ? '📈 UP' : '📉 DOWN'}`,
      `BTC moved: ${direction} ${priceChangePercent}%`,
      ``,
      `Every warrior falls sometimes. Back to training! 💪`,
      `#FlashDuel #LineraWave6`,
    ].join('\n');
  } else {
    return [
      `🤝 DRAW in FlashDuel Arena!`,
      ``,
      `An evenly matched battle.`,
      `Stakes returned to both warriors.`,
      ``,
      `#FlashDuel #LineraWave6`,
    ].join('\n');
  }
}

/**
 * Generate Discord share text
 */
export function generateDiscordShare(data: BattleShareData): string {
  const priceChange = data.priceEnd - data.priceStart;
  const priceChangePercent = ((priceChange / data.priceStart) * 100).toFixed(2);

  return [
    `## ${data.result === 'victory' ? '🏆 VICTORY' : data.result === 'defeat' ? '💀 DEFEAT' : '🤝 DRAW'}`,
    ``,
    `**Battle #${data.battleId}** in FlashDuel Arena`,
    ``,
    `**Prediction:** ${data.prediction} ${data.prediction === 'Up' ? '📈' : '📉'}`,
    `**Price Movement:** $${data.priceStart.toLocaleString()} → $${data.priceEnd.toLocaleString()} (${priceChangePercent >= '0' ? '+' : ''}${priceChangePercent}%)`,
    `**Stake:** ${data.stake} tokens`,
    data.tokensWon ? `**Winnings:** ${data.tokensWon} tokens 💰` : '',
    ``,
    `Built on Linera | Wave 6 Buildathon`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Copy text to clipboard
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    } else {
      // Fallback for insecure contexts
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        document.execCommand('copy');
        textArea.remove();
        return true;
      } catch (error) {
        console.error('Fallback copy failed:', error);
        textArea.remove();
        return false;
      }
    }
  } catch (error) {
    console.error('Failed to copy to clipboard:', error);
    return false;
  }
}

/**
 * Open Twitter share dialog
 */
export function shareOnTwitter(text: string, url?: string): void {
  const encoded = encodeURIComponent(text);
  const urlParam = url ? `&url=${encodeURIComponent(url)}` : '';
  const twitterUrl = `https://twitter.com/intent/tweet?text=${encoded}${urlParam}`;

  window.open(twitterUrl, '_blank', 'width=550,height=420,noopener,noreferrer');
}

/**
 * Download battle result as image (placeholder for future implementation)
 */
export async function downloadBattleImage(battleId: number): Promise<void> {
  // TODO: Implement canvas-based screenshot generation
  console.log('Image download not yet implemented for battle', battleId);
}
