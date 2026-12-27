import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Crosshair,
  Eye,
  FastForward,
  Flame,
  Ghost,
  LogOut,
  Mic,
  MicOff,
  Moon,
  ScrollText,
  Send,
  Settings,
  Shield,
  Skull,
  Sparkles,
  Sun,
  Users,
  Vote,
  X,
} from 'lucide-react';
import {
  MAPS,
  ROLES,
  ROLE_ORDER,
  type ChatChannel,
  type EmoteType,
  type PlayerPublicState,
  type RoleId,
  type RoomStateSnapshot,
} from '@werewolf/shared';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { sound } from '../lib/sound';
import { voiceManager } from '../lib/voiceManager';
import { useGameStore } from '../store/useGameStore';
import { AudioSettingsModal, formatKeyCode } from './AudioSettingsModal';
import { GameOverOverlay } from './GameOverOverlay';
import { RoomStagingPanel } from './RoomStagingPanel';
import { CampfireScene } from './three/CampfireScene';

interface GameArenaRoomProps {
  room: RoomStateSnapshot;
}

const QUICK_EMOTES: Array<{ type: EmoteType; icon: string; label: string }> = [
  { type: 'suspect', icon: '👆', label: 'Nghi ngờ' },
  { type: 'trust', icon: '🛡️', label: 'Tin tưởng' },
  { type: 'question', icon: '❓', label: 'Vai gì?' },
  { type: 'wolf', icon: '🐺', label: 'Có Sói' },
  { type: 'laugh', icon: '😂', label: 'Haha' },
  { type: 'scared', icon: '😱', label: 'Sợ quá' },
];

type NoteTag = 'none' | 'wolf' | 'village' | 'trust';

export function GameArenaRoom({ room }: GameArenaRoomProps) {
  const { profile, setProfile, pushToast, audioPrefs } = useGameStore();
  const socket = getSocket();

  const [now, setNow] = useState(Date.now());
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [secondTargetId, setSecondTargetId] = useState<string | null>(null);
  const [showRolePopup, setShowRolePopup] = useState(false);
  const [inspectCardRole, setInspectCardRole] = useState<RoleId | null>(null);
  const [showNotepad, setShowNotepad] = useState(false);
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [notes, setNotes] = useState<Record<string, NoteTag>>({});

  // Default to authentic Agrou First-Person Seated view during gameplay; overview in Lobby (toggleable!)
  const [firstPersonMode, setFirstPersonMode] = useState(room.phase !== 'LOBBY');
  const [remoteHeadYaws, setRemoteHeadYaws] = useState<Record<string, number>>({});

  // Chat state
  const [chatChannel, setChatChannel] = useState<ChatChannel>('public');
  const [chatText, setChatText] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const logEndRef = useRef<HTMLDivElement>(null);

  // Voice Chat state
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [transmitting, setTransmitting] = useState(false);
  const [pttDown, setPttDown] = useState(false);

  const prevPhaseRef = useRef(room.phase);
  const prevTurnIdxRef = useRef(room.nightTurnIndex);

  const me = useMemo(
    () => room.players.find((p) => p.userId === profile?.id) ?? null,
    [room.players, profile?.id]
  );
  const myPlayerId = me?.id ?? null;
  const isHost = Boolean(me?.isHost);
  const myRole = room.privateState.role ? ROLES[room.privateState.role] : null;
  const isWolf = room.privateState.role === 'werewolf' || room.privateState.role === 'black_wolf';
  const canSeeGhosts = (me && !me.isAlive) || room.privateState.role === 'medium' || room.phase === 'GAME_OVER';

  // Smooth 200ms timer tick for fluid Turn Timeline progress bar
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  // Listen to lightweight remote head-look yaw deltas
  useEffect(() => {
    if (!socket) return;
    const onLook = (data: { playerId: string; yaw: number }) => {
      setRemoteHeadYaws((prev) => ({ ...prev, [data.playerId]: data.yaw }));
    };
    socket.on('room:look', onLook);
    return () => {
      socket.off('room:look', onLook);
    };
  }, [socket]);

  // Auto-switch to First-Person Seated view when match starts (Agrou immersion!)
  useEffect(() => {
    if (prevPhaseRef.current !== room.phase) {
      const prev = prevPhaseRef.current;
      prevPhaseRef.current = room.phase;
      setSelectedTargetId(null);
      setSecondTargetId(null);

      if (prev === 'LOBBY' && room.phase === 'ROLE_REVEAL') {
        setFirstPersonMode(true);
      } else if (room.phase === 'LOBBY') {
        setFirstPersonMode(false);
      }

      if (room.phase === 'NIGHT') {
        sound.playNightHowl();
      } else if (room.phase === 'DAWN_REPORT') {
        sound.playDawnBell();
      } else if (room.phase === 'DAY_DISCUSSION') {
        if (me?.isAlive) setChatChannel('public');
      } else if (room.phase === 'GAME_OVER') {
        sound.playVictory();
        void api.getMe().then((res) => setProfile(res.profile)).catch(() => {});
      }
    }
  }, [room.phase, me?.isAlive, setProfile]);

  // Chime when YOUR night turn wakes up!
  useEffect(() => {
    if (room.phase === 'NIGHT' && prevTurnIdxRef.current !== room.nightTurnIndex) {
      prevTurnIdxRef.current = room.nightTurnIndex;
      setSelectedTargetId(null);
      setSecondTargetId(null);
      if (room.privateState.isMyTurnNow) {
        sound.playTurnWake();
        if (isWolf) setChatChannel('wolves');
      }
    }
  }, [room.phase, room.nightTurnIndex, room.privateState.isMyTurnNow, isWolf]);

  useEffect(() => {
    if (me && !me.isAlive && room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      setChatChannel('ghosts');
    }
  }, [me?.isAlive, room.phase]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.messages.length, chatChannel]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.roundLogs.length]);

  // === REAL WEBRTC VOICE INTEGRATION + PUSH-TO-TALK ===
  useEffect(() => {
    sound.enabled = audioPrefs.sfxEnabled;
    sound.sfxVolume = audioPrefs.sfxVolume;
    voiceManager.setMode(audioPrefs.voiceMode);
    voiceManager.setVadThreshold(audioPrefs.vadThreshold);
    voiceManager.setMasterVolume(audioPrefs.masterVoiceVolume);
    for (const [pid, vol] of Object.entries(audioPrefs.peerVolumes)) {
      voiceManager.setPeerVolume(pid, vol);
    }
    for (const [pid, muted] of Object.entries(audioPrefs.mutedPeers)) {
      voiceManager.setPeerMuted(pid, muted);
    }
  }, [audioPrefs]);

  useEffect(() => {
    voiceManager.setCallbacks(
      (level, isTx) => {
        setMicLevel(level);
        setTransmitting(isTx);
      },
      (joined, err) => {
        setVoiceJoined(joined);
        if (err) pushToast(err, 'error');
      }
    );
    return () => {
      voiceManager.leave();
    };
  }, [pushToast]);

  // Update Agrou voice channel gating whenever game phase / turn changes
  useEffect(() => {
    if (!me) return;
    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') {
      voiceManager.updatePhaseGating(true, null);
      return;
    }
    if (!me.isAlive) {
      // Ghosts talk only with ghosts & medium
      const ghostIds = new Set(room.players.filter((p) => !p.isAlive).map((p) => p.id));
      voiceManager.updatePhaseGating(true, ghostIds);
      return;
    }
    if (room.phase === 'NIGHT') {
      if (isWolf && room.activeNightRole === 'werewolf') {
        voiceManager.updatePhaseGating(true, new Set(room.privateState.wolfTeammateIds));
      } else {
        voiceManager.updatePhaseGating(false, new Set());
      }
      return;
    }
    // DAY_DISCUSSION / DAY_VOTE / DAWN / HUNTER: Alive players hear all alive players clearly!
    const aliveIds = new Set(room.players.filter((p) => p.isAlive).map((p) => p.id));
    voiceManager.updatePhaseGating(true, aliveIds);
  }, [room.phase, room.activeNightRole, room.players, room.privateState.wolfTeammateIds, me, isWolf]);

  // Push-to-Talk Keyboard listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (audioPrefs.voiceMode !== 'ptt' || !voiceJoined) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === audioPrefs.pttKey && !e.repeat) {
        setPttDown(true);
        voiceManager.setPttPressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === audioPrefs.pttKey) {
        setPttDown(false);
        voiceManager.setPttPressed(false);
      }
    };
    const onBlur = () => {
      setPttDown(false);
      voiceManager.setPttPressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [audioPrefs.voiceMode, audioPrefs.pttKey, voiceJoined]);

  const handleJoinVoice = useCallback(
    async (deviceId?: string) => {
      if (!socket || !myPlayerId) return;
      const peerIds = room.players.filter((p) => !p.isBot && p.id !== myPlayerId).map((p) => p.id);
      const ok = await voiceManager.join(socket, myPlayerId, peerIds, deviceId ?? (audioPrefs.inputDeviceId || undefined));
      if (ok) {
        pushToast(
          audioPrefs.voiceMode === 'ptt'
            ? `Đã bật Kênh Thoại! Đè giữ phím [${formatKeyCode(audioPrefs.pttKey)}] để nói.`
            : 'Đã bật Kênh Thoại Tự Do!',
          'success'
        );
      }
    },
    [socket, myPlayerId, room.players, audioPrefs.inputDeviceId, audioPrefs.voiceMode, audioPrefs.pttKey, pushToast]
  );

  const handleLeaveVoice = useCallback(() => {
    voiceManager.leave();
    pushToast('Đã ngắt kết nối Kênh Thoại.', 'info');
  }, [pushToast]);

  const handleHeadLook = useCallback(
    (yaw: number) => {
      socket?.emit('game:look', yaw);
    },
    [socket]
  );

  const secondsLeft = room.phaseEndsAt ? Math.max(0, Math.ceil((room.phaseEndsAt - now) / 1000)) : null;
  const turnProgressPct = useMemo(() => {
    if (!room.phaseStartedAt || !room.phaseEndsAt) return 0;
    const total = Math.max(1, room.phaseEndsAt - room.phaseStartedAt);
    const elapsed = Math.max(0, now - room.phaseStartedAt);
    return Math.min(100, Math.round((elapsed / total) * 100));
  }, [room.phaseStartedAt, room.phaseEndsAt, now]);

  const mapDef = MAPS.find((m) => m.id === room.settings.mapId);
  const aliveCount = room.players.filter((p) => p.isAlive).length;
  const isSleepingAtNight = room.phase === 'NIGHT' && Boolean(me?.isAlive) && !room.privateState.isMyTurnNow;

  const canSelectTargets =
    room.privateState.canActNow ||
    room.phase === 'DAY_DISCUSSION' ||
    room.phase === 'DAY_VOTE' ||
    room.phase === 'HUNTER_REVENGE';

  const handleSelectPlayer = (player: PlayerPublicState) => {
    if (!canSelectTargets) return;
    sound.playClick();

    if (room.phase === 'NIGHT' && room.privateState.isMyTurnNow && room.privateState.role === 'cupid') {
      if (!player.isAlive) return;
      if (selectedTargetId === player.id) setSelectedTargetId(null);
      else if (secondTargetId === player.id) setSecondTargetId(null);
      else if (!selectedTargetId) setSelectedTargetId(player.id);
      else setSecondTargetId(player.id);
      return;
    }

    setSelectedTargetId((prev) => (prev === player.id ? null : player.id));
  };

  const selectedPlayer = room.players.find((p) => p.id === selectedTargetId) ?? null;
  const secondPlayer = room.players.find((p) => p.id === secondTargetId) ?? null;

  const emitNightAction = (actionType: string, targetId?: string, extraTargetId?: string) => {
    sound.playClick();
    socket?.emit(
      'game:night_action',
      { actionType, targetId, secondTargetId: extraTargetId },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) pushToast(res.error, 'error');
        else pushToast('Đã xác nhận kỹ năng!', 'success');
      }
    );
  };

  const handleVote = (targetId: string | null) => {
    sound.playClick();
    socket?.emit('game:vote', targetId, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) pushToast(res.error, 'error');
    });
  };

  const handleHunterShoot = () => {
    if (!selectedTargetId) return;
    sound.playClick();
    socket?.emit('game:hunter_shoot', selectedTargetId, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) pushToast(res.error, 'error');
    });
  };

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    socket?.emit('chat:send', { text: chatText, channel: chatChannel }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) pushToast(res.error, 'error');
      else setChatText('');
    });
  };

  const handleEmote = (emote: EmoteType) => {
    sound.playClick();
    socket?.emit('game:emote', { emote, targetId: selectedTargetId ?? undefined });
  };

  const handleCopyCode = () => {
    void navigator.clipboard?.writeText(room.code);
    pushToast(`Đã sao chép mã phòng ${room.code}!`, 'success');
  };

  const handleLeaveRoom = () => {
    voiceManager.leave();
    sound.playClick();
    socket?.emit('room:leave');
  };

  // Bottom-center deck cards for current match (Agrou signature card strip!)
  const deckEntries = useMemo(() => {
    const revealedCounts: Partial<Record<RoleId, number>> = {};
    for (const p of room.players) {
      if (!p.isAlive && p.revealedRole) {
        revealedCounts[p.revealedRole] = (revealedCounts[p.revealedRole] ?? 0) + 1;
      }
    }
    return ROLE_ORDER.filter((rid) => (room.activeDeckCounts[rid] ?? 0) > 0).map((rid) => ({
      role: ROLES[rid],
      total: room.activeDeckCounts[rid] ?? 0,
      deadRevealed: revealedCounts[rid] ?? 0,
    }));
  }, [room.activeDeckCounts, room.players]);

  const filteredMessages = room.messages.filter((m) => m.channel === chatChannel);

  const cycleNote = (pid: string) => {
    const order: NoteTag[] = ['none', 'wolf', 'village', 'trust'];
    setNotes((prev) => {
      const cur = prev[pid] ?? 'none';
      return { ...prev, [pid]: order[(order.indexOf(cur) + 1) % order.length] };
    });
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#060712]">
      {/* FULL-SCREEN 3D FIRST-PERSON / CAMPFIRE ARENA */}
      <CampfireScene
        mapId={room.settings.mapId}
        phase={room.phase}
        players={room.players}
        myPlayerId={myPlayerId}
        selectedTargetId={selectedTargetId}
        secondaryTargetId={secondTargetId}
        wolfTeammateIds={room.privateState.wolfTeammateIds}
        loverPartnerId={room.privateState.loverPartnerId}
        canSelectTargets={canSelectTargets}
        firstPersonMode={firstPersonMode}
        isSleepingAtNight={isSleepingAtNight}
        remoteHeadYaws={remoteHeadYaws}
        onHeadLook={handleHeadLook}
        onSelectPlayer={handleSelectPlayer}
      />

      {/* ================= TOP HUD BAR ================= */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-30 p-3 flex items-start justify-between gap-3">
        {/* TOP-LEFT: Minimalist Room Code & Alive Counter (NO permanent Role Card box!) */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="glass-panel rounded-2xl px-3 py-1.5 flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 px-2 py-1 font-mono text-xs font-extrabold text-amber-300 cursor-pointer"
              title="Sao chép mã phòng"
            >
              <span>{room.code}</span>
              <Copy className="w-3 h-3" />
            </button>
            <div className="hidden sm:block text-[11px] leading-tight">
              <div className="font-bold text-white">{mapDef?.name}</div>
              <div className="text-slate-400 flex items-center gap-1">
                <Users className="w-3 h-3 text-amber-400" />
                {aliveCount}/{room.players.length}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLeaveRoom}
            className="glass-panel rounded-xl p-2 text-rose-300 hover:bg-rose-950/70 cursor-pointer"
            title="Rời khỏi phòng"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* TOP-CENTER: AGROU SEQUENTIAL NIGHT TURN TIMELINE BAR OR DAY PHASE PILL */}
        <div className="pointer-events-auto flex flex-col items-center gap-1.5 max-w-[68vw]">
          {room.phase === 'NIGHT' && room.nightTurnOrder.length > 0 ? (
            <div className="glass-panel rounded-2xl px-3.5 py-2 border-indigo-400/35 space-y-1.5">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <div className="flex items-center gap-1 text-[11px] font-extrabold text-indigo-300 pr-2 border-r border-white/10 shrink-0">
                  <Moon className="w-3.5 h-3.5" />
                  <span>Đêm {room.dayNumber}</span>
                </div>

                {room.nightTurnOrder.map((step) => {
                  const isActive = step.status === 'active';
                  const isDone = step.status === 'done';
                  return (
                    <div
                      key={step.id}
                      className={`relative flex items-center gap-1.5 rounded-xl px-2 py-1 border transition-all shrink-0 ${
                        isActive
                          ? 'bg-indigo-500/30 border-amber-400 text-white scale-105 shadow-lg shadow-amber-500/20'
                          : isDone
                            ? 'bg-black/30 border-white/5 text-slate-500 opacity-55'
                            : 'bg-black/45 border-white/10 text-slate-300'
                      }`}
                    >
                      <img
                        src={step.image}
                        alt={step.label}
                        className={`w-6 h-8 rounded object-cover ${isActive ? 'ring-1 ring-amber-300' : 'grayscale-[40%]'}`}
                      />
                      <div className="text-[10px] font-bold leading-tight">
                        <div>{step.label}</div>
                        {isActive && secondsLeft !== null && (
                          <div className="font-mono text-amber-300">{secondsLeft}s</div>
                        )}
                      </div>
                      {isActive && (
                        <div className="absolute inset-x-1 bottom-0.5 h-0.5 rounded-full bg-black/50 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-200"
                            style={{ width: `${turnProgressPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Sleep vs Wake subtle status hint */}
              <div className="text-center text-[11px] font-semibold">
                {room.privateState.isMyTurnNow ? (
                  <span className="text-amber-300 animate-pulse">
                    ✨ {room.privateState.actionHint || 'ĐẾN LƯỢT CỦA BẠN!'}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    Đang tới lượt <strong className="text-indigo-200">{room.nightTurnOrder[room.nightTurnIndex]?.label}</strong> — hãy giữ im lặng...
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="glass-panel rounded-2xl px-4 py-2 flex items-center gap-3 border-amber-400/30">
              {room.phase === 'LOBBY' ? (
                <Flame className="w-4 h-4 text-amber-400" />
              ) : room.phase === 'DAY_VOTE' ? (
                <Vote className="w-4 h-4 text-rose-400" />
              ) : room.phase === 'HUNTER_REVENGE' ? (
                <Crosshair className="w-4 h-4 text-red-400" />
              ) : (
                <Sun className="w-4 h-4 text-amber-300" />
              )}
              <div className="text-xs sm:text-sm font-extrabold text-amber-100">
                {room.phase === 'LOBBY'
                  ? 'Phòng Chờ Lửa Trại'
                  : room.phase === 'ROLE_REVEAL'
                    ? 'Lật Bài Vai Trò'
                    : room.phase === 'DAWN_REPORT'
                      ? `Bình Minh Ngày ${room.dayNumber}`
                      : room.phase === 'DAY_DISCUSSION'
                        ? `Ngày ${room.dayNumber} • Thảo Luận`
                        : room.phase === 'DAY_VOTE'
                          ? `Ngày ${room.dayNumber} • Bỏ Phiếu Treo Cổ`
                          : room.phase === 'HUNTER_REVENGE'
                            ? 'Thợ Săn Nổ Súng Cuối Cùng'
                            : 'Kết Thúc Trận Đấu'}
              </div>
              {secondsLeft !== null && (
                <div
                  className={`flex items-center gap-1 rounded-xl px-2.5 py-0.5 font-mono text-xs font-extrabold border ${
                    secondsLeft <= 10
                      ? 'bg-rose-600 border-rose-300 text-white animate-pulse'
                      : 'bg-black/60 border-white/15 text-amber-300'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  <span>{secondsLeft}s</span>
                </div>
              )}
            </div>
          )}

          {/* First-Person Head Look subtle tip in gameplay */}
          {firstPersonMode && room.phase !== 'LOBBY' && (
            <div className="rounded-full bg-black/50 border border-white/10 px-3 py-0.5 text-[10px] text-slate-300/80">
              Di chuột hoặc phím <strong className="text-amber-300">A / D</strong> để quay đầu nhìn trái phải • Nhấp vào người ngồi trước mặt để chọn
            </div>
          )}
        </div>

        {/* TOP-RIGHT SPACER (Right controls are in the sleek floating vertical dock below!) */}
        <div className="w-12" />
      </div>

      {/* ================= LOBBY MINIMALIST CONFIG DRAWER (ONLY IN LOBBY) ================= */}
      {room.phase === 'LOBBY' && (
        <div className="pointer-events-auto fixed left-3 top-18 z-30 w-[290px]">
          <RoomStagingPanel room={room} myPlayerId={myPlayerId} isHost={isHost} />
        </div>
      )}

      {/* ================= BOTTOM-LEFT: ROUND CHRONICLE (ABOVE) + CHAT BOX (BELOW) ================= */}
      <div className="pointer-events-none fixed left-3 bottom-3 z-30 w-[250px] lg:w-[285px] flex flex-col gap-1.5">
        {/* 1. SEPARATE ROUND CHRONICLE LIST (ABOVE CHAT — concise events, NO cause of death!) */}
        {room.phase !== 'LOBBY' && (
          <div className="pointer-events-auto rounded-2xl bg-black/65 backdrop-blur-xl border border-amber-400/20 p-2 max-h-28 flex flex-col">
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300 mb-1.5">
              <ScrollText className="w-3.5 h-3.5" />
              <span>Diễn Biến Các Vòng</span>
            </div>
            <div className="overflow-y-auto space-y-1 pr-1 text-[11px]">
              {room.roundLogs.length === 0 ? (
                <div className="text-slate-500 italic">Chưa có diễn biến...</div>
              ) : (
                room.roundLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-lg px-2 py-1 border leading-snug ${
                      entry.kind === 'night'
                        ? 'bg-indigo-950/60 border-indigo-400/20 text-indigo-100'
                        : entry.kind === 'day'
                          ? 'bg-amber-950/50 border-amber-400/20 text-amber-100'
                          : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    {entry.text}
                  </div>
                ))
              )}
              <div ref={logEndRef} />
            </div>
          </div>
        )}

        {/* 2. BOTTOM-LEFT CHAT BOX */}
        <div className="pointer-events-auto rounded-2xl bg-black/65 backdrop-blur-xl border border-white/15 p-2 h-42 flex flex-col">
          <div className="flex items-center gap-1 mb-1.5">
            <button
              type="button"
              onClick={() => setChatChannel('public')}
              className={`flex-1 rounded-lg py-1 text-[10px] font-extrabold cursor-pointer ${
                chatChannel === 'public' ? 'bg-amber-500 text-slate-950' : 'bg-white/5 text-slate-300'
              }`}
            >
              💬 Làng
            </button>
            {isWolf && room.phase !== 'LOBBY' && (
              <button
                type="button"
                onClick={() => setChatChannel('wolves')}
                className={`flex-1 rounded-lg py-1 text-[10px] font-extrabold cursor-pointer ${
                  chatChannel === 'wolves' ? 'bg-rose-600 text-white' : 'bg-rose-950/70 text-rose-300'
                }`}
              >
                🐺 Bầy Sói
              </button>
            )}
            {canSeeGhosts && room.phase !== 'LOBBY' && (
              <button
                type="button"
                onClick={() => setChatChannel('ghosts')}
                className={`flex-1 rounded-lg py-1 text-[10px] font-extrabold cursor-pointer ${
                  chatChannel === 'ghosts' ? 'bg-cyan-600 text-white' : 'bg-cyan-950/70 text-cyan-300'
                }`}
              >
                👻 Linh Hồn
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto space-y-1 pr-1 text-[11px]">
            {filteredMessages.length === 0 ? (
              <div className="text-slate-500 text-[11px] italic pt-2">Trò chuyện cùng mọi người...</div>
            ) : (
              filteredMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg px-2 py-1 leading-snug ${
                    msg.channel === 'wolves'
                      ? 'bg-rose-950/75 border border-rose-500/25'
                      : msg.channel === 'ghosts'
                        ? 'bg-cyan-950/65 border border-cyan-500/25'
                        : 'bg-white/[0.06]'
                  }`}
                >
                  <span
                    className={`font-bold mr-1.5 ${
                      msg.channel === 'wolves'
                        ? 'text-rose-300'
                        : msg.channel === 'ghosts'
                          ? 'text-cyan-300'
                          : 'text-amber-300'
                    }`}
                  >
                    {msg.senderName}:
                  </span>
                  <span className="text-slate-100 break-words">{msg.text}</span>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleSendChat} className="mt-1.5 flex items-center gap-1.5">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={
                chatChannel === 'wolves'
                  ? 'Nhắn kín Bầy Sói...'
                  : chatChannel === 'ghosts'
                    ? 'Nhắn Kênh Linh Hồn...'
                    : 'Nhập tin nhắn...'
              }
              maxLength={240}
              className="flex-1 rounded-xl bg-black/75 border border-white/15 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="p-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>

      {/* ================= BOTTOM-CENTER: CONTEXTUAL ACTION + VOICE PTT + ALL ROLE CARDS STRIP ================= */}
      <div className="pointer-events-none fixed bottom-3 left-[55%] xl:left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 max-w-[calc(100vw-360px)] xl:max-w-[calc(100vw-660px)]">
        {/* CONTEXTUAL ACTION BAR (Night Turn / Day Discussion / Vote / Hunter) */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
          {/* NIGHT TURN ACTIONS (ONLY when it is YOUR role's active turn!) */}
          {room.phase === 'NIGHT' && room.privateState.isMyTurnNow && me?.isAlive && (
            <div className="glass-panel rounded-2xl px-4 py-2.5 border-amber-400/60 flex flex-wrap items-center gap-2.5 shadow-2xl">
              {room.privateState.nightActionSubmitted ? (
                <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  {room.privateState.nightActionSummary || 'Đã gửi kỹ năng!'}
                </span>
              ) : room.privateState.role === 'cupid' ? (
                <>
                  <span className="text-xs text-pink-200 font-bold">
                    💘 {selectedPlayer?.displayName ?? 'Chọn người 1'} &amp; {secondPlayer?.displayName ?? 'Chọn người 2'}
                  </span>
                  <button
                    type="button"
                    disabled={!selectedTargetId || !secondTargetId}
                    onClick={() => emitNightAction('cupid', selectedTargetId!, secondTargetId!)}
                    className="rounded-xl bg-pink-600 hover:bg-pink-500 disabled:bg-slate-800 px-3.5 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Ghép Đôi
                  </button>
                </>
              ) : room.privateState.role === 'witch' ? (
                <>
                  <span className="text-xs text-rose-200">
                    {room.privateState.witchWolfVictimName
                      ? `🐺 Nạn nhân đêm nay: ${room.privateState.witchWolfVictimName}`
                      : '🐺 Đêm nay chưa có nạn nhân bị cắn'}
                  </span>
                  <button
                    type="button"
                    disabled={room.privateState.witchHealUsed || !room.privateState.witchWolfVictimId}
                    onClick={() => emitNightAction('witch_heal')}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    🧪 Thuốc Cứu
                  </button>
                  <button
                    type="button"
                    disabled={room.privateState.witchPoisonUsed || !selectedTargetId}
                    onClick={() => emitNightAction('witch_poison', selectedTargetId!)}
                    className="rounded-xl bg-purple-600 hover:bg-purple-500 disabled:bg-slate-800 disabled:text-slate-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    ☠️ {selectedPlayer ? `Độc ${selectedPlayer.displayName}` : 'Chọn để Hạ Độc'}
                  </button>
                  <button
                    type="button"
                    onClick={() => emitNightAction('skip')}
                    className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Bỏ qua
                  </button>
                </>
              ) : (
                <>
                  <span className="text-xs text-slate-200">
                    Mục tiêu: <strong className="text-amber-300">{selectedPlayer?.displayName ?? 'Nhấp nhân vật 3D'}</strong>
                  </span>
                  <button
                    type="button"
                    disabled={!selectedTargetId}
                    onClick={() => emitNightAction(room.privateState.role ?? 'act', selectedTargetId!)}
                    className="rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Xác Nhận
                  </button>
                  {room.privateState.role === 'black_wolf' && !room.privateState.blackWolfConvertUsed && (
                    <button
                      type="button"
                      onClick={() => emitNightAction('black_wolf_convert', selectedTargetId ?? undefined)}
                      className="rounded-xl bg-purple-700 hover:bg-purple-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      🟣 Chuyển Hóa (1 lần)
                    </button>
                  )}
                  {(room.privateState.role === 'assassin' || room.privateState.role === 'medium') && (
                    <button
                      type="button"
                      onClick={() => emitNightAction('skip')}
                      className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs text-slate-200 cursor-pointer"
                    >
                      Bỏ qua
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* DAY DISCUSSION COMPACT STRIP */}
          {room.phase === 'DAY_DISCUSSION' && me?.isAlive && (
            <div className="glass-panel rounded-2xl px-3 py-1.5 flex items-center gap-1.5">
              {QUICK_EMOTES.map((em) => (
                <button
                  key={em.type}
                  type="button"
                  onClick={() => handleEmote(em.type)}
                  className="rounded-xl bg-white/5 hover:bg-amber-500/25 border border-white/10 px-2 py-1 text-xs cursor-pointer"
                  title={em.label}
                >
                  {em.icon}
                </button>
              ))}
              <div className="w-px h-5 bg-white/15 mx-0.5" />
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  socket?.emit('game:skip_discussion');
                }}
                className={`flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-bold cursor-pointer ${
                  room.skipVotePlayerIds.includes(myPlayerId ?? '')
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200'
                }`}
              >
                <FastForward className="w-3.5 h-3.5" />
                <span>Bỏ phiếu ({room.skipVotePlayerIds.length})</span>
              </button>
            </div>
          )}

          {/* DAY VOTE CONFIRM STRIP */}
          {room.phase === 'DAY_VOTE' && me?.isAlive && (
            <div className="glass-panel rounded-2xl px-4 py-2 border-rose-500/50 flex items-center gap-2.5">
              <span className="text-xs text-slate-200">
                Treo cổ: <strong className="text-rose-300">{selectedPlayer?.displayName ?? 'Nhấp người trước mặt'}</strong>
              </span>
              <button
                type="button"
                disabled={!selectedTargetId || selectedTargetId === myPlayerId}
                onClick={() => handleVote(selectedTargetId)}
                className="rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-slate-800 disabled:text-slate-500 px-3.5 py-1.5 text-xs font-extrabold text-white cursor-pointer"
              >
                🔥 Xác Nhận Phiếu
              </button>
              <button
                type="button"
                onClick={() => handleVote(null)}
                className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Bỏ Trắng
              </button>
            </div>
          )}

          {/* HUNTER REVENGE STRIP */}
          {room.phase === 'HUNTER_REVENGE' && room.hunterPendingId === myPlayerId && (
            <div className="glass-panel rounded-2xl px-4 py-2.5 border-red-500 bg-red-950/80 flex items-center gap-3 animate-pulse">
              <span className="text-xs font-extrabold text-red-100">
                🔫 Chọn mục tiêu kéo theo: {selectedPlayer?.displayName ?? 'Nhấp nhân vật 3D'}
              </span>
              <button
                type="button"
                disabled={!selectedTargetId}
                onClick={handleHunterShoot}
                className="rounded-xl bg-red-600 hover:bg-red-500 disabled:bg-slate-800 px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer"
              >
                Bắn Ngay!
              </button>
            </div>
          )}

          {/* LIVE VOICE STATUS / PUSH-TO-TALK PILL */}
          <button
            type="button"
            onClick={() => (voiceJoined ? setShowAudioSettings(true) : void handleJoinVoice())}
            className={`glass-panel rounded-2xl px-3 py-1.5 flex items-center gap-2 text-[11px] font-bold cursor-pointer transition ${
              transmitting || pttDown
                ? 'border-emerald-400 bg-emerald-950/80 text-emerald-200 shadow-lg shadow-emerald-500/20'
                : voiceJoined
                  ? 'border-amber-400/35 text-amber-200'
                  : 'border-white/15 text-slate-300 hover:border-amber-400/50'
            }`}
          >
            {voiceJoined ? (
              <Mic className={`w-3.5 h-3.5 ${transmitting ? 'text-emerald-400 animate-pulse' : 'text-amber-300'}`} />
            ) : (
              <MicOff className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>
              {!voiceJoined
                ? 'Bật Mic Thoại'
                : audioPrefs.voiceMode === 'muted'
                  ? 'Mic đang tắt'
                  : audioPrefs.voiceMode === 'ptt'
                    ? pttDown
                      ? 'ĐANG NÓI...'
                      : `Giữ [${formatKeyCode(audioPrefs.pttKey)}] để nói`
                    : transmitting
                      ? 'ĐANG NÓI...'
                      : 'Mic Tự Do'}
            </span>
          </button>
        </div>

        {/* BOTTOM-CENTER ALL ROLE CARDS STRIP (EXACT AGROU LAYOUT!) */}
        <div className="pointer-events-auto glass-panel rounded-2xl px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto max-w-full">
          {deckEntries.map(({ role, total, deadRevealed }) => {
            const allDead = deadRevealed >= total;
            const isMyRole = room.privateState.role === role.id && room.phase !== 'LOBBY';
            const isActiveNow =
              room.phase === 'NIGHT' &&
              (room.activeNightRole === role.id || (room.activeNightRole === 'werewolf' && role.id === 'black_wolf'));
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => setInspectCardRole(role.id)}
                title={`${role.name} (×${total}) — Nhấn xem kỹ năng`}
                className={`relative group rounded-xl overflow-hidden border transition-all shrink-0 cursor-pointer ${
                  isActiveNow
                    ? 'border-amber-300 ring-2 ring-amber-400/70 -translate-y-1.5 scale-105'
                    : isMyRole
                      ? 'border-emerald-400 ring-1 ring-emerald-400/60'
                      : 'border-white/15 hover:border-amber-400/60 hover:-translate-y-1'
                } ${allDead ? 'opacity-40 grayscale' : ''}`}
              >
                <img src={role.image} alt={role.name} className="w-11 h-15 sm:w-12 sm:h-16 object-cover block" />
                {/* Quantity badge */}
                <span className="absolute top-0.5 right-0.5 rounded bg-black/80 px-1 text-[9px] font-extrabold text-amber-200 border border-white/15">
                  ×{total}
                </span>
                {/* Dead revealed counter */}
                {deadRevealed > 0 && (
                  <span className="absolute inset-0 bg-black/45 flex items-center justify-center text-rose-400 text-xs font-black">
                    ✕{deadRevealed}
                  </span>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-0.5 py-0.5 text-[8px] font-bold text-white truncate text-center">
                  {role.name}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= RIGHT SIDE FLOATING ICON DOCK (NO PLAYER LIST PANEL!) ================= */}
      <div className="pointer-events-auto fixed right-3 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-2">
        {/* 1. ROLE CARD SKILL ICON (REPLACES OLD EYE ICON & HIDDEN TOP-LEFT CARD!) */}
        {myRole && room.phase !== 'LOBBY' && (
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setShowRolePopup(true);
            }}
            className="group relative w-12 h-15 rounded-2xl overflow-hidden border-2 border-amber-400/70 hover:border-amber-200 shadow-xl shadow-black/60 transition hover:scale-105 cursor-pointer"
            title={`Xem lá bài & kỹ năng: ${myRole.name}`}
          >
            <img src={myRole.image} alt={myRole.name} className="w-full h-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 bg-black/80 py-0.5 text-[8px] font-extrabold text-amber-200 text-center">
              Kỹ năng
            </div>
          </button>
        )}

        {/* 2. DEDUCTION NOTEPAD ICON (Agrou private suspect tags!) */}
        {room.phase !== 'LOBBY' && (
          <button
            type="button"
            onClick={() => setShowNotepad((v) => !v)}
            className={`glass-panel w-12 h-12 rounded-2xl flex items-center justify-center cursor-pointer transition ${
              showNotepad ? 'border-amber-400 text-amber-300 bg-amber-500/20' : 'text-slate-200 hover:text-amber-300'
            }`}
            title="Sổ Ghi Chú Suy Luận"
          >
            <ClipboardList className="w-5 h-5" />
          </button>
        )}

        {/* 3. FIRST-PERSON / OVERVIEW CAMERA TOGGLE */}
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            setFirstPersonMode((v) => !v);
          }}
          className={`glass-panel w-12 h-12 rounded-2xl flex items-center justify-center cursor-pointer transition ${
            firstPersonMode ? 'border-cyan-400/60 text-cyan-300' : 'text-slate-300 hover:text-white'
          }`}
          title={firstPersonMode ? 'Đang ở góc nhìn Nhập Vai (nhấn để xem toàn cảnh)' : 'Chuyển sang góc nhìn Nhập Vai (Agrou)'}
        >
          <Eye className="w-5 h-5" />
        </button>

        {/* 4. QUICK MIC CONNECT / TOGGLE */}
        <button
          type="button"
          onClick={() => (voiceJoined ? handleLeaveVoice() : void handleJoinVoice())}
          className={`glass-panel w-12 h-12 rounded-2xl flex items-center justify-center cursor-pointer transition ${
            voiceJoined
              ? 'border-emerald-400 text-emerald-300 bg-emerald-950/60'
              : 'text-slate-300 hover:text-amber-300'
          }`}
          title={voiceJoined ? 'Ngắt Kênh Thoại' : 'Kết nối Micro Thoại'}
        >
          {voiceJoined ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
        </button>

        {/* 5. IN-GAME AUDIO & VOICE SETTINGS GEAR */}
        <button
          type="button"
          onClick={() => setShowAudioSettings(true)}
          className="glass-panel w-12 h-12 rounded-2xl flex items-center justify-center text-slate-200 hover:text-amber-300 hover:border-amber-400/50 cursor-pointer transition"
          title="Cài Đặt Micro, Phím Đè Giữ & Âm Lượng Người Chơi"
        >
          <Settings className="w-5 h-5" />
        </button>
      </div>

      {/* PRIVATE DEDUCTION NOTEPAD POPOVER (only opens if user clicks Notepad icon) */}
      {showNotepad && (
        <div className="pointer-events-auto fixed right-18 top-1/2 -translate-y-1/2 z-40 w-64 glass-panel rounded-2xl p-3.5 space-y-2 border-amber-400/35">
          <div className="flex items-center justify-between text-xs font-extrabold text-amber-200">
            <span className="flex items-center gap-1.5">
              <BookOpenCheck className="w-4 h-4 text-amber-400" /> Ghi Chú Cá Nhân
            </span>
            <button type="button" onClick={() => setShowNotepad(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-1 max-h-64 overflow-y-auto pr-1 text-[11px]">
            {room.players.map((p) => {
              const tag = notes[p.id] ?? 'none';
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => cycleNote(p.id)}
                  className="w-full flex items-center justify-between rounded-lg bg-black/45 hover:bg-white/10 px-2.5 py-1.5 cursor-pointer"
                >
                  <span className={`truncate ${!p.isAlive ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                    {p.displayName}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      tag === 'wolf'
                        ? 'bg-rose-600/80 text-white'
                        : tag === 'village'
                          ? 'bg-emerald-600/80 text-white'
                          : tag === 'trust'
                            ? 'bg-sky-600/80 text-white'
                            : 'bg-white/5 text-slate-500'
                    }`}
                  >
                    {tag === 'wolf' ? '🐺 Nghi Sói' : tag === 'village' ? '🛡️ Dân' : tag === 'trust' ? '✓ Tin' : 'Chưa gắn'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= ROLE SKILL POPUP MODAL (ON ICON CLICK OR ROLE_REVEAL) ================= */}
      {(room.phase === 'ROLE_REVEAL' || showRolePopup) && myRole && (
        <div
          onClick={() => setShowRolePopup(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel max-w-md w-full rounded-3xl p-6 text-center space-y-4 border-amber-400/50"
          >
            <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
              {room.phase === 'ROLE_REVEAL' ? 'Định Mệnh Của Bạn Đêm Nay' : 'Lá Bài & Kỹ Năng Của Bạn'}
            </div>

            <div className="mx-auto w-44 aspect-[3/4] rounded-2xl overflow-hidden tarot-card-frame">
              <img src={myRole.image} alt={myRole.name} className="w-full h-full object-cover" />
            </div>

            <div>
              <h2 className="font-display text-2xl font-extrabold" style={{ color: myRole.color }}>
                {myRole.name}
              </h2>
              <div className="mt-1 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[11px] font-bold bg-black/60 border border-white/15 text-slate-200">
                {myRole.faction === 'werewolf' ? (
                  <Skull className="w-3.5 h-3.5 text-rose-400" />
                ) : myRole.faction === 'solo' ? (
                  <Ghost className="w-3.5 h-3.5 text-sky-400" />
                ) : (
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>
                  {myRole.faction === 'werewolf'
                    ? 'Phe Ma Sói'
                    : myRole.faction === 'solo'
                      ? 'Phe Độc Lập'
                      : 'Phe Dân Làng'}
                </span>
                {me && !me.isAlive && <span className="ml-1 text-cyan-300">• Linh Hồn</span>}
              </div>
            </div>

            <p className="text-xs text-slate-200 leading-relaxed">{myRole.abilityDesc}</p>

            {/* Private Info: Wolf allies / Lovers / Seer & Medium Logs */}
            {isWolf && room.privateState.wolfTeammateIds.length > 1 && (
              <div className="rounded-xl bg-rose-950/70 border border-rose-500/40 p-2.5 text-xs text-rose-200">
                🐺 Đồng minh Bầy Sói:{' '}
                <strong>
                  {room.players
                    .filter((p) => room.privateState.wolfTeammateIds.includes(p.id) && p.id !== myPlayerId)
                    .map((p) => p.displayName)
                    .join(', ')}
                </strong>
              </div>
            )}

            {room.privateState.loverPartnerName && (
              <div className="rounded-xl bg-pink-950/70 border border-pink-400/40 p-2.5 text-xs text-pink-200">
                💘 Cặp đôi định mệnh với: <strong>{room.privateState.loverPartnerName}</strong>
              </div>
            )}

            {room.privateState.seerHistory.length > 0 && (
              <div className="rounded-xl bg-purple-950/60 border border-purple-400/30 p-2.5 text-left space-y-1">
                <div className="text-[11px] font-bold text-purple-300">🔮 Nhật Ký Soi Tiên Tri</div>
                {room.privateState.seerHistory.map((h, i) => (
                  <div key={i} className="text-[11px] flex justify-between text-slate-200">
                    <span>Đêm {h.night}: {h.targetName}</span>
                    <strong style={{ color: ROLES[h.role].color }}>{ROLES[h.role].name}</strong>
                  </div>
                ))}
              </div>
            )}

            {room.privateState.mediumResults.length > 0 && (
              <div className="rounded-xl bg-teal-950/60 border border-teal-400/30 p-2.5 text-left space-y-1">
                <div className="text-[11px] font-bold text-teal-300">👻 Kết Quả Triệu Hồn</div>
                {room.privateState.mediumResults.map((m, i) => (
                  <div key={i} className="text-[11px] flex justify-between text-slate-200">
                    <span>{m.targetName}</span>
                    <strong style={{ color: ROLES[m.role].color }}>{ROLES[m.role].name}</strong>
                  </div>
                ))}
              </div>
            )}

            {showRolePopup && (
              <button
                type="button"
                onClick={() => setShowRolePopup(false)}
                className="w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold py-2.5 text-xs cursor-pointer"
              >
                Đóng
              </button>
            )}
          </div>
        </div>
      )}

      {/* INSPECT ANY CARD FROM BOTTOM-CENTER DECK STRIP */}
      {inspectCardRole && (
        <div
          onClick={() => setInspectCardRole(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel max-w-sm w-full rounded-3xl p-5 text-center space-y-3 border-amber-400/40"
          >
            <img
              src={ROLES[inspectCardRole].image}
              alt={ROLES[inspectCardRole].name}
              className="mx-auto w-36 aspect-[3/4] rounded-2xl object-cover tarot-card-frame"
            />
            <h3 className="font-display text-xl font-extrabold" style={{ color: ROLES[inspectCardRole].color }}>
              {ROLES[inspectCardRole].name}
            </h3>
            <p className="text-xs text-slate-200 leading-relaxed">{ROLES[inspectCardRole].abilityDesc}</p>
            <div className="rounded-xl bg-black/45 p-2.5 text-[11px] text-amber-200">
              Thắng khi: {ROLES[inspectCardRole].winCondition}
            </div>
            <button
              type="button"
              onClick={() => setInspectCardRole(null)}
              className="w-full rounded-xl bg-white/10 hover:bg-white/20 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* DAWN REPORT CONCISE BANNER (ONLY WHO DIED, NEVER HOW!) */}
      {room.phase === 'DAWN_REPORT' && room.dawnEvents.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-4">
          <div className="glass-panel max-w-md w-full rounded-3xl p-6 text-center space-y-3 border-amber-400/50">
            <Sun className="w-10 h-10 mx-auto text-amber-400" />
            <h2 className="font-display text-2xl font-extrabold text-amber-200">
              Bình Minh Ngày {room.dayNumber}
            </h2>
            <div className="space-y-2 text-sm">
              {room.dawnEvents.map((ev, i) => (
                <div
                  key={i}
                  className={`rounded-xl px-4 py-2.5 border font-semibold ${
                    ev.type === 'peaceful'
                      ? 'bg-emerald-950/65 border-emerald-500/40 text-emerald-200'
                      : ev.type === 'crow_curse'
                        ? 'bg-indigo-950/65 border-indigo-400/40 text-indigo-200'
                        : 'bg-rose-950/70 border-rose-500/40 text-rose-100'
                  }`}
                >
                  {ev.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* IN-GAME AUDIO, PTT & PER-PLAYER VOLUME MIXER MODAL */}
      <AudioSettingsModal
        open={showAudioSettings}
        onClose={() => setShowAudioSettings(false)}
        players={room.players}
        myPlayerId={myPlayerId}
        voiceJoined={voiceJoined}
        micLevel={micLevel}
        onJoinOrReconnectVoice={(dev) => void handleJoinVoice(dev)}
        onLeaveVoice={handleLeaveVoice}
      />

      {/* GAME OVER OVERLAY */}
      {room.phase === 'GAME_OVER' && (
        <GameOverOverlay
          room={room}
          myPlayerId={myPlayerId}
          isHost={isHost}
          onReturnLobby={() => socket?.emit('game:return_lobby')}
          onLeaveRoom={handleLeaveRoom}
        />
      )}
    </div>
  );
}
