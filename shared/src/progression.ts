export const STARTER_COINS = 120;
export const DAILY_BONUS_COINS = 40;
export const GACHA_SINGLE_COST = 100;
export const GACHA_MULTI_COST = 450; // 5 spins bundle
export const GACHA_PITY_LIMIT = 10;

export function xpRequiredForLevel(level: number): number {
  return 100 + Math.max(0, level - 1) * 75;
}

export function applyXpGain(
  currentLevel: number,
  currentXp: number,
  xpEarned: number
): { level: number; xp: number; leveledUp: boolean; xpForNextLevel: number } {
  let level = Math.max(1, currentLevel);
  let xp = Math.max(0, currentXp) + Math.max(0, xpEarned);
  let leveledUp = false;

  while (xp >= xpRequiredForLevel(level)) {
    xp -= xpRequiredForLevel(level);
    level += 1;
    leveledUp = true;
  }

  return {
    level,
    xp,
    leveledUp,
    xpForNextLevel: xpRequiredForLevel(level),
  };
}

/**
 * Rebalanced scarce economy so skins & Gacha mystery chests feel truly rewarding!
 */
export function calculateMatchRewards(params: {
  won: boolean;
  survived: boolean;
  isSoloWin: boolean;
  playerCount: number;
}): { xp: number; coins: number } {
  const scaleBonus = Math.min(8, Math.max(0, Math.floor((params.playerCount - 4) * 0.7)));
  let xp = 30 + scaleBonus * 2;
  let coins = 12 + scaleBonus;

  if (params.survived) {
    xp += 20;
    coins += 8;
  }

  if (params.won) {
    if (params.isSoloWin) {
      xp += 100;
      coins += 45;
    } else {
      xp += 60;
      coins += 25;
    }
  }

  return { xp, coins };
}
