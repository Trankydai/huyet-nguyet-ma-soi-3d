import type { GachaDropResult, UserProfile } from '@werewolf/shared';

const API_BASE = import.meta.env.VITE_API_URL || '';

function getToken(): string | null {
  return localStorage.getItem('hn_token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}/api${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
  }
  return data as T;
}

export interface LeaderboardEntry {
  id: string;
  displayName: string;
  level: number;
  xp: number;
  gamesPlayed: number;
  gamesWon: number;
  winRate: number;
  equippedSkin: string;
  equippedPet: string;
  equippedTitle: string;
}

export interface MatchHistoryEntry {
  matchId: string;
  roomCode: string;
  mapId: string;
  playerCount: number;
  winnerFaction: string;
  durationSec: number;
  endedAt: string;
  roleId: string;
  faction: string;
  survived: boolean;
  won: boolean;
  xpEarned: number;
  coinsEarned: number;
}

export const api = {
  loginGuest(displayName: string) {
    return request<{ token: string; profile: UserProfile }>('/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ displayName }),
    });
  },
  register(payload: { username: string; password: string; displayName: string }) {
    return request<{ token: string; profile: UserProfile }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  login(payload: { username: string; password: string }) {
    return request<{ token: string; profile: UserProfile }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getMe() {
    return request<{ profile: UserProfile }>('/me');
  },
  updateDisplayName(displayName: string) {
    return request<{ profile: UserProfile }>('/me/name', {
      method: 'PATCH',
      body: JSON.stringify({ displayName }),
    });
  },
  claimDailyBonus() {
    return request<{ profile: UserProfile; coinsGranted: number }>('/me/daily', {
      method: 'POST',
    });
  },
  buyItem(itemType: 'skin' | 'pet' | 'title', itemId: string) {
    return request<{ profile: UserProfile }>('/shop/buy', {
      method: 'POST',
      body: JSON.stringify({ itemType, itemId }),
    });
  },
  equipItem(itemType: 'skin' | 'pet' | 'title', itemId: string) {
    return request<{ profile: UserProfile }>('/shop/equip', {
      method: 'POST',
      body: JSON.stringify({ itemType, itemId }),
    });
  },
  rollGacha(count: 1 | 5) {
    return request<{ profile: UserProfile; drops: GachaDropResult[] }>('/gacha/roll', {
      method: 'POST',
      body: JSON.stringify({ count }),
    });
  },
  getLeaderboard() {
    return request<{ entries: LeaderboardEntry[] }>('/leaderboard');
  },
  getMyHistory() {
    return request<{ history: MatchHistoryEntry[] }>('/me/history');
  },
};
