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
  type PlayerPublicState,
  type PrivatePlayerState,
  type RoleId,
  type RoomSettings,
  type RoomStateSnapshot,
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
  // Private tracking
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
  wolfVotes: Map<string, string>; // wolfId -> targetId
  blackWolfConvert: boolean;
  witchHeal: boolean;
  witchPoisonTargetId: string | null;
  assassinTargetId: string | null;
  mediumTargetId: string | null;
}

export class GameRoom {
  readonly code: string;
  settings: RoomSettings;
  phase: GamePhase = 'LOBBY';
  dayNumber = 0;
  phaseEndsAt: number | null = null;
  players: InternalPlayer[] = [];
  messages: ChatMessage[] = [];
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
    this.addSystemMessage(`${player.displayName} đã bước tới bên đống lửa.`);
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

  handleDisconnect(socketId: string): void {
    const player = this.getPlayerBySocketId(socketId);
    if (!player) return;

    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') {
      this.removePlayer(player.id, false);
    } else {
      player.isConnected = false;
      player.socketId = null;
      this.addSystemMessage(`${player.displayName} tạm mất kết nối (có thể quay lại giữ nguyên vai trò).`);
      this.broadcast();

      // If all humans left permanently, clean up after a delay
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

    if (kicked) {
      this.addSystemMessage(`${removed.displayName} đã bị Chủ Phòng mời ra ngoài.`);
    } else {
      this.addSystemMessage(`${removed.displayName} đã rời khỏi phòng.`);
    }

    const humans = this.players.filter((p) => !p.isBot);
    if (humans.length === 0) {
      this.destroy();
      this.onRoomEmpty(this.code);
      return;
    }

    if (removed.isHost) {
      humans[0].isHost = true;
      humans[0].isReady = true;
      this.addSystemMessage(`${humans[0].displayName} đã trở thành Chủ Phòng mới.`);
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

    const nextMax = partial.maxPlayers !== undefined ? Math.max(4, Math.min(16, Number(partial.maxPlayers))) : this.settings.maxPlayers;
    if (nextMax < this.players.length) {
      return { ok: false, error: `Hiện đang có ${this.players.length} người trong phòng.` };
    }

    this.settings = {
      ...this.settings,
      ...partial,
      maxPlayers: nextMax,
      name: partial.name ? partial.name.trim().slice(0, 32) : this.settings.name,
      nightDuration: partial.nightDuration !== undefined ? Math.max(15, Math.min(90, Number(partial.nightDuration))) : this.settings.nightDuration,
      dayDuration: partial.dayDuration !== undefined ? Math.max(20, Math.min(240, Number(partial.dayDuration))) : this.settings.dayDuration,
      voteDuration: partial.voteDuration !== undefined ? Math.max(15, Math.min(90, Number(partial.voteDuration))) : this.settings.voteDuration,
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
    this.addSystemMessage(`${target.displayName} đã được trao quyền Chủ Phòng.`);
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
      return { ok: false, error: 'Cần tối thiểu 4 người chơi (hoặc nhấn Thêm Bot để thử ngay!).' };
    }

    const unreadyHumans = this.players.filter((p) => !p.isBot && !p.isHost && !p.isReady);
    if (unreadyHumans.length > 0) {
      return { ok: false, error: `Còn ${unreadyHumans.length} người chơi chưa nhấn Sẵn Sàng.` };
    }

    // Build exact role array matching player count
    const deck = this.settings.autoBalance
      ? buildBalancedRoleDeck(this.players.length, 'balanced')
      : { ...this.settings.roleDeck };

    const rolePool: RoleId[] = [];
    for (const [roleKey, qty] of Object.entries(deck) as Array<[RoleId, number]>) {
      for (let i = 0; i < Math.max(0, qty); i++) {
        rolePool.push(roleKey);
      }
    }

    // Ensure at least 1 wolf
    if (!rolePool.some((r) => isWolfRole(r))) {
      rolePool.unshift('werewolf');
    }
    // Adjust to exact player count
    while (rolePool.length < this.players.length) {
      rolePool.push('villager');
    }
    while (rolePool.length > this.players.length) {
      const vilIdx = rolePool.indexOf('villager');
      if (vilIdx !== -1) {
        rolePool.splice(vilIdx, 1);
      } else {
        rolePool.pop();
      }
    }

    // Fisher-Yates shuffle
    for (let i = rolePool.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [rolePool[i], rolePool[j]] = [rolePool[j], rolePool[i]];
    }

    // Reset all player states
    this.clearTimers();
    this.dayNumber = 0;
    this.lovers = null;
    this.hunterPendingId = null;
    this.dawnEvents = [];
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

    this.addSystemMessage(`🌙 Trận chiến Huyết Nguyệt bắt đầu với ${this.players.length} người chơi! Hãy xem lá bài bí mật của bạn.`);
    this.enterPhase('ROLE_REVEAL', 7);
    return { ok: true };
  }

  returnToLobby(requesterId: string): void {
    const req = this.getPlayer(requesterId);
    if (!req || !req.isHost) return;
    if (this.phase !== 'GAME_OVER') return;
    this.clearTimers();
    this.phase = 'LOBBY';
    this.phaseEndsAt = null;
    this.dayNumber = 0;
    this.dawnEvents = [];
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
    this.addSystemMessage('Chủ phòng đã mở lại phòng chờ cho ván mới.');
    this.broadcast();
  }

  private enterPhase(nextPhase: GamePhase, durationSec: number): void {
    this.clearTimers();
    this.phase = nextPhase;
    this.phaseEndsAt = durationSec > 0 ? Date.now() + durationSec * 1000 : null;

    if (nextPhase === 'ROLE_REVEAL') {
      this.broadcast();
      this.phaseTimer = setTimeout(() => this.startNight(), durationSec * 1000);
      return;
    }

    if (nextPhase === 'NIGHT') {
      this.broadcast();
      this.scheduleBotNightActions();
      this.phaseTimer = setTimeout(() => this.resolveNight(), durationSec * 1000);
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

  private startNight(): void {
    this.dayNumber += 1;
    this.night = this.createEmptyNight();
    this.dawnEvents = [];
    this.skipVotePlayerIds.clear();

    for (const p of this.players) {
      p.votedTargetId = null;
      p.isCursedByCrow = false;
      p.nightActionSubmitted = false;
      p.nightActionSummary = null;
    }

    this.addSystemMessage(`🌑 Đêm thứ ${this.dayNumber} buông xuống. Cả ngôi làng chìm vào giấc ngủ...`);
    this.enterPhase('NIGHT', this.settings.nightDuration);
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

  private checkEarlyNightComplete(): void {
    if (this.phase !== 'NIGHT') return;
    const pendingHumans = this.players.filter((p) => {
      if (p.isBot || !p.isAlive || !p.isConnected) return false;
      return this.playerHasNightActionNow(p) && !p.nightActionSubmitted;
    });
    if (pendingHumans.length === 0 && this.phaseEndsAt && this.phaseEndsAt - Date.now() > 3500) {
      if (this.phaseTimer) clearTimeout(this.phaseTimer);
      this.phaseEndsAt = Date.now() + 3000;
      this.phaseTimer = setTimeout(() => this.resolveNight(), 3000);
      this.broadcast();
    }
  }

  private playerHasNightActionNow(p: InternalPlayer): boolean {
    if (!p.isAlive || !p.role) return false;
    switch (p.role) {
      case 'cupid':
        return this.dayNumber === 1 && !this.lovers;
      case 'guard':
      case 'seer':
      case 'crow':
      case 'werewolf':
      case 'black_wolf':
      case 'assassin':
        return true;
      case 'witch':
        return !p.witchHealUsed || !p.witchPoisonUsed;
      case 'medium':
        return !p.mediumInspectUsed && this.players.some((pl) => !pl.isAlive);
      default:
        return false;
    }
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
      this.checkEarlyNightComplete();
      return { ok: true };
    }

    if (p.role === 'guard') {
      if (!target || !target.isAlive) return { ok: false, error: 'Mục tiêu không hợp lệ.' };
      if (p.guardLastTargetId && target.id === p.guardLastTargetId) {
        return { ok: false, error: 'Không thể bảo vệ cùng một người 2 đêm liên tiếp.' };
      }
      this.night.guardTargetId = target.id;
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Đang dựng khiên bảo vệ ${target.displayName}.`;
      this.broadcast();
      this.checkEarlyNightComplete();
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
      this.checkEarlyNightComplete();
      return { ok: true };
    }

    if (p.role === 'crow') {
      if (!target || !target.isAlive || target.id === p.id) {
        return { ok: false, error: 'Hãy chọn người chơi khác còn sống.' };
      }
      this.night.crowTargetId = target.id;
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Đã gửi lá thư quạ đen nguyền ${target.displayName} (+2 phiếu).`;
      this.broadcast();
      this.checkEarlyNightComplete();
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
          ? 'Đã bật Nguyền Chuyển Hóa: nạn nhân bị cắn đêm nay sẽ hóa thành Ma Sói!'
          : 'Đã tắt Nguyền Chuyển Hóa.';
        this.broadcast();
        this.checkEarlyNightComplete();
        return { ok: true };
      }

      if (!target || !target.isAlive || isWolfRole(target.role)) {
        return { ok: false, error: 'Hãy chọn một nạn nhân không thuộc bầy Sói.' };
      }
      this.night.wolfVotes.set(p.id, target.id);
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Đang chọn cắn ${target.displayName}.`;
      this.broadcast();
      this.checkEarlyNightComplete();
      return { ok: true };
    }

    if (p.role === 'witch') {
      if (payload.actionType === 'witch_heal') {
        if (p.witchHealUsed) return { ok: false, error: 'Bạn đã dùng hết Thuốc Cứu.' };
        this.night.witchHeal = true;
        p.nightActionSubmitted = true;
        p.nightActionSummary = 'Đã chuẩn bị bình Thuốc Cứu bảo vệ nạn nhân của bầy Sói đêm nay.';
        this.broadcast();
        this.checkEarlyNightComplete();
        return { ok: true };
      }
      if (payload.actionType === 'witch_poison') {
        if (p.witchPoisonUsed) return { ok: false, error: 'Bạn đã dùng hết Thuốc Độc.' };
        if (!target || !target.isAlive || target.id === p.id) {
          return { ok: false, error: 'Hãy chọn mục tiêu còn sống khác.' };
        }
        this.night.witchPoisonTargetId = target.id;
        p.nightActionSubmitted = true;
        p.nightActionSummary = `Đã ném bình Thuốc Độc vào ${target.displayName}.`;
        this.broadcast();
        this.checkEarlyNightComplete();
        return { ok: true };
      }
      if (payload.actionType === 'skip') {
        p.nightActionSubmitted = true;
        p.nightActionSummary = 'Quyết định giữ lại bình thuốc trong đêm nay.';
        this.broadcast();
        this.checkEarlyNightComplete();
        return { ok: true };
      }
    }

    if (p.role === 'assassin') {
      if (payload.actionType === 'skip') {
        p.nightActionSubmitted = true;
        p.nightActionSummary = 'Ẩn mình trong bóng tối, không ra tay đêm nay.';
        this.broadcast();
        this.checkEarlyNightComplete();
        return { ok: true };
      }
      if (!target || !target.isAlive || target.id === p.id) {
        return { ok: false, error: 'Hãy chọn mục tiêu ám sát hợp lệ.' };
      }
      this.night.assassinTargetId = target.id;
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Đang nhắm phi tiêu độc vào ${target.displayName}.`;
      this.broadcast();
      this.checkEarlyNightComplete();
      return { ok: true };
    }

    if (p.role === 'medium') {
      if (payload.actionType === 'skip') {
        p.nightActionSubmitted = true;
        p.nightActionSummary = 'Lắng nghe linh hồn trong im lặng.';
        this.broadcast();
        this.checkEarlyNightComplete();
        return { ok: true };
      }
      if (p.mediumInspectUsed) return { ok: false, error: 'Bạn đã dùng kỹ năng Triệu Hồn rồi.' };
      if (!target || target.isAlive || !target.role) {
        return { ok: false, error: 'Hãy chọn một người chơi đã khuất để triệu hồn.' };
      }
      this.night.mediumTargetId = target.id;
      p.mediumInspectUsed = true;
      p.mediumResults.push({ targetName: target.displayName, role: target.role });
      p.nightActionSubmitted = true;
      p.nightActionSummary = `Linh hồn ${target.displayName} tiết lộ vai trò thật: ${ROLES[target.role].name}!`;
      this.broadcast();
      this.checkEarlyNightComplete();
      return { ok: true };
    }

    return { ok: false, error: 'Hành động không hợp lệ.' };
  }

  private resolveNight(): void {
    const events: DawnEvent[] = [];
    const deaths = new Map<string, string>(); // playerId -> reason

    // Record guard last target
    const guardPlayer = this.players.find((p) => p.isAlive && p.role === 'guard');
    if (guardPlayer) {
      guardPlayer.guardLastTargetId = this.night.guardTargetId;
    }

    // Consume Witch potions if used
    const witchPlayer = this.players.find((p) => p.isAlive && p.role === 'witch');
    if (witchPlayer && this.night.witchHeal) {
      witchPlayer.witchHealUsed = true;
    }
    if (witchPlayer && this.night.witchPoisonTargetId) {
      witchPlayer.witchPoisonUsed = true;
    }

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
          events.push({
            type: 'converted',
            message: 'Một luồng hắc khí lạnh lẽo lướt qua ngôi làng... Không có ai thiệt mạng bởi nanh sói đêm qua.',
          });
        }
      } else if (wolfTarget.role === 'assassin') {
        events.push({
          type: 'assassin_blocked',
          message: 'Tiếng kim loại va chạm vang lên trong bóng tối! Nanh vuốt Ma Sói đã bị Sát Thủ hóa giải.',
        });
      } else if (!protectedByGuard && !savedByWitch) {
        deaths.set(wolfTarget.id, 'bị bầy Ma Sói tấn công');
      }
    }

    // 2. Assassin kill
    if (this.night.assassinTargetId) {
      const target = this.getPlayer(this.night.assassinTargetId);
      if (target && target.isAlive && this.night.guardTargetId !== target.id) {
        deaths.set(target.id, 'bị ám sát bởi phi tiêu bóng đêm');
      }
    }

    // 3. Witch poison (pierces guard)
    if (this.night.witchPoisonTargetId) {
      const target = this.getPlayer(this.night.witchPoisonTargetId);
      if (target && target.isAlive) {
        deaths.set(target.id, 'trúng kịch độc bí ẩn của Phù Thủy');
      }
    }

    // Apply Crow curse
    if (this.night.crowTargetId) {
      const cursed = this.getPlayer(this.night.crowTargetId);
      if (cursed && cursed.isAlive && !deaths.has(cursed.id)) {
        cursed.isCursedByCrow = true;
        events.push({
          type: 'crow_curse',
          message: `🪶 Quạ Đen đã để lại lời nguyền trước cửa nhà ${cursed.displayName} (+2 phiếu bầu hôm nay)!`,
          playerId: cursed.id,
        });
      }
    }

    // Apply all deaths + lover heartbreak cascade
    const finalDeadIds = new Set<string>();
    const processDeath = (pid: string, reason: string, eventType: DawnEvent['type'] = 'death') => {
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
        type: eventType,
        message: `☠️ ${victim.displayName}${roleText} đã ${reason}.`,
        playerId: victim.id,
        roleId: this.settings.revealRoleOnDeath ? victim.role : null,
      });

      if (victim.role === 'hunter') {
        this.hunterPendingId = victim.id;
      }

      // Lover cascade
      if (this.lovers && (this.lovers[0] === pid || this.lovers[1] === pid)) {
        const partnerId = this.lovers[0] === pid ? this.lovers[1] : this.lovers[0];
        const partner = this.getPlayer(partnerId);
        if (partner && partner.isAlive) {
          processDeath(partner.id, `chết theo người tình ${victim.displayName} vì tan nát con tim`, 'lover_death');
        }
      }
    };

    for (const [pid, reason] of deaths.entries()) {
      processDeath(pid, reason);
    }

    if (finalDeadIds.size === 0) {
      events.unshift({
        type: 'peaceful',
        message: '🌅 Bình minh ló rạng! Đêm qua là một đêm bình yên, không có ai thiệt mạng.',
      });
    }

    this.dawnEvents = events;
    for (const ev of events) {
      this.addSystemMessage(ev.message);
    }

    // Check immediate victory unless Hunter has a pending revenge shot
    if (!this.hunterPendingId) {
      const winner = this.checkWinCondition();
      if (winner) {
        void this.finishGame(winner);
        return;
      }
    }

    this.enterPhase('DAWN_REPORT', 7);
  }

  private startDayDiscussion(): void {
    this.skipVotePlayerIds.clear();
    this.addSystemMessage(`☀️ Ngày thứ ${this.dayNumber}: Hãy thảo luận, phản biện và tìm ra kẻ giấu mặt!`);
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
      this.addSystemMessage('Đa số dân làng đồng ý bỏ qua thảo luận — chuyển thẳng sang Bỏ Phiếu!');
      this.startDayVote();
      return;
    }

    this.broadcast();
  }

  private startDayVote(): void {
    for (const p of this.players) {
      p.votedTargetId = null;
    }
    this.addSystemMessage(`⚖️ Phiên bỏ phiếu Ngày ${this.dayNumber} bắt đầu! Chọn người bạn nghi ngờ nhất quanh đống lửa.`);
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

    // Speed up if all alive players voted
    const alive = this.players.filter((p) => p.isAlive && (p.isBot || p.isConnected));
    if (alive.every((p) => p.votedTargetId !== null) && this.phaseEndsAt && this.phaseEndsAt - Date.now() > 4000) {
      if (this.phaseTimer) clearTimeout(this.phaseTimer);
      this.phaseEndsAt = Date.now() + 3500;
      this.phaseTimer = setTimeout(() => this.resolveDayVote(), 3500);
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
      this.addSystemMessage('⚖️ Phiếu bầu hòa hoặc không đủ phiếu — hôm nay không có ai bị treo cổ.');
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
    this.addSystemMessage(`🔥 Cả làng đã bỏ phiếu loại ${victim.displayName}${roleLabel} với ${topCount} phiếu!`);

    // Check Angel Day 1 instant victory!
    if (victim.role === 'angel' && this.dayNumber === 1) {
      void this.finishGame({
        faction: 'solo',
        winnerPlayerIds: [victim.id],
        title: 'THIÊN THẦN LẠC LỐI CHIẾN THẮNG!',
        subtitle: `${victim.displayName} đã đánh lừa cả ngôi làng treo cổ mình ngay Ngày 1!`,
      });
      return;
    }

    // Lover heartbreak cascade
    if (this.lovers && (this.lovers[0] === victim.id || this.lovers[1] === victim.id)) {
      const partnerId = this.lovers[0] === victim.id ? this.lovers[1] : this.lovers[0];
      const partner = this.getPlayer(partnerId);
      if (partner && partner.isAlive) {
        partner.isAlive = false;
        if (this.settings.revealRoleOnDeath && partner.role) {
          partner.revealedRole = partner.role;
        }
        this.addSystemMessage(`💔 ${partner.displayName} không chịu nổi nỗi đau mất người yêu và đã ra đi cùng ${victim.displayName}.`);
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
        this.addSystemMessage(`🔫 Trước khi gục ngã, Thợ Săn ${hunter.displayName} đã bắn hạ ${target.displayName}${roleLabel}!`);

        if (this.lovers && (this.lovers[0] === target.id || this.lovers[1] === target.id)) {
          const partnerId = this.lovers[0] === target.id ? this.lovers[1] : this.lovers[0];
          const partner = this.getPlayer(partnerId);
          if (partner && partner.isAlive) {
            partner.isAlive = false;
            if (this.settings.revealRoleOnDeath && partner.role) {
              partner.revealedRole = partner.role;
            }
            this.addSystemMessage(`💔 ${partner.displayName} chết theo người tình ${target.displayName}.`);
          }
        }
      }
    } else if (hunter) {
      this.addSystemMessage(`🔫 Thợ Săn ${hunter.displayName} đã chọn không nổ súng.`);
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
    // Convert surviving Angel after Day 1 into regular Villager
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

    // 1. Cross-faction lovers victory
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

    // 2. Assassin solo victory
    if (assassinAlive && (alive.length === 1 || (alive.length === 2 && !alive.some((p) => p.role === 'hunter')))) {
      return {
        faction: 'solo',
        winnerPlayerIds: [assassinAlive.id],
        title: 'SÁT THỦ BÓNG ĐÊM CHIẾN THẮNG!',
        subtitle: `${assassinAlive.displayName} đã hạ gục toàn bộ ngôi làng và bầy Sói trong bóng tối!`,
      };
    }

    // 3. Village victory
    if (wolvesAlive.length === 0 && !assassinAlive) {
      const villageWinners = this.players
        .filter((p) => p.faction === 'village')
        .map((p) => p.id);
      return {
        faction: 'village',
        winnerPlayerIds: villageWinners,
        title: 'PHE DÂN LÀNG CHIẾN THẮNG!',
        subtitle: 'Bình minh trở lại trên Làng Sương Mù. Toàn bộ hiểm họa đã bị tiêu diệt!',
      };
    }

    // 4. Werewolf victory
    if (wolvesAlive.length > 0 && !assassinAlive && wolvesAlive.length >= nonWolvesAlive.length) {
      const wolfWinners = this.players
        .filter((p) => p.faction === 'werewolf')
        .map((p) => p.id);
      return {
        faction: 'werewolf',
        winnerPlayerIds: wolfWinners,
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
    this.phaseEndsAt = null;
    this.winnerFaction = winner.faction;
    this.winnerTitle = winner.title;
    this.winnerSubtitle = winner.subtitle;

    const winnerSet = new Set(winner.winnerPlayerIds);
    const isSoloWin = winner.faction === 'solo' || winner.faction === 'lovers';
    const durationSec = Math.max(1, Math.round((Date.now() - this.matchStartedAt) / 1000));

    // Reveal all roles at end of game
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
      if (dbRes) {
        p.level = dbRes.newLevel;
      }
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

    this.addSystemMessage(`🏆 ${winner.title} ${winner.subtitle}`);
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
      if (isWolfRole(p.role)) {
        channel = 'wolves';
      } else {
        return { ok: false, error: 'Ban đêm dân làng phải giữ im lặng!' };
      }
    } else {
      if (channel === 'wolves' && !isWolfRole(p.role)) {
        channel = 'public';
      }
      if (channel === 'ghosts') {
        channel = 'public';
      }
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

  // --- Bot AI automation ---
  private scheduleBotNightActions(): void {
    const bots = this.players.filter((p) => p.isBot && p.isAlive);
    const alive = this.players.filter((p) => p.isAlive);
    const nonWolves = alive.filter((p) => !isWolfRole(p.role));

    // Shared wolf target for bots so they coordinate
    const sharedWolfTarget = pickRandom(nonWolves);

    for (const bot of bots) {
      const delay = 1400 + Math.floor(Math.random() * 4500);
      const timer = setTimeout(() => {
        if (this.phase !== 'NIGHT' || !bot.isAlive) return;
        const others = alive.filter((p) => p.id !== bot.id);

        if (bot.role === 'cupid' && this.dayNumber === 1 && !this.lovers && alive.length >= 2) {
          const p1 = pickRandom(alive);
          const p2 = pickRandom(alive.filter((x) => x.id !== p1?.id));
          if (p1 && p2) {
            this.submitNightAction(bot.id, { actionType: 'cupid', targetId: p1.id, secondTargetId: p2.id });
          }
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
            if (bot.role === 'black_wolf' && !bot.blackWolfConvertUsed && this.dayNumber >= 2 && Math.random() < 0.35) {
              this.submitNightAction(bot.id, { actionType: 'black_wolf_convert', targetId: target.id });
            }
            if (Math.random() < 0.3) {
              this.sendChat(bot.id, randomWolfLine(), 'wolves');
            }
          }
        } else if (bot.role === 'witch') {
          if (!bot.witchHealUsed && this.dayNumber >= 1 && Math.random() < 0.45) {
            this.submitNightAction(bot.id, { actionType: 'witch_heal' });
          } else if (!bot.witchPoisonUsed && this.dayNumber >= 2 && Math.random() < 0.4) {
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
      const delay = 1800 + Math.floor(Math.random() * 6500);
      const t = setTimeout(() => {
        if (this.phase !== 'DAY_VOTE' || !bot.isAlive) return;
        let candidates = aliveAll.filter((p) => p.id !== bot.id);
        if (isWolfRole(bot.role)) {
          const nonWolf = candidates.filter((p) => !isWolfRole(p.role));
          if (nonWolf.length > 0) candidates = nonWolf;
        }
        // Prefer crow-cursed or players already receiving votes sometimes
        const cursed = candidates.find((p) => p.isCursedByCrow);
        const target = cursed && Math.random() < 0.55 ? cursed : pickRandom(candidates);
        if (target) {
          this.castDayVote(bot.id, target.id);
        }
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

  // --- Per-player sanitized state builder (anti-cheat: never leaks secret roles!) ---
  buildSnapshotFor(viewerPlayerId: string): RoomStateSnapshot {
    const viewer = this.getPlayer(viewerPlayerId);
    const voteTally = this.phase === 'DAY_VOTE' ? this.getVoteTally() : new Map<string, number>();
    const now = Date.now();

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
      revealedRole: this.phase === 'GAME_OVER' ? p.role : p.revealedRole,
      isCursedByCrow: p.isCursedByCrow,
      votesAgainst: voteTally.get(p.id) ?? 0,
      votedTargetId: this.phase === 'DAY_VOTE' ? p.votedTargetId : null,
      activeEmote: p.activeEmote && p.activeEmote.expiresAt > now ? p.activeEmote : null,
    }));

    // Build PrivatePlayerState strictly for `viewer`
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

    const wolfConsensusId = this.phase === 'NIGHT' ? this.getCurrentWolfConsensusTarget() : null;
    const wolfVictim = wolfConsensusId ? this.getPlayer(wolfConsensusId) : undefined;
    const isWitchViewing = viewer?.role === 'witch' && viewer.isAlive && this.phase === 'NIGHT';

    const wolfVotesObj: Record<string, string> = {};
    if (viewerIsWolf && this.phase === 'NIGHT') {
      for (const [wid, tid] of this.night.wolfVotes.entries()) {
        wolfVotesObj[wid] = tid;
      }
    }

    let canActNow = false;
    let actionHint: string | null = null;
    if (viewer) {
      if (this.phase === 'NIGHT' && viewer.isAlive && this.playerHasNightActionNow(viewer)) {
        canActNow = true;
        actionHint = this.getNightActionHint(viewer);
      } else if (this.phase === 'DAY_VOTE' && viewer.isAlive) {
        canActNow = true;
        actionHint = 'Chọn 1 người chơi quanh đống lửa hoặc trong danh sách để bỏ phiếu treo cổ!';
      } else if (this.phase === 'HUNTER_REVENGE' && this.hunterPendingId === viewer.id) {
        canActNow = true;
        actionHint = 'BẠN LÀ THỢ SĂN! Hãy chọn 1 mục tiêu để bắn hạ trước khi gục ngã!';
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
      witchWolfVictimId: isWitchViewing && !viewer?.witchHealUsed ? wolfVictim?.id ?? null : null,
      witchWolfVictimName: isWitchViewing && !viewer?.witchHealUsed ? wolfVictim?.displayName ?? null : null,
      guardLastTargetId: viewer?.guardLastTargetId ?? null,
      blackWolfConvertUsed: viewer?.blackWolfConvertUsed ?? false,
      mediumInspectUsed: viewer?.mediumInspectUsed ?? false,
      mediumResults: viewer?.mediumResults ?? [],
      nightActionSubmitted: viewer?.nightActionSubmitted ?? false,
      nightActionSummary: viewer?.nightActionSummary ?? null,
      wolfVotes: wolfVotesObj,
      canActNow,
      actionHint,
    };

    // Filter chat channels strictly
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
      phaseEndsAt: this.phaseEndsAt,
      players: publicPlayers,
      skipVotePlayerIds: Array.from(this.skipVotePlayerIds),
      hunterPendingId: this.hunterPendingId,
      dawnEvents: this.dawnEvents,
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
        return 'Chọn 2 người chơi để kết thành Cặp Đôi định mệnh.';
      case 'guard':
        return 'Chọn 1 người để dựng khiên bảo vệ đêm nay (không lặp lại đêm trước).';
      case 'seer':
        return p.nightActionSubmitted ? 'Bạn đã hoàn thành lượt soi đêm nay.' : 'Chọn 1 người chơi để soi ra vai trò thật.';
      case 'crow':
        return 'Chọn 1 kẻ tình nghi để nguyền +2 phiếu bầu cho ngày mai.';
      case 'werewolf':
        return 'Thảo luận Kênh Sói và chọn 1 nạn nhân để cắn đêm nay.';
      case 'black_wolf':
        return 'Chọn nạn nhân cùng bầy Sói (có thể bật Chuyển Hóa 1 lần duy nhất).';
      case 'witch':
        return 'Sử dụng Thuốc Cứu / Thuốc Độc hoặc nhấn Bỏ Qua.';
      case 'assassin':
        return 'Chọn 1 mục tiêu để tung phi tiêu ám sát trong màn đêm.';
      case 'medium':
        return 'Chọn 1 linh hồn đã khuất để triệu hồn giải mã vai trò thật (1 lần/ván).';
      default:
        return '';
    }
  }

  broadcast(): void {
    this.onBroadcast(this);
  }
}
