import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { Pool } from 'pg';
import {
  DAILY_BONUS_COINS,
  GACHA_MULTI_COST,
  GACHA_PITY_LIMIT,
  GACHA_SINGLE_COST,
  PETS,
  SKINS,
  STARTER_COINS,
  TITLES,
  applyXpGain,
  normalizePetId,
  normalizeSkinId,
  xpRequiredForLevel,
  type CosmeticRarity,
  type Faction,
  type GachaDropResult,
  type MapId,
  type RoleId,
  type UserProfile,
} from '@werewolf/shared';

const __dbFilename = fileURLToPath(import.meta.url);
const __dbDirname = path.dirname(__dbFilename);
const PROJECT_ROOT = path.resolve(__dbDirname, '../../..');

export interface DbUserRow {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  is_guest: number;
  level: number;
  xp: number;
  coins: number;
  gacha_pity: number;
  equipped_skin: string;
  equipped_pet: string;
  equipped_title: string;
  games_played: number;
  games_won: number;
  wolf_wins: number;
  village_wins: number;
  solo_wins: number;
  last_daily_claim: string | null;
  created_at: string;
  last_login_at: string;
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
  mapId: MapId;
  playerCount: number;
  winnerFaction: Faction;
  durationSec: number;
  endedAt: string;
  roleId: RoleId;
  faction: Faction;
  survived: boolean;
  won: boolean;
  xpEarned: number;
  coinsEarned: number;
}

export interface ParticipantRecordInput {
  userId: string;
  isBot: boolean;
  displayName: string;
  roleId: RoleId;
  faction: Faction;
  survived: boolean;
  won: boolean;
  xpEarned: number;
  coinsEarned: number;
}

const DUPLICATE_REFUND: Record<CosmeticRarity, number> = {
  common: 40,
  rare: 60,
  epic: 90,
  legendary: 150,
};

class DatabaseService {
  private mode: 'sqlite' | 'postgres' = 'sqlite';
  private sqlite: DatabaseSync | null = null;
  private pgPool: Pool | null = null;
  private location = '';

  async init(): Promise<void> {
    const dbUrl = process.env.DATABASE_URL?.trim();

    if (dbUrl && (dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://'))) {
      this.mode = 'postgres';
      this.location = 'PostgreSQL (DATABASE_URL)';
      const isLocal = dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1');
      this.pgPool = new Pool({
        connectionString: dbUrl,
        ssl: isLocal ? false : { rejectUnauthorized: false },
        max: 10,
      });
      await this.pgPool.query('SELECT 1');
    } else {
      this.mode = 'sqlite';
      const defaultPath = path.resolve(PROJECT_ROOT, 'data', 'werewolf.db');
      const sqlitePath = process.env.SQLITE_PATH
        ? path.resolve(PROJECT_ROOT, process.env.SQLITE_PATH)
        : defaultPath;
      fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
      this.location = sqlitePath;
      this.sqlite = new DatabaseSync(sqlitePath);
      this.sqlite.exec('PRAGMA journal_mode = WAL;');
      this.sqlite.exec('PRAGMA foreign_keys = ON;');
      this.sqlite.exec('PRAGMA busy_timeout = 5000;');
    }

    await this.runMigrations();
    console.log(`[DB] Initialized (${this.mode}): ${this.location}`);
  }

  getInfo(): { driver: 'sqlite' | 'postgres'; location: string } {
    return { driver: this.mode, location: this.location };
  }

  private toPgSql(sql: string): string {
    let idx = 0;
    return sql.replace(/\?/g, () => `$${++idx}`);
  }

  private async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    if (this.mode === 'postgres' && this.pgPool) {
      const res = await this.pgPool.query(this.toPgSql(sql), params);
      return res.rows as T[];
    }
    if (!this.sqlite) throw new Error('SQLite not initialized');
    const stmt = this.sqlite.prepare(sql);
    return stmt.all(...(params as Array<string | number | null>)) as T[];
  }

  private async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.queryAll<T>(sql, params);
    return rows[0] ?? null;
  }

  private async execute(sql: string, params: unknown[] = []): Promise<void> {
    if (this.mode === 'postgres' && this.pgPool) {
      await this.pgPool.query(this.toPgSql(sql), params);
      return;
    }
    if (!this.sqlite) throw new Error('SQLite not initialized');
    const stmt = this.sqlite.prepare(sql);
    stmt.run(...(params as Array<string | number | null>));
  }

  private async runMigrations(): Promise<void> {
    const statements = [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        is_guest INTEGER NOT NULL DEFAULT 0,
        level INTEGER NOT NULL DEFAULT 1,
        xp INTEGER NOT NULL DEFAULT 0,
        coins INTEGER NOT NULL DEFAULT ${STARTER_COINS},
        gacha_pity INTEGER NOT NULL DEFAULT 0,
        equipped_skin TEXT NOT NULL DEFAULT 'farmer_classic',
        equipped_pet TEXT NOT NULL DEFAULT 'none',
        equipped_title TEXT NOT NULL DEFAULT 'tan_thu',
        games_played INTEGER NOT NULL DEFAULT 0,
        games_won INTEGER NOT NULL DEFAULT 0,
        wolf_wins INTEGER NOT NULL DEFAULT 0,
        village_wins INTEGER NOT NULL DEFAULT 0,
        solo_wins INTEGER NOT NULL DEFAULT 0,
        last_daily_claim TEXT,
        created_at TEXT NOT NULL,
        last_login_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS inventory (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        item_type TEXT NOT NULL,
        item_id TEXT NOT NULL,
        acquired_at TEXT NOT NULL,
        UNIQUE(user_id, item_type, item_id)
      )`,
      `CREATE TABLE IF NOT EXISTS match_history (
        id TEXT PRIMARY KEY,
        room_code TEXT NOT NULL,
        map_id TEXT NOT NULL,
        player_count INTEGER NOT NULL,
        winner_faction TEXT NOT NULL,
        duration_sec INTEGER NOT NULL,
        ended_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS match_participants (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES match_history(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        display_name TEXT NOT NULL,
        role_id TEXT NOT NULL,
        faction TEXT NOT NULL,
        survived INTEGER NOT NULL DEFAULT 0,
        won INTEGER NOT NULL DEFAULT 0,
        xp_earned INTEGER NOT NULL DEFAULT 0,
        coins_earned INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE INDEX IF NOT EXISTS idx_inventory_user ON inventory(user_id)`,
      `CREATE INDEX IF NOT EXISTS idx_participants_user ON match_participants(user_id)`,
      `CREATE INDEX IF NOT EXISTS idx_users_level_xp ON users(level DESC, xp DESC)`,
    ];

    for (const stmt of statements) {
      await this.execute(stmt);
    }

    // Safe forward migration for existing DBs missing gacha_pity
    try {
      await this.execute(`ALTER TABLE users ADD COLUMN gacha_pity INTEGER NOT NULL DEFAULT 0`);
    } catch {
      // Column already exists
    }
  }

  private canClaimDaily(lastDailyClaim: string | null): boolean {
    if (!lastDailyClaim) return true;
    const lastDate = new Date(lastDailyClaim);
    return Date.now() - lastDate.getTime() >= 20 * 60 * 60 * 1000;
  }

  async createUser(params: {
    username: string;
    displayName: string;
    passwordHash: string;
    isGuest?: boolean;
  }): Promise<UserProfile> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await this.execute(
      `INSERT INTO users (
        id, username, display_name, password_hash, is_guest,
        level, xp, coins, gacha_pity, equipped_skin, equipped_pet, equipped_title,
        created_at, last_login_at
      ) VALUES (?, ?, ?, ?, ?, 1, 0, ?, 0, 'farmer_classic', 'none', 'tan_thu', ?, ?)`,
      [
        id,
        params.username.toLowerCase(),
        params.displayName,
        params.passwordHash,
        params.isGuest ? 1 : 0,
        STARTER_COINS,
        now,
        now,
      ]
    );

    const starters: Array<[string, string]> = [
      ['skin', 'farmer_classic'],
      ['pet', 'none'],
      ['title', 'tan_thu'],
    ];
    for (const [itemType, itemId] of starters) {
      await this.execute(
        `INSERT INTO inventory (id, user_id, item_type, item_id, acquired_at) VALUES (?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), id, itemType, itemId, now]
      );
    }

    const profile = await this.getUserProfile(id);
    if (!profile) throw new Error('Failed to load newly created user');
    return profile;
  }

  async findUserByUsername(username: string): Promise<DbUserRow | null> {
    return this.queryOne<DbUserRow>(`SELECT * FROM users WHERE username = ?`, [username.toLowerCase()]);
  }

  async findUserById(id: string): Promise<DbUserRow | null> {
    return this.queryOne<DbUserRow>(`SELECT * FROM users WHERE id = ?`, [id]);
  }

  async touchLastLogin(userId: string): Promise<void> {
    await this.execute(`UPDATE users SET last_login_at = ? WHERE id = ?`, [new Date().toISOString(), userId]);
  }

  async updateDisplayName(userId: string, displayName: string): Promise<UserProfile> {
    await this.execute(`UPDATE users SET display_name = ? WHERE id = ?`, [displayName.trim(), userId]);
    const profile = await this.getUserProfile(userId);
    if (!profile) throw new Error('User not found');
    return profile;
  }

  async getUserProfile(userId: string): Promise<UserProfile | null> {
    const row = await this.findUserById(userId);
    if (!row) return null;

    const inv = await this.queryAll<{ item_type: string; item_id: string }>(
      `SELECT item_type, item_id FROM inventory WHERE user_id = ?`,
      [userId]
    );

    const ownedSkins = new Set<string>(['farmer_classic']);
    const ownedPets = new Set<string>(['none']);
    const ownedTitles = new Set<string>(['tan_thu']);

    for (const item of inv) {
      if (item.item_type === 'skin') ownedSkins.add(normalizeSkinId(item.item_id));
      if (item.item_type === 'pet') ownedPets.add(normalizePetId(item.item_id));
      if (item.item_type === 'title') ownedTitles.add(item.item_id);
    }

    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      isGuest: Number(row.is_guest) === 1,
      level: Number(row.level),
      xp: Number(row.xp),
      xpForNextLevel: xpRequiredForLevel(Number(row.level)),
      coins: Number(row.coins),
      gachaPity: Number(row.gacha_pity ?? 0),
      equippedSkin: normalizeSkinId(row.equipped_skin),
      equippedPet: normalizePetId(row.equipped_pet),
      equippedTitle: row.equipped_title,
      ownedSkins: Array.from(ownedSkins),
      ownedPets: Array.from(ownedPets),
      ownedTitles: Array.from(ownedTitles),
      gamesPlayed: Number(row.games_played),
      gamesWon: Number(row.games_won),
      wolfWins: Number(row.wolf_wins),
      villageWins: Number(row.village_wins),
      soloWins: Number(row.solo_wins),
      canClaimDaily: this.canClaimDaily(row.last_daily_claim),
    };
  }

  async claimDailyBonus(userId: string): Promise<{ profile: UserProfile; coinsGranted: number }> {
    const row = await this.findUserById(userId);
    if (!row) throw new Error('Không tìm thấy tài khoản.');
    if (!this.canClaimDaily(row.last_daily_claim)) {
      throw new Error('Bạn đã nhận thưởng hôm nay rồi, hãy quay lại vào ngày mai!');
    }
    const now = new Date().toISOString();
    await this.execute(`UPDATE users SET coins = coins + ?, last_daily_claim = ? WHERE id = ?`, [
      DAILY_BONUS_COINS,
      now,
      userId,
    ]);
    const profile = await this.getUserProfile(userId);
    if (!profile) throw new Error('User not found');
    return { profile, coinsGranted: DAILY_BONUS_COINS };
  }

  async buyItem(
    userId: string,
    itemType: 'skin' | 'pet' | 'title',
    itemId: string
  ): Promise<UserProfile> {
    const profile = await this.getUserProfile(userId);
    if (!profile) throw new Error('Không tìm thấy người chơi.');

    let price = 0;
    let minLevel = 1;
    if (itemType === 'skin') {
      const item = SKINS.find((s) => s.id === itemId);
      if (!item) throw new Error('Skin không tồn tại.');
      if (item.gachaOnly) throw new Error('Skin độc quyền này chỉ có thể mở từ Rương Quay Thưởng!');
      if (profile.ownedSkins.includes(itemId)) throw new Error('Bạn đã sở hữu skin này.');
      price = item.price;
    } else if (itemType === 'pet') {
      const item = PETS.find((p) => p.id === itemId);
      if (!item) throw new Error('Thú cưng không tồn tại.');
      if (item.gachaOnly) throw new Error('Thú cưng hiếm này chỉ có thể mở từ Rương Quay Thưởng!');
      if (profile.ownedPets.includes(itemId)) throw new Error('Bạn đã sở hữu thú cưng này.');
      price = item.price;
    } else if (itemType === 'title') {
      const item = TITLES.find((t) => t.id === itemId);
      if (!item) throw new Error('Danh hiệu không tồn tại.');
      if (profile.ownedTitles.includes(itemId)) throw new Error('Bạn đã sở hữu danh hiệu này.');
      price = item.price;
      minLevel = item.minLevel;
    }

    if (profile.level < minLevel) {
      throw new Error(`Cần đạt Cấp ${minLevel} để mở khóa vật phẩm này.`);
    }
    if (profile.coins < price) {
      throw new Error(`Không đủ Vàng (cần ${price} Vàng, hiện có ${profile.coins} Vàng).`);
    }

    const now = new Date().toISOString();
    await this.execute(`UPDATE users SET coins = coins - ? WHERE id = ?`, [price, userId]);
    await this.execute(
      `INSERT INTO inventory (id, user_id, item_type, item_id, acquired_at) VALUES (?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), userId, itemType, itemId, now]
    );

    if (itemType === 'skin') {
      await this.execute(`UPDATE users SET equipped_skin = ? WHERE id = ?`, [itemId, userId]);
    } else if (itemType === 'pet') {
      await this.execute(`UPDATE users SET equipped_pet = ? WHERE id = ?`, [itemId, userId]);
    } else if (itemType === 'title') {
      await this.execute(`UPDATE users SET equipped_title = ? WHERE id = ?`, [itemId, userId]);
    }

    const updated = await this.getUserProfile(userId);
    if (!updated) throw new Error('Lỗi tải hồ sơ.');
    return updated;
  }

  async rollGacha(
    userId: string,
    count: 1 | 5
  ): Promise<{ profile: UserProfile; drops: GachaDropResult[] }> {
    const profile = await this.getUserProfile(userId);
    if (!profile) throw new Error('Không tìm thấy người chơi.');

    const cost = count === 5 ? GACHA_MULTI_COST : GACHA_SINGLE_COST;
    if (profile.coins < cost) {
      throw new Error(`Không đủ Vàng để quay (cần ${cost} Vàng, hiện có ${profile.coins} Vàng).`);
    }

    // Build Gacha candidate pools by rarity (all non-default skins & pets)
    type PoolItem = {
      itemType: 'skin' | 'pet';
      itemId: string;
      name: string;
      rarity: CosmeticRarity;
      modelPath: string;
      accentColor: string;
      gachaOnly: boolean;
    };

    const allPool: PoolItem[] = [
      ...SKINS.filter((s) => s.id !== 'farmer_classic').map((s) => ({
        itemType: 'skin' as const,
        itemId: s.id,
        name: s.name,
        rarity: s.rarity,
        modelPath: s.modelPath,
        accentColor: s.accentColor,
        gachaOnly: Boolean(s.gachaOnly),
      })),
      ...PETS.filter((p) => p.id !== 'none' && p.modelPath).map((p) => ({
        itemType: 'pet' as const,
        itemId: p.id,
        name: p.name,
        rarity: p.rarity,
        modelPath: p.modelPath!,
        accentColor: p.accentColor,
        gachaOnly: Boolean(p.gachaOnly),
      })),
    ];

    const byRarity: Record<CosmeticRarity, PoolItem[]> = {
      common: allPool.filter((x) => x.rarity === 'common'),
      rare: allPool.filter((x) => x.rarity === 'rare'),
      epic: allPool.filter((x) => x.rarity === 'epic'),
      legendary: allPool.filter((x) => x.rarity === 'legendary'),
    };

    const ownedSkins = new Set(profile.ownedSkins);
    const ownedPets = new Set(profile.ownedPets);
    let pity = profile.gachaPity;
    let coinDelta = -cost;
    const drops: GachaDropResult[] = [];
    const now = new Date().toISOString();

    for (let i = 0; i < count; i++) {
      pity += 1;
      let rarity: CosmeticRarity;

      if (pity >= GACHA_PITY_LIMIT) {
        rarity = crypto.randomInt(0, 100) < 38 ? 'legendary' : 'epic';
      } else {
        const roll = crypto.randomInt(0, 1000);
        if (roll < 70) rarity = 'legendary'; // 7%
        else if (roll < 240) rarity = 'epic'; // 17%
        else if (roll < 560) rarity = 'rare'; // 32%
        else rarity = 'common'; // 44%
      }

      if (rarity === 'epic' || rarity === 'legendary') {
        pity = 0;
      }

      // Slightly weight unowned & gacha-exclusive items inside the chosen tier
      const tierPool = byRarity[rarity];
      const weighted: PoolItem[] = [];
      for (const item of tierPool) {
        const alreadyOwned =
          item.itemType === 'skin' ? ownedSkins.has(item.itemId) : ownedPets.has(item.itemId);
        const weight = (item.gachaOnly ? 3 : 1) * (alreadyOwned ? 1 : 2);
        for (let w = 0; w < weight; w++) weighted.push(item);
      }
      const picked = weighted[crypto.randomInt(0, weighted.length)];
      const isDuplicate =
        picked.itemType === 'skin' ? ownedSkins.has(picked.itemId) : ownedPets.has(picked.itemId);

      let refundCoins = 0;
      if (isDuplicate) {
        refundCoins = DUPLICATE_REFUND[picked.rarity];
        coinDelta += refundCoins;
      } else {
        if (picked.itemType === 'skin') ownedSkins.add(picked.itemId);
        else ownedPets.add(picked.itemId);
        await this.execute(
          `INSERT INTO inventory (id, user_id, item_type, item_id, acquired_at) VALUES (?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), userId, picked.itemType, picked.itemId, now]
        );
      }

      drops.push({
        itemType: picked.itemType,
        itemId: picked.itemId,
        name: picked.name,
        rarity: picked.rarity,
        modelPath: picked.modelPath,
        accentColor: picked.accentColor,
        isDuplicate,
        refundCoins,
        isGachaExclusive: picked.gachaOnly,
      });
    }

    await this.execute(`UPDATE users SET coins = coins + ?, gacha_pity = ? WHERE id = ?`, [
      coinDelta,
      pity,
      userId,
    ]);

    const updated = await this.getUserProfile(userId);
    if (!updated) throw new Error('Lỗi tải hồ sơ.');
    return { profile: updated, drops };
  }

  async equipItem(
    userId: string,
    itemType: 'skin' | 'pet' | 'title',
    itemId: string
  ): Promise<UserProfile> {
    const profile = await this.getUserProfile(userId);
    if (!profile) throw new Error('Không tìm thấy người chơi.');

    if (itemType === 'skin') {
      if (!profile.ownedSkins.includes(itemId)) throw new Error('Bạn chưa sở hữu skin này.');
      await this.execute(`UPDATE users SET equipped_skin = ? WHERE id = ?`, [itemId, userId]);
    } else if (itemType === 'pet') {
      if (!profile.ownedPets.includes(itemId)) throw new Error('Bạn chưa sở hữu thú cưng này.');
      await this.execute(`UPDATE users SET equipped_pet = ? WHERE id = ?`, [itemId, userId]);
    } else if (itemType === 'title') {
      if (!profile.ownedTitles.includes(itemId)) throw new Error('Bạn chưa sở hữu danh hiệu này.');
      await this.execute(`UPDATE users SET equipped_title = ? WHERE id = ?`, [itemId, userId]);
    }

    const updated = await this.getUserProfile(userId);
    if (!updated) throw new Error('Lỗi tải hồ sơ.');
    return updated;
  }

  async recordMatchAndRewards(
    match: {
      roomCode: string;
      mapId: MapId;
      playerCount: number;
      winnerFaction: Faction;
      durationSec: number;
    },
    participants: ParticipantRecordInput[]
  ): Promise<
    Map<
      string,
      {
        newLevel: number;
        newXp: number;
        xpForNextLevel: number;
        leveledUp: boolean;
        newCoins: number;
      }
    >
  > {
    const matchId = crypto.randomUUID();
    const now = new Date().toISOString();

    await this.execute(
      `INSERT INTO match_history (id, room_code, map_id, player_count, winner_faction, duration_sec, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [matchId, match.roomCode, match.mapId, match.playerCount, match.winnerFaction, match.durationSec, now]
    );

    const rewardMap = new Map<
      string,
      {
        newLevel: number;
        newXp: number;
        xpForNextLevel: number;
        leveledUp: boolean;
        newCoins: number;
      }
    >();

    for (const p of participants) {
      await this.execute(
        `INSERT INTO match_participants (
          id, match_id, user_id, display_name, role_id, faction, survived, won, xp_earned, coins_earned
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          matchId,
          p.userId,
          p.displayName,
          p.roleId,
          p.faction,
          p.survived ? 1 : 0,
          p.won ? 1 : 0,
          p.xpEarned,
          p.coinsEarned,
        ]
      );

      if (p.isBot) continue;

      const user = await this.findUserById(p.userId);
      if (!user) continue;

      const progression = applyXpGain(Number(user.level), Number(user.xp), p.xpEarned);
      const newCoins = Number(user.coins) + p.coinsEarned;
      const wolfAdd = p.won && p.faction === 'werewolf' ? 1 : 0;
      const villageAdd = p.won && p.faction === 'village' ? 1 : 0;
      const soloAdd = p.won && (p.faction === 'solo' || p.faction === 'lovers') ? 1 : 0;

      await this.execute(
        `UPDATE users SET
          level = ?, xp = ?, coins = ?,
          games_played = games_played + 1,
          games_won = games_won + ?,
          wolf_wins = wolf_wins + ?,
          village_wins = village_wins + ?,
          solo_wins = solo_wins + ?
        WHERE id = ?`,
        [
          progression.level,
          progression.xp,
          newCoins,
          p.won ? 1 : 0,
          wolfAdd,
          villageAdd,
          soloAdd,
          p.userId,
        ]
      );

      rewardMap.set(p.userId, {
        newLevel: progression.level,
        newXp: progression.xp,
        xpForNextLevel: progression.xpForNextLevel,
        leveledUp: progression.leveledUp,
        newCoins,
      });
    }

    return rewardMap;
  }

  async getLeaderboard(limit = 20): Promise<LeaderboardEntry[]> {
    const rows = await this.queryAll<DbUserRow>(
      `SELECT * FROM users ORDER BY level DESC, games_won DESC, xp DESC LIMIT ?`,
      [limit]
    );
    return rows.map((r) => {
      const played = Number(r.games_played);
      const won = Number(r.games_won);
      return {
        id: r.id,
        displayName: r.display_name,
        level: Number(r.level),
        xp: Number(r.xp),
        gamesPlayed: played,
        gamesWon: won,
        winRate: played > 0 ? Math.round((won / played) * 100) : 0,
        equippedSkin: normalizeSkinId(r.equipped_skin),
        equippedPet: normalizePetId(r.equipped_pet),
        equippedTitle: r.equipped_title,
      };
    });
  }

  async getUserMatchHistory(userId: string, limit = 15): Promise<MatchHistoryEntry[]> {
    const rows = await this.queryAll<{
      match_id: string;
      room_code: string;
      map_id: string;
      player_count: number;
      winner_faction: string;
      duration_sec: number;
      ended_at: string;
      role_id: string;
      faction: string;
      survived: number;
      won: number;
      xp_earned: number;
      coins_earned: number;
    }>(
      `SELECT
        mp.match_id, mh.room_code, mh.map_id, mh.player_count, mh.winner_faction,
        mh.duration_sec, mh.ended_at, mp.role_id, mp.faction, mp.survived, mp.won,
        mp.xp_earned, mp.coins_earned
       FROM match_participants mp
       INNER JOIN match_history mh ON mh.id = mp.match_id
       WHERE mp.user_id = ?
       ORDER BY mh.ended_at DESC
       LIMIT ?`,
      [userId, limit]
    );

    return rows.map((r) => ({
      matchId: r.match_id,
      roomCode: r.room_code,
      mapId: r.map_id as MapId,
      playerCount: Number(r.player_count),
      winnerFaction: r.winner_faction as Faction,
      durationSec: Number(r.duration_sec),
      endedAt: r.ended_at,
      roleId: r.role_id as RoleId,
      faction: r.faction as Faction,
      survived: Number(r.survived) === 1,
      won: Number(r.won) === 1,
      xpEarned: Number(r.xp_earned),
      coinsEarned: Number(r.coins_earned),
    }));
  }

  async close(): Promise<void> {
    if (this.pgPool) {
      await this.pgPool.end();
      this.pgPool = null;
    }
    if (this.sqlite) {
      this.sqlite.close();
      this.sqlite = null;
    }
  }
}

export const db = new DatabaseService();
