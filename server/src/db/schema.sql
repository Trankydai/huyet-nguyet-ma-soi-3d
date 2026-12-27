-- Huyết Nguyệt (Ma Sói 3D Online) - Reference Relational Schema
-- Compatible with both PostgreSQL (Supabase/Neon/Render/Railway) and SQLite

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_guest INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT 120,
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
);

CREATE TABLE IF NOT EXISTS inventory (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL, -- 'skin' | 'pet' | 'title'
  item_id TEXT NOT NULL,
  acquired_at TEXT NOT NULL,
  UNIQUE(user_id, item_type, item_id)
);

CREATE TABLE IF NOT EXISTS match_history (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  map_id TEXT NOT NULL,
  player_count INTEGER NOT NULL,
  winner_faction TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  ended_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS match_participants (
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
);

CREATE INDEX IF NOT EXISTS idx_inventory_user ON inventory(user_id);
CREATE INDEX IF NOT EXISTS idx_participants_user ON match_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_users_level_xp ON users(level DESC, xp DESC);
