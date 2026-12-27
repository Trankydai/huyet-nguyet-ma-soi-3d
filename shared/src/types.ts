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

export interface RoomSettings {
  name: string;
  isPrivate: boolean;
  password?: string;
  maxPlayers: number; // 4..16
  mapId: MapId;
  nightDuration: number; // seconds
  dayDuration: number; // seconds
  voteDuration: number; // seconds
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
  wolfVotes: Record<string, string>; // wolfPlayerId -> targetPlayerId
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
  type: 'death' | 'peaceful' | 'crow_curse' | 'converted' | 'assassin_blocked' | 'lover_death' | 'hunter_shot' | 'vote_exec';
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
  players: PlayerPublicState[];
  skipVotePlayerIds: string[];
  hunterPendingId: string | null;
  dawnEvents: DawnEvent[];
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
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  hatStyle: 'none' | 'hood' | 'hunter_hat' | 'wizard_hat' | 'knight_helm' | 'antlers' | 'ninja_band' | 'plague_hat' | 'vampire_crown';
  cloakStyle: 'tunic' | 'coat' | 'mage_robe' | 'armor' | 'shaman' | 'shinobi' | 'plague' | 'royal_cape';
  glowColor?: string;
}

export interface PetItem {
  id: string;
  name: string;
  description: string;
  price: number;
  rarity: CosmeticRarity;
  bodyColor: string;
  accentColor: string;
  glowColor: string;
  species: 'none' | 'wolf' | 'crow' | 'fox' | 'owl' | 'dragon' | 'cat';
}

export interface TitleItem {
  id: string;
  name: string;
  price: number;
  minLevel: number;
  color: string;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  accentColor: string;
}
