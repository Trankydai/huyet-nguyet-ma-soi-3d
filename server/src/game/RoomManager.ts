import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  buildBalancedRoleDeck,
  type ChatChannel,
  type EmoteType,
  type MapId,
  type RoomListItem,
  type RoomSettings,
} from '@werewolf/shared';
import { verifyToken } from '../auth.js';
import { db } from '../db/index.js';
import { GameRoom } from './GameEngine.js';

interface SocketSession {
  userId: string;
  roomCode: string | null;
  playerId: string | null;
}

export class RoomManager {
  private io: Server;
  private rooms = new Map<string, GameRoom>();
  private sessions = new Map<string, SocketSession>();

  constructor(io: Server) {
    this.io = io;
    this.setupSocketHandlers();
  }

  getRoomList(): RoomListItem[] {
    const list: RoomListItem[] = [];
    for (const room of this.rooms.values()) {
      const host = room.players.find((p) => p.isHost) ?? room.players[0];
      list.push({
        code: room.code,
        name: room.settings.name,
        hostName: host?.displayName ?? 'Ẩn danh',
        mapId: room.settings.mapId,
        playerCount: room.players.length,
        maxPlayers: room.settings.maxPlayers,
        phase: room.phase,
        isPrivate: room.settings.isPrivate,
      });
    }
    return list.sort((a, b) => (a.phase === 'LOBBY' ? -1 : 1) - (b.phase === 'LOBBY' ? -1 : 1));
  }

  broadcastRoomList(): void {
    this.io.emit('rooms:list', this.getRoomList());
  }

  async notifyProfileUpdated(userId: string): Promise<void> {
    const profile = await db.getUserProfile(userId);
    if (!profile) return;
    for (const room of this.rooms.values()) {
      room.syncUserCosmetics(userId, {
        displayName: profile.displayName,
        skinId: profile.equippedSkin,
        petId: profile.equippedPet,
        title: profile.equippedTitle,
        level: profile.level,
      });
    }
  }

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let tries = 0; tries < 20; tries++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += chars[crypto.randomInt(0, chars.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private broadcastRoomState(room: GameRoom): void {
    for (const player of room.players) {
      if (player.socketId && !player.isBot) {
        const snap = room.buildSnapshotFor(player.id);
        this.io.to(player.socketId).emit('room:state', snap);
      }
    }
    this.broadcastRoomList();
  }

  private setupSocketHandlers(): void {
    this.io.use(async (socket, next) => {
      const token = socket.handshake.auth?.token as string | undefined;
      const payload = verifyToken(token);
      if (!payload) {
        next(new Error('AUTH_REQUIRED'));
        return;
      }
      const user = await db.findUserById(payload.userId);
      if (!user) {
        next(new Error('USER_NOT_FOUND'));
        return;
      }
      this.sessions.set(socket.id, {
        userId: user.id,
        roomCode: null,
        playerId: null,
      });
      next();
    });

    this.io.on('connection', (socket: Socket) => {
      socket.emit('rooms:list', this.getRoomList());

      socket.on('rooms:get', () => {
        socket.emit('rooms:list', this.getRoomList());
      });

      socket.on(
        'room:create',
        async (
          payload: {
            name?: string;
            isPrivate?: boolean;
            password?: string;
            maxPlayers?: number;
            mapId?: MapId;
          },
          cb?: (res: { ok: boolean; code?: string; error?: string }) => void
        ) => {
          const session = this.sessions.get(socket.id);
          if (!session) {
            cb?.({ ok: false, error: 'Chưa xác thực.' });
            return;
          }

          this.leaveCurrentRoom(socket);

          const profile = await db.getUserProfile(session.userId);
          if (!profile) {
            cb?.({ ok: false, error: 'Không tải được hồ sơ.' });
            return;
          }

          const code = this.generateRoomCode();
          const maxPlayers = Math.max(4, Math.min(16, Number(payload?.maxPlayers ?? 16)));
          const settings: RoomSettings = {
            name: (payload?.name?.trim() || `Lửa Trại của ${profile.displayName}`).slice(0, 32),
            isPrivate: Boolean(payload?.isPrivate),
            password: payload?.password?.trim() || undefined,
            maxPlayers,
            mapId: (['village', 'forest', 'cavern'].includes(payload?.mapId ?? '') ? payload.mapId : 'village') as MapId,
            turnDuration: 12,
            dayDuration: 90,
            voteDuration: 30,
            revealRoleOnDeath: true,
            roleDeck: buildBalancedRoleDeck(Math.min(maxPlayers, 8), 'balanced'),
            autoBalance: true,
          };

          const room = new GameRoom(
            code,
            settings,
            (r) => this.broadcastRoomState(r),
            (emptyCode) => {
              this.rooms.delete(emptyCode);
              this.broadcastRoomList();
            }
          );

          this.rooms.set(code, room);

          const joined = room.addOrReconnectPlayer({
            socketId: socket.id,
            userId: profile.id,
            displayName: profile.displayName,
            level: profile.level,
            title: profile.equippedTitle,
            skinId: profile.equippedSkin,
            petId: profile.equippedPet,
          });

          if (!joined.ok) {
            this.rooms.delete(code);
            cb?.({ ok: false, error: joined.error });
            return;
          }

          session.roomCode = code;
          session.playerId = joined.player.id;
          void socket.join(code);
          cb?.({ ok: true, code });
        }
      );

      socket.on(
        'room:join',
        async (
          payload: { code: string; password?: string },
          cb?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const session = this.sessions.get(socket.id);
          if (!session) {
            cb?.({ ok: false, error: 'Chưa xác thực.' });
            return;
          }

          const code = String(payload?.code ?? '').trim().toUpperCase();
          const room = this.rooms.get(code);
          if (!room) {
            cb?.({ ok: false, error: `Không tìm thấy phòng có mã ${code}.` });
            return;
          }

          const existingPlayer = room.getPlayerByUserId(session.userId);
          if (!existingPlayer && room.settings.password && room.settings.password !== (payload?.password ?? '').trim()) {
            cb?.({ ok: false, error: 'Mật khẩu phòng không chính xác.' });
            return;
          }

          if (session.roomCode && session.roomCode !== code) {
            this.leaveCurrentRoom(socket);
          }

          const profile = await db.getUserProfile(session.userId);
          if (!profile) {
            cb?.({ ok: false, error: 'Không tải được hồ sơ.' });
            return;
          }

          const joined = room.addOrReconnectPlayer({
            socketId: socket.id,
            userId: profile.id,
            displayName: profile.displayName,
            level: profile.level,
            title: profile.equippedTitle,
            skinId: profile.equippedSkin,
            petId: profile.equippedPet,
          });

          if (!joined.ok) {
            cb?.({ ok: false, error: joined.error });
            return;
          }

          session.roomCode = code;
          session.playerId = joined.player.id;
          void socket.join(code);
          cb?.({ ok: true });
        }
      );

      socket.on('room:leave', () => {
        this.leaveCurrentRoom(socket);
        socket.emit('room:left');
      });

      socket.on('room:ready', () => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        ctx.room.toggleReady(ctx.playerId);
      });

      socket.on('room:settings', (partial: Partial<RoomSettings>, cb?: (res: { ok: boolean; error?: string }) => void) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) {
          cb?.({ ok: false, error: 'Chưa ở trong phòng.' });
          return;
        }
        const res = ctx.room.updateSettings(ctx.playerId, partial);
        cb?.(res);
      });

      socket.on('room:preset', (preset: 'balanced' | 'classic' | 'chaos') => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        ctx.room.applyRolePreset(ctx.playerId, preset);
      });

      socket.on('room:bot_add', (cb?: (res: { ok: boolean; error?: string }) => void) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        const res = ctx.room.addBot(ctx.playerId);
        cb?.(res);
      });

      socket.on('room:bot_fill', (targetCount?: number, cb?: (res: { ok: boolean; error?: string }) => void) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        const res = ctx.room.fillWithBots(ctx.playerId, targetCount);
        cb?.(res);
      });

      socket.on('room:bot_clear', () => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        ctx.room.removeBots(ctx.playerId);
      });

      socket.on('room:kick', (targetPlayerId: string) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        const kickedSocketId = ctx.room.kickPlayer(ctx.playerId, targetPlayerId);
        if (kickedSocketId) {
          const kickedSession = this.sessions.get(kickedSocketId);
          if (kickedSession) {
            kickedSession.roomCode = null;
            kickedSession.playerId = null;
          }
          this.io.to(kickedSocketId).emit('room:kicked', 'Bạn đã bị Chủ Phòng mời ra khỏi phòng.');
        }
      });

      socket.on('room:transfer_host', (targetPlayerId: string) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        ctx.room.transferHost(ctx.playerId, targetPlayerId);
      });

      socket.on('game:start', (cb?: (res: { ok: boolean; error?: string }) => void) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) {
          cb?.({ ok: false, error: 'Chưa ở trong phòng.' });
          return;
        }
        const res = ctx.room.startGame(ctx.playerId);
        cb?.(res);
      });

      socket.on('game:return_lobby', () => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        ctx.room.returnToLobby(ctx.playerId);
      });

      socket.on(
        'game:night_action',
        (
          payload: { actionType: string; targetId?: string; secondTargetId?: string },
          cb?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const ctx = this.getActiveRoomContext(socket.id);
          if (!ctx) return;
          const res = ctx.room.submitNightAction(ctx.playerId, payload);
          cb?.(res);
        }
      );

      socket.on('game:skip_discussion', () => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        ctx.room.toggleSkipDiscussion(ctx.playerId);
      });

      socket.on('game:vote', (targetId: string | null, cb?: (res: { ok: boolean; error?: string }) => void) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        const res = ctx.room.castDayVote(ctx.playerId, targetId);
        cb?.(res);
      });

      socket.on('game:hunter_shoot', (targetId: string, cb?: (res: { ok: boolean; error?: string }) => void) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        const res = ctx.room.submitHunterShot(ctx.playerId, targetId);
        cb?.(res);
      });

      socket.on(
        'chat:send',
        (payload: { text: string; channel: ChatChannel }, cb?: (res: { ok: boolean; error?: string }) => void) => {
          const ctx = this.getActiveRoomContext(socket.id);
          if (!ctx) return;
          const res = ctx.room.sendChat(ctx.playerId, payload.text, payload.channel);
          cb?.(res);
        }
      );

      socket.on('game:emote', (payload: { emote: EmoteType; targetId?: string }) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        ctx.room.sendEmote(ctx.playerId, payload.emote, payload.targetId);
      });

      // Lightweight First-Person Head Look Sync (delta only, zero heavy broadcast!)
      socket.on('game:look', (yaw: number) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        const clamped = ctx.room.setHeadYaw(ctx.playerId, yaw);
        socket.to(ctx.room.code).emit('room:look', { playerId: ctx.playerId, yaw: clamped });
      });

      // === FULL MESH WEBRTC VOICE SIGNALING ===
      socket.on('voice:join', () => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        socket.to(ctx.room.code).emit('voice:peer_joined', { playerId: ctx.playerId });
      });

      socket.on('voice:leave', () => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        ctx.room.setSpeaking(ctx.playerId, false);
        socket.to(ctx.room.code).emit('voice:peer_left', { playerId: ctx.playerId });
      });

      socket.on('voice:speaking', (isSpeaking: boolean) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        ctx.room.setSpeaking(ctx.playerId, Boolean(isSpeaking));
      });

      socket.on('voice:signal', (payload: { targetPlayerId: string; signal: unknown }) => {
        const ctx = this.getActiveRoomContext(socket.id);
        if (!ctx) return;
        const target = ctx.room.getPlayer(payload.targetPlayerId);
        if (target?.socketId) {
          this.io.to(target.socketId).emit('voice:signal', {
            fromPlayerId: ctx.playerId,
            signal: payload.signal,
          });
        }
      });

      socket.on('disconnect', () => {
        const session = this.sessions.get(socket.id);
        if (session?.roomCode) {
          const room = this.rooms.get(session.roomCode);
          if (session.playerId) {
            socket.to(session.roomCode).emit('voice:peer_left', { playerId: session.playerId });
          }
          room?.handleDisconnect(socket.id);
        }
        this.sessions.delete(socket.id);
      });
    });
  }

  private getActiveRoomContext(socketId: string): { room: GameRoom; playerId: string } | null {
    const session = this.sessions.get(socketId);
    if (!session || !session.roomCode || !session.playerId) return null;
    const room = this.rooms.get(session.roomCode);
    if (!room) return null;
    return { room, playerId: session.playerId };
  }

  private leaveCurrentRoom(socket: Socket): void {
    const session = this.sessions.get(socket.id);
    if (!session || !session.roomCode) return;
    const room = this.rooms.get(session.roomCode);
    if (session.playerId) {
      socket.to(session.roomCode).emit('voice:peer_left', { playerId: session.playerId });
    }
    if (room && session.playerId) {
      room.removePlayer(session.playerId, false);
    }
    void socket.leave(session.roomCode);
    session.roomCode = null;
    session.playerId = null;
  }
}
