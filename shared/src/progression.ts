export const STARTER_COINS = 300;
export const DAILY_BONUS_COINS = 100;

export function xpRequiredForLevel(level: number): number {
  return 100 + Math.max(0, level - 1) * 60;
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

export function calculateMatchRewards(params: {
  won: boolean;
  survived: boolean;
  isSoloWin: boolean;
  playerCount: number;
}): { xp: number; coins: number } {
  const scaleBonus = Math.min(25, Math.max(0, (params.playerCount - 4) * 2));
  let xp = 40 + scaleBonus;
  let coins = 35 + Math.floor(scaleBonus * 0.8);

  if (params.survived) {
    xp += 25;
    coins += 20;
  }

  if (params.won) {
    if (params.isSoloWin) {
      xp += 130;
      coins += 120;
    } else {
      xp += 80;
      coins += 75;
    }
  }

  return { xp, coins };
}
