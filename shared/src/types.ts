export type Faction = 'village' | 'werewolf' | 'solo' | 'lovers';

export type RoleId =
  | 'villager'
  | 'seer'
  | 'witch'
  | 'guard'
  | 'hunter'
  | 'cupid'
  | 'crow'
  | 'medium'
  | 'werewolf'
  | 'black_wolf'
  | 'assassin'
  | 'angel';

export type MapId = 'village' | 'forest' | 'cavern';

export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'NIGHT'
  | 'DAWN_REPORT'
  | 'DAY_DISCUSSION'
  | 'DAY_VOTE'
  | 'HUNTER_REVENGE'
  | 'GAME_OVER';

export type ChatChannel = 'public' | 'wolves' | 'ghosts' | 'system';

export type EmoteType = 'suspect' | 'trust' | 'question' | 'laugh' | 'scared' | 'wolf';

export interface RoleDefinition {
  id: RoleId;
  name: string;
  englishName: string;
  faction: Faction;
  color: string;
  accentColor: string;
  image: string;
  shortDesc: string;
  abilityDesc: string;
  winCondition: string;
  maxPerGame: number;
  hasNightAction: boolean;
  nightPriority: number;
}

export interface NightTurnStep {
  id: string;
  roleId: RoleId;
  label: string;
  image: string;
  durationSec: number;
  status: 'pending' | 'active' | 'done';
}

export interface RoundLogEntry {
  id: string;
  dayNumber: number;
  kind: 'night' | 'day' | 'system';
  text: string;
  timestamp: number;
}

export interface RoomSettings {
  name: string;
  isPrivate: boolean;
  password?: string;
  maxPlayers: number; // 4..16
  mapId: MapId;
  turnDuration: number; // seconds per role turn at night (8..25)
  dayDuration: number; // seconds for day discussion
  voteDuration: number; // seconds for day vote
  revealRoleOnDeath: boolean;
  roleDeck: Record<RoleId, number>;
  autoBalance: boolean;
}

export interface PlayerPublicState {
  id: string;
  userId: string;
  displayName: string;
  level: number;
  title: string;
  skinId: string;
  petId: string;
  seatIndex: number; // 0..15
  isHost: boolean;
  isReady: boolean;
  isAlive: boolean;
  isBot: boolean;
  isConnected: boolean;
  isSpeaking?: boolean;
  headYaw?: number; // synced first-person head look angle (-1.35..1.35 rad)
  revealedRole?: RoleId | null;
  isCursedByCrow?: boolean;
  votesAgainst: number;
  votedTargetId: string | null;
  activeEmote?: {
    type: EmoteType;
    targetName?: string;
    expiresAt: number;
  } | null;
}

export interface PrivatePlayerState {
  role: RoleId | null;
  faction: Faction | null;
  wolfTeammateIds: string[];
  loverPartnerId: string | null;
  loverPartnerName: string | null;
  seerHistory: Array<{ night: number; targetId: string; targetName: string; role: RoleId; faction: Faction }>;
  witchHealUsed: boolean;
  witchPoisonUsed: boolean;
  witchWolfVictimId: string | null;
  witchWolfVictimName: string | null;
  guardLastTargetId: string | null;
  blackWolfConvertUsed: boolean;
  mediumInspectUsed: boolean;
  mediumResults: Array<{ targetName: string; role: RoleId }>;
  nightActionSubmitted: boolean;
  nightActionSummary: string | null;
  wolfVotes: Record<string, string>;
  isMyTurnNow: boolean;
  canActNow: boolean;
  actionHint: string | null;
}

export interface ChatMessage {
  id: string;
  channel: ChatChannel;
  senderId: string;
  senderName: string;
  senderRoleTag?: string;
  text: string;
  timestamp: number;
}

export interface DawnEvent {
  type: 'death' | 'peaceful' | 'crow_curse' | 'hunter_shot' | 'vote_exec';
  message: string;
  playerId?: string;
  roleId?: RoleId | null;
}

export interface MatchRewardBreakdown {
  playerId: string;
  userId: string;
  displayName: string;
  role: RoleId;
  faction: Faction;
  survived: boolean;
  won: boolean;
  xpEarned: number;
  coinsEarned: number;
  newLevel: number;
  newXp: number;
  xpForNextLevel: number;
  leveledUp: boolean;
  newCoins: number;
}

export interface RoomStateSnapshot {
  code: string;
  settings: RoomSettings;
  phase: GamePhase;
  dayNumber: number;
  phaseEndsAt: number | null;
  phaseStartedAt: number | null;
  nightTurnOrder: NightTurnStep[];
  nightTurnIndex: number;
  activeNightRole: RoleId | null;
  activeDeckCounts: Partial<Record<RoleId, number>>;
  players: PlayerPublicState[];
  skipVotePlayerIds: string[];
  hunterPendingId: string | null;
  dawnEvents: DawnEvent[];
  roundLogs: RoundLogEntry[];
  winnerFaction: Faction | null;
  winnerTitle: string | null;
  winnerSubtitle: string | null;
  rewards: MatchRewardBreakdown[];
  privateState: PrivatePlayerState;
  messages: ChatMessage[];
}

export interface RoomListItem {
  code: string;
  name: string;
  hostName: string;
  mapId: MapId;
  playerCount: number;
  maxPlayers: number;
  phase: GamePhase;
  isPrivate: boolean;
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  isGuest: boolean;
  level: number;
  xp: number;
  xpForNextLevel: number;
  coins: number;
  gachaPity: number;
  equippedSkin: string;
  equippedPet: string;
  equippedTitle: string;
  ownedSkins: string[];
  ownedPets: string[];
  ownedTitles: string[];
  gamesPlayed: number;
  gamesWon: number;
  wolfWins: number;
  villageWins: number;
  soloWins: number;
  canClaimDaily: boolean;
}

export type CosmeticRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface SkinItem {
  id: string;
  name: string;
  description: string;
  price: number;
  rarity: CosmeticRarity;
  category: 'human' | 'animal';
  gachaOnly?: boolean;
  modelPath: string;
  accentColor: string;
  glowColor?: string;
  hasMandarin?: boolean; // signature cute orange on Capybara's head!
}

export interface PetItem {
  id: string;
  name: string;
  description: string;
  price: number;
  rarity: CosmeticRarity;
  gachaOnly?: boolean;
  modelPath: string | null;
  accentColor: string;
  glowColor: string;
  hasMandarin?: boolean;
}

export interface TitleItem {
  id: string;
  name: string;
  price: number;
  minLevel: number;
  color: string;
}

export interface GachaDropResult {
  itemType: 'skin' | 'pet';
  itemId: string;
  name: string;
  rarity: CosmeticRarity;
  modelPath: string;
  accentColor: string;
  isDuplicate: boolean;
  refundCoins: number;
  isGachaExclusive: boolean;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  accentColor: string;
}
