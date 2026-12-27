import crypto from 'node:crypto';
import {
  ROLES,
  buildBalancedRoleDeck,
  calculateMatchRewards,
  type ChatChannel,
  type ChatMessage,
  type DawnEvent,
  type EmoteType,
  type Faction,
  type GamePhase,
  type MatchRewardBreakdown,
  type NightTurnStep,
  type PlayerPublicState,
  type PrivatePlayerState,
  type RoleId,
  type RoomSettings,
  type RoomStateSnapshot,
  type RoundLogEntry,
} from '@werewolf/shared';
import { db, type ParticipantRecordInput } from '../db/index.js';
import { createBotIdentity, isWolfRole, pickRandom, randomBotEmote, randomDayLine, randomWolfLine } from './BotAI.js';

export interface InternalPlayer {
  id: string;
  socketId: string | null;
  userId: string;
  displayName: string;
  level: number;
  title: string;
  skinId: string;
  petId: string;
  seatIndex: number;
  isHost: boolean;
  isReady: boolean;
  isAlive: boolean;
  isBot: boolean;
  isConnected: boolean;
  isSpeaking: boolean;
  headYaw: number;
  role: RoleId | null;
  faction: Faction | null;
  revealedRole: RoleId | null;
  isCursedByCrow: boolean;
  votedTargetId: string | null;
  activeEmote: {
    type: EmoteType;
    targetName?: string;
    expiresAt: number;
  } | null;
  seerHistory: Array<{ night: number; targetId: string; targetName: string; role: RoleId; faction: Faction }>;
  witchHealUsed: boolean;
  witchPoisonUsed: boolean;
  guardLastTargetId: string | null;
  blackWolfConvertUsed: boolean;
  mediumInspectUsed: boolean;
  mediumResults: Array<{ targetName: string; role: RoleId }>;
  nightActionSubmitted: boolean;
  nightActionSummary: string | null;
}

interface NightSubmissions {
  cupidPair: [string, string] | null;
  guardTargetId: string | null;
  seerTargetId: string | null;
  crowTargetId: string | null;
  wolfVotes: Map<string, string>;
  blackWolfConvert: boolean;
  witchHeal: boolean;
  witchPoisonTargetId: string | null;
  assassinTargetId: string | null;
  mediumTargetId: string | null;
}

// Strict Agrou-style wake-up sequence during Night!
const NIGHT_WAKE_SEQUENCE: Array<{ roleId: RoleId; label: string; extraSec?: number }> = [
  { roleId: 'cupid', label: 'Thần Tình Yêu' },
  { roleId: 'guard', label: 'Bảo Vệ' },
  { roleId: 'seer', label: 'Tiên Tri' },
  { roleId: 'crow', label: 'Quạ Đen' },
  { roleId: 'werewolf', label: 'Bầy Ma Sói', extraSec: 4 },
  { roleId: 'witch', label: 'Phù Thủy', extraSec: 2 },
  { roleId: 'assassin', label: 'Sát Thủ' },
  { roleId: 'medium', label: 'Ngoại Cảm' },
];

export class GameRoom {
  readonly code: string;
  settings: RoomSettings;
  phase: GamePhase = 'LOBBY';
  dayNumber = 0;
  phaseStartedAt: number | null = null;
  phaseEndsAt: number | null = null;
  nightTurnOrder: NightTurnStep[] = [];
  nightTurnIndex = -1;
  activeDeckCounts: Partial<Record<RoleId, number>> = {};
  players: InternalPlayer[] = [];
  messages: ChatMessage[] = [];
  roundLogs: RoundLogEntry[] = [];
  dawnEvents: DawnEvent[] = [];
  skipVotePlayerIds = new Set<string>();
  lovers: [string, string] | null = null;
  hunterPendingId: string | null = null;
  hunterReturnPhase: 'DAY_DISCUSSION' | 'NIGHT' = 'DAY_DISCUSSION';
  winnerFaction: Faction | null = null;
  winnerTitle: string | null = null;
  winnerSubtitle: string | null = null;
  rewards: MatchRewardBreakdown[] = [];

  private matchStartedAt = 0;
  private phaseTimer: NodeJS.Timeout | null = null;
  private botTimers: NodeJS.Timeout[] = [];
  private night: NightSubmissions = this.createEmptyNight();
  private onBroadcast: (room: GameRoom) => void;
  private onRoomEmpty: (code: string) => void;

  constructor(
    code: string,
    settings: RoomSettings,
    onBroadcast: (room: GameRoom) => void,
    onRoomEmpty: (code: string) => void
  ) {
    this.code = code;
    this.settings = settings;
    this.onBroadcast = onBroadcast;
    this.onRoomEmpty = onRoomEmpty;
  }

  private createEmptyNight(): NightSubmissions {
    return {
      cupidPair: null,
      guardTargetId: null,
      seerTargetId: null,
      crowTargetId: null,
      wolfVotes: new Map(),
      blackWolfConvert: false,
      witchHeal: false,
      witchPoisonTargetId: null,
      assassinTargetId: null,
      mediumTargetId: null,
    };
  }

  private clearTimers(): void {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
    for (const t of this.botTimers) {
      clearTimeout(t);
    }
    this.botTimers = [];
  }

  destroy(): void {
    this.clearTimers();
  }

  private findFreeSeat(): number {
    const used = new Set(this.players.map((p) => p.seatIndex));
    for (let i = 0; i < 16; i++) {
      if (!used.has(i)) return i;
    }
    return this.players.length;
  }

  getPlayer(id: string): InternalPlayer | undefined {
    return this.players.find((p) => p.id === id);
  }

  getPlayerByUserId(userId: string): InternalPlayer | undefined {
    return this.players.find((p) => p.userId === userId && !p.isBot);
  }

  getPlayerBySocketId(socketId: string): InternalPlayer | undefined {
    return this.players.find((p) => p.socketId === socketId);
  }

  addRoundLog(kind: RoundLogEntry['kind'], text: string): void {
    this.roundLogs.push({
      id: crypto.randomUUID(),
      dayNumber: this.dayNumber,
      kind,
      text,
      timestamp: Date.now(),
    });
    if (this.roundLogs.length > 80) {
      this.roundLogs = this.roundLogs.slice(-80);
    }
  }

  addSystemMessage(text: string, channel: ChatChannel = 'system'): void {
    this.messages.push({
      id: crypto.randomUUID(),
      channel,
      senderId: 'system',
      senderName: 'Hệ Thống',
      text,
      timestamp: Date.now(),
    });
    if (this.messages.length > 140) {
      this.messages = this.messages.slice(-140);
    }
  }

  addOrReconnectPlayer(params: {
    socketId: string;
    userId: string;
    displayName: string;
    level: number;
    title: string;
    skinId: string;
    petId: string;
  }): { ok: true; player: InternalPlayer } | { ok: false; error: string } {
    const existing = this.getPlayerByUserId(params.userId);
    if (existing) {
      existing.socketId = params.socketId;
      existing.isConnected = true;
      existing.displayName = params.displayName;
      existing.level = params.level;
      existing.title = params.title;
      existing.skinId = params.skinId;
      existing.petId = params.petId;
      this.broadcast();
      return { ok: true, player: existing };
    }

    if (this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER') {
      return { ok: false, error: 'Phòng đang trong ván đấu, không thể tham gia lúc này.' };
    }

    if (this.players.length >= this.settings.maxPlayers) {
      return { ok: false, error: `Phòng đã đầy (${this.settings.maxPlayers}/${this.settings.maxPlayers} người).` };
    }

    const isHost = !this.players.some((p) => !p.isBot && p.isHost);
    const player: InternalPlayer = {
      id: crypto.randomUUID(),
      socketId: params.socketId,
      userId: params.userId,
      displayName: params.displayName,
      level: params.level,
      title: params.title,
      skinId: params.skinId,
      petId: params.petId,
      seatIndex: this.findFreeSeat(),
      isHost,
      isReady: isHost,
      isAlive: true,
      isBot: false,
      isConnected: true,
      isSpeaking: false,
      headYaw: 0,
      role: null,
      faction: null,
      revealedRole: null,
      isCursedByCrow: false,
      votedTargetId: null,
      activeEmote: null,
      seerHistory: [],
      witchHealUsed: false,
      witchPoisonUsed: false,
      guardLastTargetId: null,
      blackWolfConvertUsed: false,
      mediumInspectUsed: false,
      mediumResults: [],
      nightActionSubmitted: false,
      nightActionSummary: null,
    };

    this.players.push(player);
    this.syncAutoBalanceDeck();
    this.addSystemMessage(`${player.displayName} đã ngồi xuống bên đống lửa.`);
    this.broadcast();
    return { ok: true, player };
  }

  syncUserCosmetics(userId: string, updates: { displayName: string; skinId: string; petId: string; title: string; level: number }): void {
    const p = this.getPlayerByUserId(userId);
    if (!p) return;
    p.displayName = updates.displayName;
    p.skinId = updates.skinId;
    p.petId = updates.petId;
    p.title = updates.title;
    p.level = updates.level;
    this.broadcast();
  }

  setHeadYaw(playerId: string, yaw: number): number {
    const p = this.getPlayer(playerId);
    const clamped = Math.max(-1.45, Math.min(1.45, Number.isFinite(yaw) ? yaw : 0));
    if (p) p.headYaw = clamped;
    return clamped;
  }

  handleDisconnect(socketId: string): void {
    const player = this.getPlayerBySocketId(socketId);
    if (!player) return;

    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') {
      this.removePlayer(player.id, false);
    } else {
      player.isConnected = false;
      player.socketId = null;
      this.addSystemMessage(`${player.displayName} tạm mất kết nối.`);
      this.broadcast();

      const anyConnectedHuman = this.players.some((p) => !p.isBot && p.isConnected);
      if (!anyConnectedHuman) {
        setTimeout(() => {
          const stillNone = !this.players.some((p) => !p.isBot && p.isConnected);
          if (stillNone) {
            this.destroy();
            this.onRoomEmpty(this.code);
          }
        }, 60_000);
      }
    }
  }

  removePlayer(playerId: string, kicked = false): void {
    const idx = this.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;
    const [removed] = this.players.splice(idx, 1);

    this.addSystemMessage(
      kicked ? `${removed.displayName} đã bị mời khỏi phòng.` : `${removed.displayName} đã rời khỏi phòng.`
    );

    const humans = this.players.filter((p) => !p.isBot);
    if (humans.length === 0) {
      this.destroy();
      this.onRoomEmpty(this.code);
      return;
    }

    if (removed.isHost) {
      humans[0].isHost = true;
      humans[0].isReady = true;
      this.addSystemMessage(`${humans[0].displayName} trở thành Chủ Phòng mới.`);
    }

    this.syncAutoBalanceDeck();
    this.broadcast();
  }

  addBot(requesterId: string): { ok: boolean; error?: string } {
    const req = this.getPlayer(requesterId);
    if (!req || !req.isHost) return { ok: false, error: 'Chỉ Chủ Phòng mới có quyền thêm Bot.' };
    if (this.phase !== 'LOBBY') return { ok: false, error: 'Chỉ có thể thêm Bot trong phòng chờ.' };
    if (this.players.length >= this.settings.maxPlayers) {
      return { ok: false, error: 'Phòng đã đủ số người tối đa.' };
    }

    const usedNames = new Set(this.players.map((p) => p.displayName.replace(/^\[Bot\]\s*/, '')));
    const botInfo = createBotIdentity(usedNames, this.players.length);
    const botId = `bot_${crypto.randomBytes(4).toString('hex')}`;

    this.players.push({
      id: botId,
      socketId: null,
      userId: botId,
      displayName: botInfo.displayName,
      level: botInfo.level,
      title: botInfo.title,
      skinId: botInfo.skinId,
      petId: botInfo.petId,
      seatIndex: this.findFreeSeat(),
      isHost: false,
      isReady: true,
      isAlive: true,
      isBot: true,
      isConnected: true,
      isSpeaking: false,
      headYaw: 0,
      role: null,
      faction: null,
      revealedRole: null,
      isCursedByCrow: false,
      votedTargetId: null,
      activeEmote: null,
      seerHistory: [],
      witchHealUsed: false,
      witchPoisonUsed: false,
      guardLastTargetId: null,
      blackWolfConvertUsed: false,
      mediumInspectUsed: false,
      mediumResults: [],
      nightActionSubmitted: false,
      nightActionSummary: null,
    });

    this.syncAutoBalanceDeck();
    this.broadcast();
    return { ok: true };
  }

  fillWithBots(requesterId: string, targetCount?: number): { ok: boolean; error?: string } {
    const req = this.getPlayer(requesterId);
    if (!req || !req.isHost) return { ok: false, error: 'Chỉ Chủ Phòng mới được thao tác.' };
    if (this.phase !== 'LOBBY') return { ok: false, error: 'Chỉ dùng trong phòng chờ.' };
    const limit = Math.min(this.settings.maxPlayers, targetCount ?? this.settings.maxPlayers);
    while (this.players.length < limit) {
      const res = this.addBot(requesterId);
      if (!res.ok) break;
    }
    return { ok: true };
  }

  removeBots(requesterId: string): void {
    const req = this.getPlayer(requesterId);
    if (!req || !req.isHost || this.phase !== 'LOBBY') return;
    this.players = this.players.filter((p) => !p.isBot);
    this.syncAutoBalanceDeck();
    this.broadcast();
  }

  updateSettings(requesterId: string, partial: Partial<RoomSettings>): { ok: boolean; error?: string } {
    const req = this.getPlayer(requesterId);
    if (!req || !req.isHost) return { ok: false, error: 'Chỉ Chủ Phòng mới được đổi cài đặt.' };
    if (this.phase !== 'LOBBY') return { ok: false, error: 'Không thể đổi cài đặt khi đang chơi.' };

    const nextMax =
      partial.maxPlayers !== undefined
        ? Math.max(4, Math.min(16, Number(partial.maxPlayers)))
        : this.settings.maxPlayers;
    if (nextMax < this.players.length) {
      return { ok: false, error: `Hiện đang có ${this.players.length} người trong phòng.` };
    }

    this.settings = {
      ...this.settings,
      ...partial,
      maxPlayers: nextMax,
      name: partial.name ? partial.name.trim().slice(0, 32) : this.settings.name,
      turnDuration:
        partial.turnDuration !== undefined
          ? Math.max(6, Math.min(30, Number(partial.turnDuration)))
          : this.settings.turnDuration,
      dayDuration:
        partial.dayDuration !== undefined
          ? Math.max(20, Math.min(240, Number(partial.dayDuration)))
          : this.settings.dayDuration,
      voteDuration:
        partial.voteDuration !== undefined
          ? Math.max(15, Math.min(90, Number(partial.voteDuration)))
          : this.settings.voteDuration,
    };

    if (this.settings.autoBalance) {
      this.syncAutoBalanceDeck();
    }
    this.broadcast();
    return { ok: true };
  }

  applyRolePreset(requesterId: string, preset: 'balanced' | 'classic' | 'chaos'): void {
    const req = this.getPlayer(requesterId);
    if (!req || !req.isHost || this.phase !== 'LOBBY') return;
    const baseCount = Math.max(4, this.players.length);
    this.settings.roleDeck = buildBalancedRoleDeck(baseCount, preset);
    this.settings.autoBalance = preset === 'balanced';
    this.broadcast();
  }

  private syncAutoBalanceDeck(): void {
    if (!this.settings.autoBalance) return;
    const count = Math.max(4, this.players.length);
    this.settings.roleDeck = buildBalancedRoleDeck(count, 'balanced');
  }

  toggleReady(playerId: string): void {
    if (this.phase !== 'LOBBY') return;
    const p = this.getPlayer(playerId);
    if (!p || p.isHost) return;
    p.isReady = !p.isReady;
    this.broadcast();
  }

  transferHost(requesterId: string, targetId: string): void {
    const req = this.getPlayer(requesterId);
    const target = this.getPlayer(targetId);
    if (!req || !req.isHost || !target || target.isBot || req.id === target.id) return;
    req.isHost = false;
    target.isHost = true;
    target.isReady = true;
    this.addSystemMessage(`${target.displayName} đã trở thành Chủ Phòng.`);
    this.broadcast();
  }

  kickPlayer(requesterId: string, targetId: string): string | null {
    const req = this.getPlayer(requesterId);
    const target = this.getPlayer(targetId);
    if (!req || !req.isHost || !target || req.id === target.id) return null;
    const targetSocket = target.socketId;
    this.removePlayer(target.id, true);
    return targetSocket;
  }

  startGame(requesterId: string): { ok: boolean; error?: string } {
    const req = this.getPlayer(requesterId);
    if (!req || !req.isHost) return { ok: false, error: 'Chỉ Chủ Phòng mới có thể bắt đầu ván đấu.' };
    if (this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER') {
      return { ok: false, error: 'Ván đấu đang diễn ra.' };
    }
    if (this.players.length < 4) {
      return { ok: false, error: 'Cần tối thiểu 4 người chơi (hoặc nhấn Thêm Bot).' };
    }

    const unreadyHumans = this.players.filter((p) => !p.isBot && !p.isHost && !p.isReady);
    if (unreadyHumans.length > 0) {
      return { ok: false, error: `Còn ${unreadyHumans.length} người chơi chưa nhấn Sẵn Sàng.` };
    }

    const deck = this.settings.autoBalance
      ? buildBalancedRoleDeck(this.players.length, 'balanced')
      : { ...this.settings.roleDeck };

    const rolePool: RoleId[] = [];
    for (const [roleKey, qty] of Object.entries(deck) as Array<[RoleId, number]>) {
      for (let i = 0; i < Math.max(0, qty); i++) {
        rolePool.push(roleKey);
      }
    }

    if (!rolePool.some((r) => isWolfRole(r))) {
      rolePool.unshift('werewolf');
    }
    while (rolePool.length < this.players.length) {
      rolePool.push('villager');
    }
    while (rolePool.length > this.players.length) {
      const vilIdx = rolePool.indexOf('villager');
      if (vilIdx !== -1) rolePool.splice(vilIdx, 1);
      else rolePool.pop();
    }

    for (let i = rolePool.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [rolePool[i], rolePool[j]] = [rolePool[j], rolePool[i]];
    }

    // Store exact active deck composition for bottom-center Agrou card bar!
    const counts: Partial<Record<RoleId, number>> = {};
    for (const r of rolePool) {
      counts[r] = (counts[r] ?? 0) + 1;
    }
    this.activeDeckCounts = counts;

    this.clearTimers();
    this.dayNumber = 0;
    this.nightTurnOrder = [];
    this.nightTurnIndex = -1;
    this.lovers = null;
    this.hunterPendingId = null;
    this.dawnEvents = [];
    this.roundLogs = [];
    this.winnerFaction = null;
    this.winnerTitle = null;
    this.winnerSubtitle = null;
    this.rewards = [];
    this.skipVotePlayerIds.clear();
    this.messages = [];
    this.matchStartedAt = Date.now();

    this.players.forEach((p, idx) => {
      const role = rolePool[idx];
      p.isAlive = true;
      p.role = role;
      p.faction = ROLES[role].faction;
      p.revealedRole = null;
      p.isCursedByCrow = false;
      p.votedTargetId = null;
      p.activeEmote = null;
      p.seerHistory = [];
      p.witchHealUsed = false;
      p.witchPoisonUsed = false;
      p.guardLastTargetId = null;
      p.blackWolfConvertUsed = false;
      p.mediumInspectUsed = false;
      p.mediumResults = [];
      p.nightActionSubmitted = false;
      p.nightActionSummary = null;
    });

    this.addRoundLog('system', `Trận đấu bắt đầu với ${this.players.length} người chơi.`);
    this.enterPhase('ROLE_REVEAL', 6);
    return { ok: true };
  }

  returnToLobby(requesterId: string): void {
    const req = this.getPlayer(requesterId);
    if (!req || !req.isHost) return;
    if (this.phase !== 'GAME_OVER') return;
    this.clearTimers();
    this.phase = 'LOBBY';
    this.phaseStartedAt = null;
    this.phaseEndsAt = null;
    this.dayNumber = 0;
    this.nightTurnOrder = [];
    this.nightTurnIndex = -1;
    this.dawnEvents = [];
    this.roundLogs = [];
    this.winnerFaction = null;
    this.winnerTitle = null;
    this.winnerSubtitle = null;
    this.rewards = [];
    this.players.forEach((p) => {
      p.isAlive = true;
      p.role = null;
      p.faction = null;
      p.revealedRole = null;
      p.isCursedByCrow = false;
      p.votedTargetId = null;
      p.activeEmote = null;
      p.isReady = p.isHost || p.isBot;
    });
    this.broadcast();
  }

  private enterPhase(nextPhase: GamePhase, durationSec: number): void {
    this.clearTimers();
    this.phase = nextPhase;
    this.phaseStartedAt = durationSec > 0 ? Date.now() : null;
    this.phaseEndsAt = durationSec > 0 ? Date.now() + durationSec * 1000 : null;

    if (nextPhase === 'ROLE_REVEAL') {
      this.broadcast();
      this.phaseTimer = setTimeout(() => this.startNight(), durationSec * 1000);
      return;
    }

    if (nextPhase === 'DAWN_REPORT') {
      this.broadcast();
      this.phaseTimer = setTimeout(() => {
        if (this.hunterPendingId) {
          this.hunterReturnPhase = 'DAY_DISCUSSION';
          this.enterPhase('HUNTER_REVENGE', 15);
        } else {
          this.startDayDiscussion();
        }
      }, durationSec * 1000);
      return;
    }

    if (nextPhase === 'DAY_DISCUSSION') {
      this.broadcast();
      this.scheduleBotDayChatter();
      this.phaseTimer = setTimeout(() => this.startDayVote(), durationSec * 1000);
      return;
    }

    if (nextPhase === 'DAY_VOTE') {
      this.broadcast();
      this.scheduleBotVotes();
      this.phaseTimer = setTimeout(() => this.resolveDayVote(), durationSec * 1000);
      return;
    }

    if (nextPhase === 'HUNTER_REVENGE') {
      this.broadcast();
      this.scheduleBotHunterShot();
      this.phaseTimer = setTimeout(() => this.finalizeHunterRevenge(null), durationSec * 1000);
      return;
    }

    this.broadcast();
  }

  // === SEQUENTIAL ROLE-BY-ROLE AGROU NIGHT ENGINE ===
  private getActiveNightRole(): RoleId | null {
    if (this.phase !== 'NIGHT') return null;
    const step = this.nightTurnOrder[this.nightTurnIndex];
    return step?.roleId ?? null;
  }

  private doesPlayerMatchTurn(p: InternalPlayer, turnRole: RoleId): boolean {
    if (!p.isAlive || !p.role) return false;
    if (turnRole === 'werewolf') return isWolfRole(p.role);
    return p.role === turnRole;
  }

  private buildNightTurnOrder(): NightTurnStep[] {
    const steps: NightTurnStep[] = [];
    const hasDead = this.players.some((p) => !p.isAlive);

    for (const item of NIGHT_WAKE_SEQUENCE) {
      const inDeck =
        item.roleId === 'werewolf'
          ? (this.activeDeckCounts.werewolf ?? 0) + (this.activeDeckCounts.black_wolf ?? 0) > 0
          : (this.activeDeckCounts[item.roleId] ?? 0) > 0;
      if (!inDeck) continue;

      // Cupid only wakes on Night 1
      if (item.roleId === 'cupid' && this.dayNumber !== 1) continue;
      // Medium only wakes Night 2+ when someone has died
      if (item.roleId === 'medium' && !hasDead) continue;

      // If revealRoleOnDeath is ON and all players of this role are already revealed dead, skip cleanly
      const anyAlive = this.players.some((p) => this.doesPlayerMatchTurn(p, item.roleId));
      if (!anyAlive && this.settings.revealRoleOnDeath) continue;

      const dur = this.settings.turnDuration + (item.extraSec ?? 0);
      steps.push({
        id: `${this.dayNumber}_${item.roleId}`,
        roleId: item.roleId,
        label: item.label,
        image: ROLES[item.roleId].image,
        durationSec: dur,
        status: 'pending',
      });
    }

    return steps;
  }

  private startNight(): void {
    this.clearTimers();
    this.dayNumber += 1;
    this.phase = 'NIGHT';
    this.night = this.createEmptyNight();
    this.dawnEvents = [];
    this.skipVotePlayerIds.clear();

    for (const p of this.players) {
      p.votedTargetId = null;
      p.isCursedByCrow = false;
      p.nightActionSubmitted = false;
      p.nightActionSummary = null;
    }

    this.nightTurnOrder = this.buildNightTurnOrder();
    this.nightTurnIndex = -1;

    if (this.nightTurnOrder.length === 0) {
      this.resolveNight();
      return;
    }

    this.advanceNightTurn();
  }

  private advanceNightTurn(): void {
    this.clearTimers();

    if (this.nightTurnIndex >= 0 && this.nightTurnOrder[this.nightTurnIndex]) {
      this.nightTurnOrder[this.nightTurnIndex].status = 'done';
    }

    this.nightTurnIndex += 1;
    if (this.nightTurnIndex >= this.nightTurnOrder.length) {
      this.resolveNight();
      return;
    }

    const step = this.nightTurnOrder[this.nightTurnIndex];
    step.status = 'active';

    const aliveActors = this.players.filter((p) => this.doesPlayerMatchTurn(p, step.roleId));
    const hasHumanActor = aliveActors.some((p) => !p.isBot && p.isConnected);

    // If role is secretly dead (reveal OFF), run brief stealth duration (4s) to avoid meta-leaks
    const durationSec = aliveActors.length === 0 ? 4 : step.durationSec;

    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = Date.now() + durationSec * 1000;
    this.broadcast();

    // Schedule bot actions strictly for THIS turn's role
    this.scheduleBotTurnAction(step.roleId);

    // If only bots hold this role (no human needs to act), let bots act quickly then advance!
    if (aliveActors.length > 0 && !hasHumanActor) {
      const botPaceMs = Math.min(durationSec * 1000, 3400);
      this.phaseEndsAt = Date.now() + botPaceMs;
      this.broadcast();
      this.phaseTimer = setTimeout(() => this.advanceNightTurn(), botPaceMs);
      return;
    }

    this.phaseTimer = setTimeout(() => this.advanceNightTurn(), durationSec * 1000);
  }

  private checkEarlyTurnComplete(): void {
    if (this.phase !== 'NIGHT') return;
    const activeRole = this.getActiveNightRole();
    if (!activeRole) return;

    const pendingHumans = this.players.filter(
      (p) => !p.isBot && p.isConnected && this.doesPlayerMatchTurn(p, activeRole) && !p.nightActionSubmitted
    );

    if (pendingHumans.length === 0 && this.phaseEndsAt && this.phaseEndsAt - Date.now() > 1800) {
      if (this.phaseTimer) clearTimeout(this.phaseTimer);
      this.phaseEndsAt = Date.now() + 1500;
      this.phaseTimer = setTimeout(() => this.advanceNightTurn(), 1500);
      this.broadcast();
    }
  }

  private getCurrentWolfConsensusTarget(): string | null {
    if (this.night.wolfVotes.size === 0) return null;
    const tally = new Map<string, number>();
    for (const targetId of this.night.wolfVotes.values()) {
      tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
    }
    let bestId: string | null = null;
    let bestVotes = 0;
    for (const [tid, count] of tally.entries()) {
      if (count > bestVotes) {
        bestVotes = count;
        bestId = tid;
      }
    }
    return bestId;
  }

  submitNightAction(
    playerId: string,
    payload: {
      actionType: string;
      targetId?: string;
      secondTargetId?: string;
    }
  ): { ok: boolean; error?: string } {
    if (this.phase !== 'NIGHT') return { ok: false, error: 'Hiện không phải ban đêm.' };
    const p = this.getPlayer(playerId);
    if (!p || !p.isAlive || !p.role) return { ok: false, error: 'Bạn không thể hành động.' };

    const activeRole = this.getActiveNightRole();
    if (!activeRole || !this.doesPlayerMatchTurn(p, activeRole)) {
      return { ok: false, error: 'Chưa đến lượt thức dậy của vai trò bạn!' };
    }

    const target = payload.targetId ? this.getPlayer(payload.targetId) : undefined;

    if (p.role === 'cupid') {
      if (this.dayNumber !== 1 || this.lovers) return { ok: false, error: 'Thần Tình Yêu chỉ ghép đôi ở Đêm 1.' };
      if (!payload.targetId || !payload.secondTargetId || payload.targetId === payload.secondTargetId) {
        return { ok: false, error: 'Hãy chọn 2 người khác nhau để kết đôi.' };
      }
      const p1 = this.getPlayer(payload.targetId);
      const p2 = this.getPlayer(payload.secondTargetId);
      if (!p1 || !p2 || !p1.isAlive || !p2.isAlive) return { ok: false, error: 'Mục tiêu không hợp lệ.' };
      this.night.cupidPair = [p1.id, p2.id];
      this.lovers = [p1.id, p2.id];
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Đã se duyên cho ${p1.displayName} & ${p2.displayName}.`;
      this.broadcast();
      this.checkEarlyTurnComplete();
      return { ok: true };
    }

    if (p.role === 'guard') {
      if (!target || !target.isAlive) return { ok: false, error: 'Mục tiêu không hợp lệ.' };
      if (p.guardLastTargetId && target.id === p.guardLastTargetId) {
        return { ok: false, error: 'Không thể bảo vệ cùng một người 2 đêm liên tiếp.' };
      }
      this.night.guardTargetId = target.id;
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Đang che chở ${target.displayName}.`;
      this.broadcast();
      this.checkEarlyTurnComplete();
      return { ok: true };
    }

    if (p.role === 'seer') {
      if (p.nightActionSubmitted) return { ok: false, error: 'Bạn đã soi trong đêm nay rồi.' };
      if (!target || !target.isAlive || target.id === p.id || !target.role || !target.faction) {
        return { ok: false, error: 'Hãy chọn một người chơi khác còn sống.' };
      }
      this.night.seerTargetId = target.id;
      p.seerHistory.push({
        night: this.dayNumber,
        targetId: target.id,
        targetName: target.displayName,
        role: target.role,
        faction: target.faction,
      });
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Kết quả soi: ${target.displayName} là ${ROLES[target.role].name}!`;
      this.broadcast();
      this.checkEarlyTurnComplete();
      return { ok: true };
    }

    if (p.role === 'crow') {
      if (!target || !target.isAlive || target.id === p.id) {
        return { ok: false, error: 'Hãy chọn người chơi khác còn sống.' };
      }
      this.night.crowTargetId = target.id;
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Đã nguyền ${target.displayName} (+2 phiếu bầu ngày mai).`;
      this.broadcast();
      this.checkEarlyTurnComplete();
      return { ok: true };
    }

    if (isWolfRole(p.role)) {
      if (payload.actionType === 'black_wolf_convert') {
        if (p.role !== 'black_wolf') return { ok: false, error: 'Chỉ Sói Hắc Ám có kỹ năng này.' };
        if (p.blackWolfConvertUsed) return { ok: false, error: 'Bạn đã dùng quyền Chuyển Hóa rồi.' };
        this.night.blackWolfConvert = !this.night.blackWolfConvert;
        if (target && target.isAlive && !isWolfRole(target.role)) {
          this.night.wolfVotes.set(p.id, target.id);
        }
        p.nightActionSubmitted = this.night.wolfVotes.has(p.id);
        p.nightActionSummary = this.night.blackWolfConvert
          ? 'Đã bật Nguyền Chuyển Hóa thành Ma Sói!'
          : 'Đã tắt Nguyền Chuyển Hóa.';
        this.broadcast();
        this.checkEarlyTurnComplete();
        return { ok: true };
      }

      if (!target || !target.isAlive || isWolfRole(target.role)) {
        return { ok: false, error: 'Hãy chọn một nạn nhân không thuộc bầy Sói.' };
      }
      this.night.wolfVotes.set(p.id, target.id);
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Đang chọn mục tiêu: ${target.displayName}.`;
      this.broadcast();
      this.checkEarlyTurnComplete();
      return { ok: true };
    }

    if (p.role === 'witch') {
      if (payload.actionType === 'witch_heal') {
        if (p.witchHealUsed) return { ok: false, error: 'Bạn đã dùng hết Thuốc Cứu.' };
        this.night.witchHeal = true;
        p.nightActionSubmitted = true;
        p.nightActionSummary = 'Đã dùng Thuốc Cứu nạn nhân bị Sói cắn đêm nay.';
        this.broadcast();
        this.checkEarlyTurnComplete();
        return { ok: true };
      }
      if (payload.actionType === 'witch_poison') {
        if (p.witchPoisonUsed) return { ok: false, error: 'Bạn đã dùng hết Thuốc Độc.' };
        if (!target || !target.isAlive || target.id === p.id) {
          return { ok: false, error: 'Hãy chọn mục tiêu còn sống khác.' };
        }
        this.night.witchPoisonTargetId = target.id;
        p.nightActionSubmitted = true;
        p.nightActionSummary = `Đã hạ độc ${target.displayName}.`;
        this.broadcast();
        this.checkEarlyTurnComplete();
        return { ok: true };
      }
      if (payload.actionType === 'skip') {
        p.nightActionSubmitted = true;
        p.nightActionSummary = 'Giữ nguyên thuốc trong đêm nay.';
        this.broadcast();
        this.checkEarlyTurnComplete();
        return { ok: true };
      }
    }

    if (p.role === 'assassin') {
      if (payload.actionType === 'skip') {
        p.nightActionSubmitted = true;
        p.nightActionSummary = 'Ẩn mình không ra tay đêm nay.';
        this.broadcast();
        this.checkEarlyTurnComplete();
        return { ok: true };
      }
      if (!target || !target.isAlive || target.id === p.id) {
        return { ok: false, error: 'Hãy chọn mục tiêu hợp lệ.' };
      }
      this.night.assassinTargetId = target.id;
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Đã chọn ám sát ${target.displayName}.`;
      this.broadcast();
      this.checkEarlyTurnComplete();
      return { ok: true };
    }

    if (p.role === 'medium') {
      if (payload.actionType === 'skip') {
        p.nightActionSubmitted = true;
        p.nightActionSummary = 'Lắng nghe linh hồn trong im lặng.';
        this.broadcast();
        this.checkEarlyTurnComplete();
        return { ok: true };
      }
      if (p.mediumInspectUsed) return { ok: false, error: 'Bạn đã dùng kỹ năng Triệu Hồn rồi.' };
      if (!target || target.isAlive || !target.role) {
        return { ok: false, error: 'Hãy chọn một người chơi đã khuất.' };
      }
      this.night.mediumTargetId = target.id;
      p.mediumInspectUsed = true;
      p.mediumResults.push({ targetName: target.displayName, role: target.role });
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Linh hồn ${target.displayName} là ${ROLES[target.role].name}!`;
      this.broadcast();
      this.checkEarlyTurnComplete();
      return { ok: true };
    }

    return { ok: false, error: 'Hành động không hợp lệ.' };
  }

  private resolveNight(): void {
    const events: DawnEvent[] = [];
    const nightVictimIds = new Set<string>();

    const guardPlayer = this.players.find((p) => p.isAlive && p.role === 'guard');
    if (guardPlayer) {
      guardPlayer.guardLastTargetId = this.night.guardTargetId;
    }

    const witchPlayer = this.players.find((p) => p.isAlive && p.role === 'witch');
    if (witchPlayer && this.night.witchHeal) witchPlayer.witchHealUsed = true;
    if (witchPlayer && this.night.witchPoisonTargetId) witchPlayer.witchPoisonUsed = true;

    // 1. Wolf pack target
    const wolfTargetId = this.getCurrentWolfConsensusTarget();
    const wolfTarget = wolfTargetId ? this.getPlayer(wolfTargetId) : undefined;

    if (wolfTarget && wolfTarget.isAlive) {
      const protectedByGuard = this.night.guardTargetId === wolfTarget.id;
      const savedByWitch = this.night.witchHeal;

      if (this.night.blackWolfConvert && !protectedByGuard && !savedByWitch && wolfTarget.role !== 'assassin') {
        const blackWolf = this.players.find((p) => p.isAlive && p.role === 'black_wolf');
        if (blackWolf && !blackWolf.blackWolfConvertUsed) {
          blackWolf.blackWolfConvertUsed = true;
          wolfTarget.role = 'werewolf';
          wolfTarget.faction = 'werewolf';
        }
      } else if (wolfTarget.role !== 'assassin' && !protectedByGuard && !savedByWitch) {
        nightVictimIds.add(wolfTarget.id);
      }
    }

    // 2. Assassin kill
    if (this.night.assassinTargetId) {
      const target = this.getPlayer(this.night.assassinTargetId);
      if (target && target.isAlive && this.night.guardTargetId !== target.id) {
        nightVictimIds.add(target.id);
      }
    }

    // 3. Witch poison (pierces guard)
    if (this.night.witchPoisonTargetId) {
      const target = this.getPlayer(this.night.witchPoisonTargetId);
      if (target && target.isAlive) {
        nightVictimIds.add(target.id);
      }
    }

    // Apply Crow curse
    if (this.night.crowTargetId) {
      const cursed = this.getPlayer(this.night.crowTargetId);
      if (cursed && cursed.isAlive && !nightVictimIds.has(cursed.id)) {
        cursed.isCursedByCrow = true;
        events.push({
          type: 'crow_curse',
          message: `Quạ Đen đã đánh dấu ${cursed.displayName} (+2 phiếu bầu hôm nay).`,
          playerId: cursed.id,
        });
      }
    }

    // Process deaths WITHOUT revealing cause of death! Only WHO died (+ role if revealRoleOnDeath is ON).
    const finalDeadIds = new Set<string>();
    const processDeath = (pid: string) => {
      if (finalDeadIds.has(pid)) return;
      const victim = this.getPlayer(pid);
      if (!victim || !victim.isAlive) return;
      victim.isAlive = false;
      if (this.settings.revealRoleOnDeath && victim.role) {
        victim.revealedRole = victim.role;
      }
      finalDeadIds.add(pid);

      const roleText = this.settings.revealRoleOnDeath && victim.role ? ` (${ROLES[victim.role].name})` : '';
      events.push({
        type: 'death',
        message: `${victim.displayName}${roleText} đã qua đời.`,
        playerId: victim.id,
        roleId: this.settings.revealRoleOnDeath ? victim.role : null,
      });

      if (victim.role === 'hunter') {
        this.hunterPendingId = victim.id;
      }

      // Lover cascade (also without leaking extra detail)
      if (this.lovers && (this.lovers[0] === pid || this.lovers[1] === pid)) {
        const partnerId = this.lovers[0] === pid ? this.lovers[1] : this.lovers[0];
        const partner = this.getPlayer(partnerId);
        if (partner && partner.isAlive) {
          processDeath(partner.id);
        }
      }
    };

    for (const pid of nightVictimIds) {
      processDeath(pid);
    }

    if (finalDeadIds.size === 0) {
      events.unshift({
        type: 'peaceful',
        message: 'Đêm qua bình yên, không có ai thiệt mạng.',
      });
    }

    this.dawnEvents = events;
    // Record concise Round Chronicle entries (separate from chat!)
    for (const ev of events) {
      this.addRoundLog('night', `Đêm ${this.dayNumber}: ${ev.message}`);
    }

    if (!this.hunterPendingId) {
      const winner = this.checkWinCondition();
      if (winner) {
        void this.finishGame(winner);
        return;
      }
    }

    this.enterPhase('DAWN_REPORT', 6);
  }

  private startDayDiscussion(): void {
    this.skipVotePlayerIds.clear();
    this.enterPhase('DAY_DISCUSSION', this.settings.dayDuration);
  }

  toggleSkipDiscussion(playerId: string): void {
    if (this.phase !== 'DAY_DISCUSSION') return;
    const p = this.getPlayer(playerId);
    if (!p || !p.isAlive) return;

    if (this.skipVotePlayerIds.has(playerId)) {
      this.skipVotePlayerIds.delete(playerId);
    } else {
      this.skipVotePlayerIds.add(playerId);
    }

    const aliveHumans = this.players.filter((pl) => pl.isAlive && !pl.isBot && pl.isConnected);
    const needed = Math.max(1, Math.ceil(aliveHumans.length * 0.5));
    const humanSkips = aliveHumans.filter((pl) => this.skipVotePlayerIds.has(pl.id)).length;

    if (humanSkips >= needed) {
      this.startDayVote();
      return;
    }

    this.broadcast();
  }

  private startDayVote(): void {
    for (const p of this.players) {
      p.votedTargetId = null;
    }
    this.enterPhase('DAY_VOTE', this.settings.voteDuration);
  }

  castDayVote(playerId: string, targetId: string | null): { ok: boolean; error?: string } {
    if (this.phase !== 'DAY_VOTE') return { ok: false, error: 'Chưa đến giờ bỏ phiếu.' };
    const voter = this.getPlayer(playerId);
    if (!voter || !voter.isAlive) return { ok: false, error: 'Người đã khuất không thể bỏ phiếu.' };

    if (targetId === null) {
      voter.votedTargetId = null;
      this.broadcast();
      return { ok: true };
    }

    const target = this.getPlayer(targetId);
    if (!target || !target.isAlive || target.id === voter.id) {
      return { ok: false, error: 'Mục tiêu bỏ phiếu không hợp lệ.' };
    }

    voter.votedTargetId = target.id;
    this.broadcast();

    const alive = this.players.filter((p) => p.isAlive && (p.isBot || p.isConnected));
    if (alive.every((p) => p.votedTargetId !== null) && this.phaseEndsAt && this.phaseEndsAt - Date.now() > 3500) {
      if (this.phaseTimer) clearTimeout(this.phaseTimer);
      this.phaseEndsAt = Date.now() + 3000;
      this.phaseTimer = setTimeout(() => this.resolveDayVote(), 3000);
      this.broadcast();
    }

    return { ok: true };
  }

  private getVoteTally(): Map<string, number> {
    const tally = new Map<string, number>();
    for (const p of this.players) {
      if (p.isAlive && p.isCursedByCrow) {
        tally.set(p.id, (tally.get(p.id) ?? 0) + 2);
      }
      if (p.isAlive && p.votedTargetId) {
        tally.set(p.votedTargetId, (tally.get(p.votedTargetId) ?? 0) + 1);
      }
    }
    return tally;
  }

  private resolveDayVote(): void {
    const tally = this.getVoteTally();
    let topId: string | null = null;
    let topCount = 0;
    let isTie = false;

    for (const [pid, count] of tally.entries()) {
      if (count > topCount) {
        topCount = count;
        topId = pid;
        isTie = false;
      } else if (count === topCount && count > 0) {
        isTie = true;
      }
    }

    if (!topId || isTie || topCount === 0) {
      this.addRoundLog('day', `Ngày ${this.dayNumber}: Phiếu bầu hòa — không có ai bị treo cổ.`);
      this.afterDayResolution();
      return;
    }

    const victim = this.getPlayer(topId);
    if (!victim || !victim.isAlive) {
      this.afterDayResolution();
      return;
    }

    victim.isAlive = false;
    if (this.settings.revealRoleOnDeath && victim.role) {
      victim.revealedRole = victim.role;
    }
    const roleLabel = this.settings.revealRoleOnDeath && victim.role ? ` (${ROLES[victim.role].name})` : '';
    this.addRoundLog('day', `Ngày ${this.dayNumber}: ${victim.displayName}${roleLabel} bị treo cổ (${topCount} phiếu).`);

    if (victim.role === 'angel' && this.dayNumber === 1) {
      void this.finishGame({
        faction: 'solo',
        winnerPlayerIds: [victim.id],
        title: 'THIÊN THẦN LẠC LỐI CHIẾN THẮNG!',
        subtitle: `${victim.displayName} đã đánh lừa cả ngôi làng treo cổ mình ngay Ngày 1!`,
      });
      return;
    }

    if (this.lovers && (this.lovers[0] === victim.id || this.lovers[1] === victim.id)) {
      const partnerId = this.lovers[0] === victim.id ? this.lovers[1] : this.lovers[0];
      const partner = this.getPlayer(partnerId);
      if (partner && partner.isAlive) {
        partner.isAlive = false;
        if (this.settings.revealRoleOnDeath && partner.role) {
          partner.revealedRole = partner.role;
        }
        const pRole = this.settings.revealRoleOnDeath && partner.role ? ` (${ROLES[partner.role].name})` : '';
        this.addRoundLog('day', `Ngày ${this.dayNumber}: ${partner.displayName}${pRole} đã qua đời.`);
        if (partner.role === 'hunter') {
          this.hunterPendingId = partner.id;
        }
      }
    }

    if (victim.role === 'hunter') {
      this.hunterPendingId = victim.id;
    }

    if (this.hunterPendingId) {
      this.hunterReturnPhase = 'NIGHT';
      this.enterPhase('HUNTER_REVENGE', 15);
      return;
    }

    this.afterDayResolution();
  }

  submitHunterShot(playerId: string, targetId: string): { ok: boolean; error?: string } {
    if (this.phase !== 'HUNTER_REVENGE' || this.hunterPendingId !== playerId) {
      return { ok: false, error: 'Không phải lượt nổ súng của Thợ Săn.' };
    }
    const target = this.getPlayer(targetId);
    if (!target || !target.isAlive) return { ok: false, error: 'Mục tiêu không hợp lệ.' };
    this.finalizeHunterRevenge(target.id);
    return { ok: true };
  }

  private finalizeHunterRevenge(targetId: string | null): void {
    const hunter = this.hunterPendingId ? this.getPlayer(this.hunterPendingId) : null;
    this.hunterPendingId = null;

    if (hunter && targetId) {
      const target = this.getPlayer(targetId);
      if (target && target.isAlive) {
        target.isAlive = false;
        if (this.settings.revealRoleOnDeath && target.role) {
          target.revealedRole = target.role;
        }
        const roleLabel = this.settings.revealRoleOnDeath && target.role ? ` (${ROLES[target.role].name})` : '';
        this.addRoundLog('day', `Vòng ${this.dayNumber}: ${target.displayName}${roleLabel} đã bị Thợ Săn kéo theo.`);

        if (this.lovers && (this.lovers[0] === target.id || this.lovers[1] === target.id)) {
          const partnerId = this.lovers[0] === target.id ? this.lovers[1] : this.lovers[0];
          const partner = this.getPlayer(partnerId);
          if (partner && partner.isAlive) {
            partner.isAlive = false;
            if (this.settings.revealRoleOnDeath && partner.role) {
              partner.revealedRole = partner.role;
            }
            const pRole = this.settings.revealRoleOnDeath && partner.role ? ` (${ROLES[partner.role].name})` : '';
            this.addRoundLog('day', `Vòng ${this.dayNumber}: ${partner.displayName}${pRole} đã qua đời.`);
          }
        }
      }
    }

    const winner = this.checkWinCondition();
    if (winner) {
      void this.finishGame(winner);
      return;
    }

    if (this.hunterReturnPhase === 'DAY_DISCUSSION') {
      this.startDayDiscussion();
    } else {
      this.afterDayResolution();
    }
  }

  private afterDayResolution(): void {
    if (this.dayNumber === 1) {
      for (const p of this.players) {
        if (p.isAlive && p.role === 'angel') {
          p.role = 'villager';
          p.faction = 'village';
        }
      }
    }

    const winner = this.checkWinCondition();
    if (winner) {
      void this.finishGame(winner);
      return;
    }

    this.startNight();
  }

  private checkWinCondition(): {
    faction: Faction;
    winnerPlayerIds: string[];
    title: string;
    subtitle: string;
  } | null {
    const alive = this.players.filter((p) => p.isAlive);

    if (this.lovers && alive.length === 2) {
      const [l1, l2] = this.lovers;
      const p1 = this.getPlayer(l1);
      const p2 = this.getPlayer(l2);
      if (p1?.isAlive && p2?.isAlive && p1.faction !== p2.faction) {
        return {
          faction: 'lovers',
          winnerPlayerIds: [p1.id, p2.id],
          title: 'CẶP ĐÔI ĐỊNH MỆNH CHIẾN THẮNG!',
          subtitle: `${p1.displayName} & ${p2.displayName} đã vượt qua mọi ranh giới để sống sót cuối cùng!`,
        };
      }
    }

    const wolvesAlive = alive.filter((p) => p.faction === 'werewolf');
    const assassinAlive = alive.find((p) => p.role === 'assassin');
    const nonWolvesAlive = alive.filter((p) => p.faction !== 'werewolf');

    if (assassinAlive && (alive.length === 1 || (alive.length === 2 && !alive.some((p) => p.role === 'hunter')))) {
      return {
        faction: 'solo',
        winnerPlayerIds: [assassinAlive.id],
        title: 'SÁT THỦ BÓNG ĐÊM CHIẾN THẮNG!',
        subtitle: `${assassinAlive.displayName} đã hạ gục toàn bộ ngôi làng và bầy Sói trong bóng tối!`,
      };
    }

    if (wolvesAlive.length === 0 && !assassinAlive) {
      return {
        faction: 'village',
        winnerPlayerIds: this.players.filter((p) => p.faction === 'village').map((p) => p.id),
        title: 'PHE DÂN LÀNG CHIẾN THẮNG!',
        subtitle: 'Bình minh trở lại trên Làng Sương Mù. Toàn bộ hiểm họa đã bị tiêu diệt!',
      };
    }

    if (wolvesAlive.length > 0 && !assassinAlive && wolvesAlive.length >= nonWolvesAlive.length) {
      return {
        faction: 'werewolf',
        winnerPlayerIds: this.players.filter((p) => p.faction === 'werewolf').map((p) => p.id),
        title: 'BẦY MA SÓI CHIẾN THẮNG!',
        subtitle: 'Huyết Nguyệt nhuộm đỏ bầu trời. Bầy Sói đã hoàn toàn làm chủ ngôi làng!',
      };
    }

    return null;
  }

  private async finishGame(winner: {
    faction: Faction;
    winnerPlayerIds: string[];
    title: string;
    subtitle: string;
  }): Promise<void> {
    this.clearTimers();
    this.phase = 'GAME_OVER';
    this.phaseStartedAt = null;
    this.phaseEndsAt = null;
    this.winnerFaction = winner.faction;
    this.winnerTitle = winner.title;
    this.winnerSubtitle = winner.subtitle;

    const winnerSet = new Set(winner.winnerPlayerIds);
    const isSoloWin = winner.faction === 'solo' || winner.faction === 'lovers';
    const durationSec = Math.max(1, Math.round((Date.now() - this.matchStartedAt) / 1000));

    for (const p of this.players) {
      p.revealedRole = p.role;
    }

    const participantInputs: ParticipantRecordInput[] = this.players.map((p) => {
      const won = winnerSet.has(p.id);
      const calc = calculateMatchRewards({
        won,
        survived: p.isAlive,
        isSoloWin: won && isSoloWin,
        playerCount: this.players.length,
      });
      return {
        userId: p.userId,
        isBot: p.isBot,
        displayName: p.displayName,
        roleId: p.role ?? 'villager',
        faction: p.faction ?? 'village',
        survived: p.isAlive,
        won,
        xpEarned: calc.xp,
        coinsEarned: calc.coins,
      };
    });

    let rewardMap = new Map<
      string,
      { newLevel: number; newXp: number; xpForNextLevel: number; leveledUp: boolean; newCoins: number }
    >();
    try {
      rewardMap = await db.recordMatchAndRewards(
        {
          roomCode: this.code,
          mapId: this.settings.mapId,
          playerCount: this.players.length,
          winnerFaction: winner.faction,
          durationSec,
        },
        participantInputs
      );
    } catch (err) {
      console.error('[GameRoom] Failed to save match rewards:', err);
    }

    this.rewards = this.players.map((p, i) => {
      const inp = participantInputs[i];
      const dbRes = rewardMap.get(p.userId);
      if (dbRes) p.level = dbRes.newLevel;
      return {
        playerId: p.id,
        userId: p.userId,
        displayName: p.displayName,
        role: inp.roleId,
        faction: inp.faction,
        survived: inp.survived,
        won: inp.won,
        xpEarned: inp.xpEarned,
        coinsEarned: inp.coinsEarned,
        newLevel: dbRes?.newLevel ?? p.level,
        newXp: dbRes?.newXp ?? 0,
        xpForNextLevel: dbRes?.xpForNextLevel ?? 100,
        leveledUp: dbRes?.leveledUp ?? false,
        newCoins: dbRes?.newCoins ?? 0,
      };
    });

    this.addRoundLog('system', `🏆 ${winner.title}`);
    this.broadcast();
  }

  sendChat(playerId: string, text: string, requestedChannel: ChatChannel): { ok: boolean; error?: string } {
    const p = this.getPlayer(playerId);
    if (!p) return { ok: false, error: 'Không tìm thấy người chơi.' };
    const clean = text.trim().slice(0, 260);
    if (!clean) return { ok: false, error: 'Tin nhắn trống.' };

    let channel: ChatChannel = requestedChannel;

    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') {
      channel = 'public';
    } else if (!p.isAlive) {
      channel = 'ghosts';
    } else if (this.phase === 'NIGHT') {
      if (isWolfRole(p.role) && this.getActiveNightRole() === 'werewolf') {
        channel = 'wolves';
      } else {
        return { ok: false, error: 'Chỉ có thể nhắn tin trong Kênh Sói khi đến lượt Bầy Sói!' };
      }
    } else {
      if (channel === 'wolves' && !isWolfRole(p.role)) channel = 'public';
      if (channel === 'ghosts') channel = 'public';
    }

    this.messages.push({
      id: crypto.randomUUID(),
      channel,
      senderId: p.id,
      senderName: p.displayName,
      senderRoleTag: channel === 'wolves' ? 'Bầy Sói' : channel === 'ghosts' ? 'Linh Hồn' : undefined,
      text: clean,
      timestamp: Date.now(),
    });
    if (this.messages.length > 140) {
      this.messages = this.messages.slice(-140);
    }

    this.broadcast();
    return { ok: true };
  }

  sendEmote(playerId: string, emote: EmoteType, targetId?: string): void {
    const p = this.getPlayer(playerId);
    if (!p || !p.isAlive) return;
    const target = targetId ? this.getPlayer(targetId) : undefined;
    p.activeEmote = {
      type: emote,
      targetName: target?.displayName,
      expiresAt: Date.now() + 4500,
    };
    this.broadcast();
  }

  setSpeaking(playerId: string, isSpeaking: boolean): void {
    const p = this.getPlayer(playerId);
    if (!p) return;
    p.isSpeaking = isSpeaking;
    this.broadcast();
  }

  // --- Bot AI for Turn-Based Night ---
  private scheduleBotTurnAction(turnRole: RoleId): void {
    const actors = this.players.filter((p) => p.isBot && this.doesPlayerMatchTurn(p, turnRole));
    if (actors.length === 0) return;

    const alive = this.players.filter((p) => p.isAlive);
    const nonWolves = alive.filter((p) => !isWolfRole(p.role));
    const sharedWolfTarget = pickRandom(nonWolves);

    for (const bot of actors) {
      const delay = 1000 + Math.floor(Math.random() * 1400);
      const timer = setTimeout(() => {
        if (this.phase !== 'NIGHT' || this.getActiveNightRole() !== turnRole || !bot.isAlive) return;
        const others = alive.filter((p) => p.id !== bot.id);

        if (bot.role === 'cupid' && this.dayNumber === 1 && !this.lovers && alive.length >= 2) {
          const p1 = pickRandom(alive);
          const p2 = pickRandom(alive.filter((x) => x.id !== p1?.id));
          if (p1 && p2) this.submitNightAction(bot.id, { actionType: 'cupid', targetId: p1.id, secondTargetId: p2.id });
        } else if (bot.role === 'guard') {
          const valid = alive.filter((x) => x.id !== bot.guardLastTargetId);
          const target = pickRandom(valid);
          if (target) this.submitNightAction(bot.id, { actionType: 'guard', targetId: target.id });
        } else if (bot.role === 'seer') {
          const seenIds = new Set(bot.seerHistory.map((h) => h.targetId));
          const unseen = others.filter((x) => !seenIds.has(x.id));
          const target = pickRandom(unseen.length > 0 ? unseen : others);
          if (target) this.submitNightAction(bot.id, { actionType: 'seer', targetId: target.id });
        } else if (bot.role === 'crow') {
          const target = pickRandom(others);
          if (target) this.submitNightAction(bot.id, { actionType: 'crow', targetId: target.id });
        } else if (isWolfRole(bot.role)) {
          const target = sharedWolfTarget ?? pickRandom(nonWolves);
          if (target) {
            this.submitNightAction(bot.id, { actionType: 'wolf', targetId: target.id });
            if (bot.role === 'black_wolf' && !bot.blackWolfConvertUsed && this.dayNumber >= 2 && Math.random() < 0.3) {
              this.submitNightAction(bot.id, { actionType: 'black_wolf_convert', targetId: target.id });
            }
            if (Math.random() < 0.28) this.sendChat(bot.id, randomWolfLine(), 'wolves');
          }
        } else if (bot.role === 'witch') {
          if (!bot.witchHealUsed && this.getCurrentWolfConsensusTarget() && Math.random() < 0.45) {
            this.submitNightAction(bot.id, { actionType: 'witch_heal' });
          } else if (!bot.witchPoisonUsed && this.dayNumber >= 2 && Math.random() < 0.35) {
            const target = pickRandom(others);
            if (target) this.submitNightAction(bot.id, { actionType: 'witch_poison', targetId: target.id });
          } else {
            this.submitNightAction(bot.id, { actionType: 'skip' });
          }
        } else if (bot.role === 'assassin') {
          const target = pickRandom(others);
          if (target) this.submitNightAction(bot.id, { actionType: 'assassin', targetId: target.id });
        } else if (bot.role === 'medium') {
          const dead = this.players.filter((x) => !x.isAlive);
          if (!bot.mediumInspectUsed && dead.length > 0) {
            const target = pickRandom(dead);
            if (target) this.submitNightAction(bot.id, { actionType: 'medium', targetId: target.id });
          } else {
            this.submitNightAction(bot.id, { actionType: 'skip' });
          }
        }
      }, delay);
      this.botTimers.push(timer);
    }
  }

  private scheduleBotDayChatter(): void {
    const aliveBots = this.players.filter((p) => p.isBot && p.isAlive);
    const speakers = aliveBots.slice(0, Math.min(3, aliveBots.length));
    for (const bot of speakers) {
      const delay = 2500 + Math.floor(Math.random() * 9000);
      const t = setTimeout(() => {
        if (this.phase !== 'DAY_DISCUSSION' || !bot.isAlive) return;
        this.sendChat(bot.id, randomDayLine(), 'public');
        const target = pickRandom(this.players.filter((p) => p.isAlive && p.id !== bot.id));
        this.sendEmote(bot.id, randomBotEmote(), target?.id);
      }, delay);
      this.botTimers.push(t);
    }
  }

  private scheduleBotVotes(): void {
    const aliveBots = this.players.filter((p) => p.isBot && p.isAlive);
    const aliveAll = this.players.filter((p) => p.isAlive);

    for (const bot of aliveBots) {
      const delay = 1800 + Math.floor(Math.random() * 6000);
      const t = setTimeout(() => {
        if (this.phase !== 'DAY_VOTE' || !bot.isAlive) return;
        let candidates = aliveAll.filter((p) => p.id !== bot.id);
        if (isWolfRole(bot.role)) {
          const nonWolf = candidates.filter((p) => !isWolfRole(p.role));
          if (nonWolf.length > 0) candidates = nonWolf;
        }
        const cursed = candidates.find((p) => p.isCursedByCrow);
        const target = cursed && Math.random() < 0.55 ? cursed : pickRandom(candidates);
        if (target) this.castDayVote(bot.id, target.id);
      }, delay);
      this.botTimers.push(t);
    }
  }

  private scheduleBotHunterShot(): void {
    const hunter = this.hunterPendingId ? this.getPlayer(this.hunterPendingId) : null;
    if (!hunter || !hunter.isBot) return;
    const t = setTimeout(() => {
      if (this.phase !== 'HUNTER_REVENGE' || this.hunterPendingId !== hunter.id) return;
      const alive = this.players.filter((p) => p.isAlive);
      const target = pickRandom(alive);
      this.finalizeHunterRevenge(target?.id ?? null);
    }, 2200);
    this.botTimers.push(t);
  }

  buildSnapshotFor(viewerPlayerId: string): RoomStateSnapshot {
    const viewer = this.getPlayer(viewerPlayerId);
    const voteTally = this.phase === 'DAY_VOTE' ? this.getVoteTally() : new Map<string, number>();
    const now = Date.now();
    const activeNightRole = this.getActiveNightRole();

    const viewerIsWolf = viewer ? isWolfRole(viewer.role) : false;
    const viewerIsDead = viewer ? !viewer.isAlive : false;
    const viewerIsMedium = viewer ? viewer.role === 'medium' && viewer.isAlive : false;

    const publicPlayers: PlayerPublicState[] = this.players.map((p) => ({
      id: p.id,
      userId: p.userId,
      displayName: p.displayName,
      level: p.level,
      title: p.title,
      skinId: p.skinId,
      petId: p.petId,
      seatIndex: p.seatIndex,
      isHost: p.isHost,
      isReady: p.isReady,
      isAlive: p.isAlive,
      isBot: p.isBot,
      isConnected: p.isConnected,
      isSpeaking: p.isSpeaking,
      headYaw: p.headYaw,
      revealedRole: this.phase === 'GAME_OVER' ? p.role : p.revealedRole,
      isCursedByCrow: p.isCursedByCrow,
      votesAgainst: voteTally.get(p.id) ?? 0,
      votedTargetId: this.phase === 'DAY_VOTE' ? p.votedTargetId : null,
      activeEmote: p.activeEmote && p.activeEmote.expiresAt > now ? p.activeEmote : null,
    }));

    const wolfTeammateIds =
      viewerIsWolf && this.phase !== 'LOBBY'
        ? this.players.filter((p) => isWolfRole(p.role)).map((p) => p.id)
        : [];

    let loverPartnerId: string | null = null;
    let loverPartnerName: string | null = null;
    if (viewer && this.lovers && (this.lovers[0] === viewer.id || this.lovers[1] === viewer.id)) {
      const pid = this.lovers[0] === viewer.id ? this.lovers[1] : this.lovers[0];
      const partner = this.getPlayer(pid);
      if (partner) {
        loverPartnerId = partner.id;
        loverPartnerName = partner.displayName;
      }
    }

    const isMyTurnNow = Boolean(
      viewer &&
        this.phase === 'NIGHT' &&
        activeNightRole &&
        this.doesPlayerMatchTurn(viewer, activeNightRole)
    );

    const wolfConsensusId = this.phase === 'NIGHT' ? this.getCurrentWolfConsensusTarget() : null;
    const wolfVictim = wolfConsensusId ? this.getPlayer(wolfConsensusId) : undefined;
    const isWitchTurnViewing = isMyTurnNow && viewer?.role === 'witch';

    const wolfVotesObj: Record<string, string> = {};
    if (viewerIsWolf && this.phase === 'NIGHT') {
      for (const [wid, tid] of this.night.wolfVotes.entries()) {
        wolfVotesObj[wid] = tid;
      }
    }

    let canActNow = false;
    let actionHint: string | null = null;
    if (viewer) {
      if (isMyTurnNow) {
        canActNow = true;
        actionHint = this.getNightActionHint(viewer);
      } else if (this.phase === 'DAY_VOTE' && viewer.isAlive) {
        canActNow = true;
        actionHint = 'Nhấp trực tiếp vào nhân vật đang ngồi trước mặt để bỏ phiếu treo cổ!';
      } else if (this.phase === 'HUNTER_REVENGE' && this.hunterPendingId === viewer.id) {
        canActNow = true;
        actionHint = 'BẠN LÀ THỢ SĂN! Nhấp vào 1 mục tiêu để bắn phát súng cuối cùng!';
      }
    }

    const privateState: PrivatePlayerState = {
      role: viewer?.role ?? null,
      faction: viewer?.faction ?? null,
      wolfTeammateIds,
      loverPartnerId,
      loverPartnerName,
      seerHistory: viewer?.seerHistory ?? [],
      witchHealUsed: viewer?.witchHealUsed ?? false,
      witchPoisonUsed: viewer?.witchPoisonUsed ?? false,
      witchWolfVictimId: isWitchTurnViewing && !viewer?.witchHealUsed ? wolfVictim?.id ?? null : null,
      witchWolfVictimName: isWitchTurnViewing && !viewer?.witchHealUsed ? wolfVictim?.displayName ?? null : null,
      guardLastTargetId: viewer?.guardLastTargetId ?? null,
      blackWolfConvertUsed: viewer?.blackWolfConvertUsed ?? false,
      mediumInspectUsed: viewer?.mediumInspectUsed ?? false,
      mediumResults: viewer?.mediumResults ?? [],
      nightActionSubmitted: viewer?.nightActionSubmitted ?? false,
      nightActionSummary: viewer?.nightActionSummary ?? null,
      wolfVotes: wolfVotesObj,
      isMyTurnNow,
      canActNow,
      actionHint,
    };

    const visibleMessages = this.messages.filter((m) => {
      if (m.channel === 'public' || m.channel === 'system') return true;
      if (m.channel === 'wolves') return viewerIsWolf || this.phase === 'GAME_OVER';
      if (m.channel === 'ghosts') return viewerIsDead || viewerIsMedium || this.phase === 'GAME_OVER';
      return false;
    });

    return {
      code: this.code,
      settings: {
        ...this.settings,
        password: this.settings.password ? '******' : undefined,
      },
      phase: this.phase,
      dayNumber: this.dayNumber,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      nightTurnOrder: this.nightTurnOrder,
      nightTurnIndex: this.nightTurnIndex,
      activeNightRole,
      activeDeckCounts: this.phase === 'LOBBY' ? this.settings.roleDeck : this.activeDeckCounts,
      players: publicPlayers,
      skipVotePlayerIds: Array.from(this.skipVotePlayerIds),
      hunterPendingId: this.hunterPendingId,
      dawnEvents: this.dawnEvents,
      roundLogs: this.roundLogs,
      winnerFaction: this.winnerFaction,
      winnerTitle: this.winnerTitle,
      winnerSubtitle: this.winnerSubtitle,
      rewards: this.rewards,
      privateState,
      messages: visibleMessages,
    };
  }

  private getNightActionHint(p: InternalPlayer): string {
    switch (p.role) {
      case 'cupid':
        return 'ĐẾN LƯỢT BẠN: Chọn 2 người quanh lửa trại để kết đôi!';
      case 'guard':
        return 'ĐẾN LƯỢT BẠN: Nhấp vào 1 người để che chở đêm nay.';
      case 'seer':
        return p.nightActionSubmitted ? 'Bạn đã soi xong đêm nay.' : 'ĐẾN LƯỢT BẠN: Chọn 1 người để soi vai trò thật.';
      case 'crow':
        return 'ĐẾN LƯỢT BẠN: Chọn 1 người để nguyền +2 phiếu bầu ngày mai.';
      case 'werewolf':
        return 'LƯỢT BẦY SÓI: Thảo luận và chọn 1 nạn nhân để tấn công!';
      case 'black_wolf':
        return 'LƯỢT BẦY SÓI: Chọn nạn nhân (có thể bật Chuyển Hóa 1 lần).';
      case 'witch':
        return 'LƯỢT PHÙ THỦY: Dùng Thuốc Cứu / Thuốc Độc hoặc Bỏ Qua.';
      case 'assassin':
        return 'LƯỢT SÁT THỦ: Chọn 1 mục tiêu để ám sát trong bóng tối.';
      case 'medium':
        return 'LƯỢT NGOẠI CẢM: Chọn 1 linh hồn để triệu hồn xem vai trò thật.';
      default:
        return '';
    }
  }

  broadcast(): void {
    this.onBroadcast(this);
  }
}
