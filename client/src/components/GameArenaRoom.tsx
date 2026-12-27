import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Crosshair,
  Eye,
  FastForward,
  Flame,
  Ghost,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Send,
  Shield,
  Skull,
  Sparkles,
  Sun,
  Users,
  Vote,
} from 'lucide-react';
import {
  MAPS,
  ROLES,
  type ChatChannel,
  type EmoteType,
  type PlayerPublicState,
  type RoomStateSnapshot,
} from '@werewolf/shared';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { sound } from '../lib/sound';
import { useGameStore } from '../store/useGameStore';
import { GameOverOverlay } from './GameOverOverlay';
import { RoomStagingPanel } from './RoomStagingPanel';
import { CampfireScene } from './three/CampfireScene';

interface GameArenaRoomProps {
  room: RoomStateSnapshot;
}

const PHASE_META: Record<RoomStateSnapshot['phase'], { label: string; color: string; icon: typeof Moon }> = {
  LOBBY: { label: 'Phòng Chờ Lửa Trại', color: 'text-amber-300', icon: Flame },
  ROLE_REVEAL: { label: 'Lật Bài Vai Trò', color: 'text-purple-300', icon: Sparkles },
  NIGHT: { label: 'Ban Đêm — Hành Động Bí Mật', color: 'text-indigo-300', icon: Moon },
  DAWN_REPORT: { label: 'Bình Minh Ló Rạng', color: 'text-orange-300', icon: Sun },
  DAY_DISCUSSION: { label: 'Ban Ngày — Thảo Luận', color: 'text-amber-200', icon: MessageSquare },
  DAY_VOTE: { label: 'Ban Ngày — Bỏ Phiếu Treo Cổ', color: 'text-rose-300', icon: Vote },
  HUNTER_REVENGE: { label: 'Thợ Săn Nổ Súng Báo Thù', color: 'text-red-400', icon: Crosshair },
  GAME_OVER: { label: 'Kết Thúc Trận Đấu', color: 'text-emerald-300', icon: Sparkles },
};

const QUICK_EMOTES: Array<{ type: EmoteType; icon: string; label: string }> = [
  { type: 'suspect', icon: '👆', label: 'Nghi ngờ' },
  { type: 'trust', icon: '🛡️', label: 'Tin tưởng' },
  { type: 'question', icon: '❓', label: 'Hỏi vai' },
  { type: 'wolf', icon: '🐺', label: 'Có Sói' },
  { type: 'laugh', icon: '😂', label: 'Haha' },
  { type: 'scared', icon: '😱', label: 'Sợ quá' },
];

export function GameArenaRoom({ room }: GameArenaRoomProps) {
  const { profile, setProfile, pushToast } = useGameStore();
  const socket = getSocket();

  const [now, setNow] = useState(Date.now());
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [secondTargetId, setSecondTargetId] = useState<string | null>(null);
  const [showRoleCardModal, setShowRoleCardModal] = useState(false);
  const [chatChannel, setChatChannel] = useState<ChatChannel>('public');
  const [chatText, setChatText] = useState('');
  const [micActive, setMicActive] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const prevPhaseRef = useRef(room.phase);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const me = useMemo(
    () => room.players.find((p) => p.userId === profile?.id) ?? null,
    [room.players, profile?.id]
  );
  const myPlayerId = me?.id ?? null;
  const isHost = Boolean(me?.isHost);
  const myRole = room.privateState.role ? ROLES[room.privateState.role] : null;
  const isWolf = room.privateState.role === 'werewolf' || room.privateState.role === 'black_wolf';
  const canSeeGhosts = (me && !me.isAlive) || room.privateState.role === 'medium' || room.phase === 'GAME_OVER';

  // Timer tick every 500ms
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  // Phase change sound effects, reset target selections, refresh profile on GAME_OVER
  useEffect(() => {
    if (prevPhaseRef.current !== room.phase) {
      prevPhaseRef.current = room.phase;
      setSelectedTargetId(null);
      setSecondTargetId(null);

      if (room.phase === 'NIGHT') {
        sound.playNightHowl();
        if (isWolf && me?.isAlive) setChatChannel('wolves');
      } else if (room.phase === 'DAWN_REPORT') {
        sound.playDawnBell();
      } else if (room.phase === 'DAY_DISCUSSION') {
        if (me?.isAlive) setChatChannel('public');
      } else if (room.phase === 'GAME_OVER') {
        sound.playVictory();
        void api.getMe().then((res) => setProfile(res.profile)).catch(() => {});
      }
    }
  }, [room.phase, isWolf, me?.isAlive, setProfile]);

  // Auto switch to ghost chat when eliminated
  useEffect(() => {
    if (me && !me.isAlive && room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      setChatChannel('ghosts');
    }
  }, [me?.isAlive, room.phase]);

  // Auto scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.messages.length, chatChannel]);

  // Clean up mic stream on unmount
  useEffect(() => {
    return () => {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const secondsLeft = room.phaseEndsAt ? Math.max(0, Math.ceil((room.phaseEndsAt - now) / 1000)) : null;
  const phaseInfo = PHASE_META[room.phase];
  const PhaseIcon = phaseInfo.icon;
  const mapDef = MAPS.find((m) => m.id === room.settings.mapId);
  const aliveCount = room.players.filter((p) => p.isAlive).length;

  const canSelectTargets =
    room.privateState.canActNow ||
    room.phase === 'DAY_DISCUSSION' ||
    room.phase === 'DAY_VOTE' ||
    room.phase === 'HUNTER_REVENGE';

  const handleSelectPlayer = (player: PlayerPublicState) => {
    if (!canSelectTargets) return;
    sound.playClick();

    // Cupid selects 2 distinct players
    if (room.phase === 'NIGHT' && room.privateState.role === 'cupid') {
      if (!player.isAlive) return;
      if (selectedTargetId === player.id) {
        setSelectedTargetId(null);
      } else if (secondTargetId === player.id) {
        setSecondTargetId(null);
      } else if (!selectedTargetId) {
        setSelectedTargetId(player.id);
      } else {
        setSecondTargetId(player.id);
      }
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
        else pushToast('Đã gửi hành động ban đêm!', 'success');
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
    pushToast(`Đã sao chép mã phòng ${room.code}! Gửi cho bạn bè để cùng vào.`, 'success');
  };

  const handleToggleMic = async () => {
    if (micActive) {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      setMicActive(false);
      socket?.emit('voice:speaking', false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      setMicActive(true);
      socket?.emit('voice:speaking', true);
      pushToast('Đã bật Micro (vòng phát sáng xanh hiện quanh nhân vật 3D của bạn).', 'info');
    } catch {
      pushToast('Không thể truy cập Micro trên trình duyệt này.', 'error');
    }
  };

  const handleLeaveRoom = () => {
    sound.playClick();
    socket?.emit('room:leave');
  };

  const filteredMessages = room.messages.filter((m) => {
    if (m.channel === 'system') return true;
    return m.channel === chatChannel;
  });

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#060712]">
      {/* FULL-SCREEN INTERACTIVE 3D CAMPFIRE ARENA */}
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
        onSelectPlayer={handleSelectPlayer}
      />

      {/* TOP FLOATING PHASE & ROOM HUD */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-30 p-3 flex items-center justify-between gap-2">
        {/* Room Code & Map */}
        <div className="pointer-events-auto glass-panel rounded-2xl px-3 py-2 flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyCode}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 px-2.5 py-1 font-mono text-xs font-extrabold text-amber-300 cursor-pointer"
            title="Nhấn để sao chép mã mời"
          >
            <span>{room.code}</span>
            <Copy className="w-3 h-3" />
          </button>
          <div className="hidden md:block text-xs">
            <div className="font-bold text-white leading-tight">{mapDef?.name}</div>
            <div className="text-[11px] text-slate-400 flex items-center gap-1">
              <Users className="w-3 h-3 text-amber-400" />
              Sống: {aliveCount}/{room.players.length}
            </div>
          </div>
        </div>

        {/* Center Phase Banner + Live Countdown */}
        <div className="pointer-events-auto glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-2.5 border-amber-400/30 min-w-0 max-w-xl">
          <PhaseIcon className={`w-5 h-5 shrink-0 ${phaseInfo.color}`} />
          <div className="min-w-0">
            <div className={`text-xs sm:text-sm font-extrabold truncate ${phaseInfo.color}`}>
              {room.dayNumber > 0 && room.phase !== 'LOBBY' ? `Vòng ${room.dayNumber} • ` : ''}
              {phaseInfo.label}
            </div>
            {room.privateState.actionHint && room.phase !== 'LOBBY' && (
              <div className="text-[11px] text-slate-300 truncate">{room.privateState.actionHint}</div>
            )}
          </div>
          {secondsLeft !== null && (
            <div
              className={`shrink-0 flex items-center gap-1 rounded-xl px-2.5 py-1 font-mono text-sm font-extrabold border ${
                secondsLeft <= 10
                  ? 'bg-rose-600/90 border-rose-300 text-white animate-pulse'
                  : 'bg-slate-900/90 border-slate-700 text-amber-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{secondsLeft}s</span>
            </div>
          )}
        </div>

        {/* Right Quick Controls */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {myRole && room.phase !== 'LOBBY' && (
            <button
              type="button"
              onClick={() => setShowRoleCardModal(true)}
              className="glass-panel hover:border-amber-400/60 rounded-xl px-3 py-2 flex items-center gap-2 text-xs font-bold text-amber-200 cursor-pointer"
            >
              <Eye className="w-4 h-4 text-amber-400" />
              <span className="hidden md:inline">Vai: {myRole.name}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleToggleMic()}
            className={`glass-panel rounded-xl p-2.5 cursor-pointer transition ${
              micActive ? 'border-emerald-400 text-emerald-300 bg-emerald-950/60' : 'text-slate-300 hover:text-white'
            }`}
            title={micActive ? 'Tắt Micro' : 'Bật Micro thoại'}
          >
            {micActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleLeaveRoom}
            className="glass-panel rounded-xl px-3 py-2 flex items-center gap-1.5 text-xs font-bold text-rose-300 hover:bg-rose-950/60 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Rời phòng</span>
          </button>
        </div>
      </div>

      {/* LEFT SIDEBAR: LOBBY MANAGER OR IN-GAME ACTION & ROLE PANEL */}
      <div className="pointer-events-none fixed left-3 top-20 bottom-3 z-30 w-[290px] sm:w-[310px] flex flex-col justify-between gap-3">
        <div className="pointer-events-auto">
          {room.phase === 'LOBBY' ? (
            <RoomStagingPanel room={room} myPlayerId={myPlayerId} isHost={isHost} />
          ) : (
            <div className="space-y-3 max-h-[calc(100vh-110px)] overflow-y-auto pr-1">
              {/* Compact Secret Role Card */}
              {myRole && (
                <div className="glass-panel rounded-2xl p-3 flex items-center gap-3">
                  <img
                    src={myRole.image}
                    alt={myRole.name}
                    onClick={() => setShowRoleCardModal(true)}
                    className="w-14 h-20 rounded-xl object-cover tarot-card-frame cursor-pointer hover:scale-105 transition shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-extrabold truncate" style={{ color: myRole.color }}>
                        {myRole.name}
                      </span>
                      {me && !me.isAlive && (
                        <span className="rounded bg-cyan-950 border border-cyan-500/40 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                          Linh Hồn
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 line-clamp-2">{myRole.shortDesc}</p>
                    {room.privateState.loverPartnerName && (
                      <div className="text-[11px] font-bold text-pink-300">
                        💘 Cặp đôi với: {room.privateState.loverPartnerName}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* NIGHT ACTION PANEL */}
              {room.phase === 'NIGHT' && me?.isAlive && (
                <div className="glass-panel rounded-2xl p-4 space-y-3 border-indigo-400/35">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                      <Moon className="w-4 h-4" /> Hành Động Đêm {room.dayNumber}
                    </span>
                    {room.privateState.nightActionSubmitted && (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Đã chọn
                      </span>
                    )}
                  </div>

                  {room.privateState.nightActionSummary && (
                    <div className="rounded-xl bg-emerald-950/50 border border-emerald-500/35 px-3 py-2 text-xs text-emerald-200">
                      {room.privateState.nightActionSummary}
                    </div>
                  )}

                  {!room.privateState.canActNow ? (
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Bạn không có kỹ năng kích hoạt trong đêm nay. Hãy giữ im lặng lắng nghe tiếng gió quanh lửa trại...
                    </p>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {/* CUPID */}
                      {room.privateState.role === 'cupid' && (
                        <>
                          <div className="text-slate-300">
                            Chọn 2 nhân vật trong cảnh 3D hoặc danh sách bên phải:
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="rounded-lg bg-slate-900 p-2 border border-pink-400/30">
                              <div className="text-[10px] text-slate-400">Người 1</div>
                              <div className="font-bold text-pink-300 truncate">
                                {selectedPlayer?.displayName ?? 'Chưa chọn'}
                              </div>
                            </div>
                            <div className="rounded-lg bg-slate-900 p-2 border border-pink-400/30">
                              <div className="text-[10px] text-slate-400">Người 2</div>
                              <div className="font-bold text-pink-300 truncate">
                                {secondPlayer?.displayName ?? 'Chưa chọn'}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!selectedTargetId || !secondTargetId}
                            onClick={() => emitNightAction('cupid', selectedTargetId!, secondTargetId!)}
                            className="w-full rounded-xl bg-pink-600 hover:bg-pink-500 disabled:bg-slate-800 disabled:text-slate-500 py-2.5 font-bold text-white cursor-pointer"
                          >
                            💘 Bắn Mũi Tên Se Duyên
                          </button>
                        </>
                      )}

                      {/* WITCH */}
                      {room.privateState.role === 'witch' && (
                        <div className="space-y-2">
                          <div className="rounded-xl bg-rose-950/50 border border-rose-500/30 p-2.5 text-xs">
                            {room.privateState.witchWolfVictimName ? (
                              <span className="text-rose-200">
                                🐺 Bầy Sói đang nhắm vào: <strong>{room.privateState.witchWolfVictimName}</strong>
                              </span>
                            ) : (
                              <span className="text-slate-300">
                                Bầy Sói đang thảo luận... (Bạn vẫn có thể bật Thuốc Cứu dự phòng!)
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={room.privateState.witchHealUsed}
                            onClick={() => emitNightAction('witch_heal')}
                            className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 py-2 font-bold text-white cursor-pointer"
                          >
                            🧪 {room.privateState.witchHealUsed ? 'Đã hết Thuốc Cứu' : 'Dùng Thuốc Cứu Nạn Nhân'}
                          </button>
                          <button
                            type="button"
                            disabled={room.privateState.witchPoisonUsed || !selectedTargetId}
                            onClick={() => emitNightAction('witch_poison', selectedTargetId!)}
                            className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 disabled:bg-slate-800 disabled:text-slate-500 py-2 font-bold text-white cursor-pointer"
                          >
                            ☠️{' '}
                            {room.privateState.witchPoisonUsed
                              ? 'Đã hết Thuốc Độc'
                              : selectedPlayer
                                ? `Hạ Độc ${selectedPlayer.displayName}`
                                : 'Chọn 1 người để Hạ Độc'}
                          </button>
                          <button
                            type="button"
                            onClick={() => emitNightAction('skip')}
                            className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 py-2 font-semibold text-slate-300 cursor-pointer"
                          >
                            Giữ thuốc / Bỏ qua đêm nay
                          </button>
                        </div>
                      )}

                      {/* ALL SINGLE-TARGET ROLES (Guard, Seer, Crow, Wolf, Black Wolf, Assassin, Medium) */}
                      {room.privateState.role !== 'cupid' && room.privateState.role !== 'witch' && (
                        <div className="space-y-2">
                          <div className="rounded-xl bg-slate-900/80 border border-slate-700 p-2.5">
                            <span className="text-slate-400">Mục tiêu đang chọn: </span>
                            <span className="font-extrabold text-amber-300">
                              {selectedPlayer ? selectedPlayer.displayName : 'Nhấp vào nhân vật 3D hoặc danh sách →'}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={!selectedTargetId}
                            onClick={() => emitNightAction(room.privateState.role ?? 'act', selectedTargetId!)}
                            className="w-full rounded-xl bg-gradient-to-r from-indigo-500 to-rose-600 hover:brightness-110 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 py-2.5 font-extrabold text-white cursor-pointer"
                          >
                            Xác Nhận Kỹ Năng
                          </button>
                          {room.privateState.role === 'black_wolf' && !room.privateState.blackWolfConvertUsed && (
                            <button
                              type="button"
                              onClick={() => emitNightAction('black_wolf_convert', selectedTargetId ?? undefined)}
                              className="w-full rounded-xl bg-purple-700/80 hover:bg-purple-600 border border-purple-400/50 py-2 font-bold text-purple-100 cursor-pointer"
                            >
                              🟣 Bật/Tắt Nguyền Chuyển Hóa thành Sói (1 lần)
                            </button>
                          )}
                          {(room.privateState.role === 'assassin' || room.privateState.role === 'medium') && (
                            <button
                              type="button"
                              onClick={() => emitNightAction('skip')}
                              className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 py-1.5 text-slate-300 cursor-pointer"
                            >
                              Bỏ qua đêm nay
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Seer / Medium History Log */}
                  {room.privateState.seerHistory.length > 0 && (
                    <div className="border-t border-slate-800 pt-2.5 space-y-1">
                      <div className="text-[11px] font-bold text-purple-300">🔮 Nhật Ký Tiên Tri</div>
                      {room.privateState.seerHistory.map((h, i) => (
                        <div key={i} className="text-[11px] flex justify-between bg-slate-900/70 rounded px-2 py-1">
                          <span className="text-slate-300">
                            Đêm {h.night}: {h.targetName}
                          </span>
                          <span className="font-bold" style={{ color: ROLES[h.role].color }}>
                            {ROLES[h.role].name}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {room.privateState.mediumResults.length > 0 && (
                    <div className="border-t border-slate-800 pt-2.5 space-y-1">
                      <div className="text-[11px] font-bold text-teal-300">👻 Kết Quả Triệu Hồn</div>
                      {room.privateState.mediumResults.map((m, i) => (
                        <div key={i} className="text-[11px] flex justify-between bg-slate-900/70 rounded px-2 py-1">
                          <span className="text-slate-300">{m.targetName}</span>
                          <span className="font-bold" style={{ color: ROLES[m.role].color }}>
                            {ROLES[m.role].name}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* DAY DISCUSSION TOOLS */}
              {room.phase === 'DAY_DISCUSSION' && me?.isAlive && (
                <div className="glass-panel rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-bold text-amber-300">Biểu Cảm 3D &amp; Nhanh</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {QUICK_EMOTES.map((em) => (
                      <button
                        key={em.type}
                        type="button"
                        onClick={() => handleEmote(em.type)}
                        className="rounded-lg bg-slate-900/80 hover:bg-amber-500/20 border border-slate-700 hover:border-amber-400/50 py-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer"
                      >
                        {em.icon} {em.label}
                      </button>
                    ))}
                  </div>
                  {selectedPlayer && (
                    <div className="text-[11px] text-amber-200/80">
                      Đang chỉ định biểu cảm tới: <strong>{selectedPlayer.displayName}</strong>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      socket?.emit('game:skip_discussion');
                    }}
                    className={`w-full flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
                      room.skipVotePlayerIds.includes(myPlayerId ?? '')
                        ? 'bg-emerald-700 text-white'
                        : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200'
                    }`}
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    Bỏ Qua Sang Bỏ Phiếu ({room.skipVotePlayerIds.length})
                  </button>
                </div>
              )}

              {/* DAY VOTE PANEL */}
              {room.phase === 'DAY_VOTE' && me?.isAlive && (
                <div className="glass-panel rounded-2xl p-4 space-y-3 border-rose-500/40">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                    <Vote className="w-4 h-4" /> Bỏ Phiếu Treo Cổ
                  </div>
                  <div className="rounded-xl bg-slate-900/90 border border-slate-700 p-2.5 text-xs">
                    <span className="text-slate-400">Mục tiêu đã chọn: </span>
                    <span className="font-extrabold text-rose-300">
                      {selectedPlayer?.displayName ?? 'Nhấp nhân vật 3D hoặc danh sách →'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!selectedTargetId || selectedTargetId === myPlayerId}
                      onClick={() => handleVote(selectedTargetId)}
                      className="rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-slate-800 disabled:text-slate-500 py-2.5 text-xs font-extrabold text-white cursor-pointer"
                    >
                      🔥 Bỏ Phiếu
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVote(null)}
                      className="rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 text-xs font-bold text-slate-300 cursor-pointer"
                    >
                      Phiếu Trắng
                    </button>
                  </div>
                </div>
              )}

              {/* HUNTER REVENGE PANEL */}
              {room.phase === 'HUNTER_REVENGE' && room.hunterPendingId === myPlayerId && (
                <div className="glass-panel rounded-2xl p-4 space-y-3 border-red-500 bg-red-950/60 animate-pulse">
                  <div className="text-sm font-extrabold text-red-200 flex items-center gap-1.5">
                    <Crosshair className="w-4 h-4" /> PHÁT SÚNG CUỐI CÙNG!
                  </div>
                  <p className="text-xs text-red-100">
                    Chọn 1 người chơi còn sống quanh đống lửa để bắn hạ kéo theo ngay lập tức!
                  </p>
                  <button
                    type="button"
                    disabled={!selectedTargetId}
                    onClick={handleHunterShoot}
                    className="w-full rounded-xl bg-red-600 hover:bg-red-500 disabled:bg-slate-800 py-2.5 text-xs font-extrabold text-white cursor-pointer"
                  >
                    🔫 Bắn {selectedPlayer?.displayName ?? '(Chọn mục tiêu)'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT SIDEBAR: COMPACT 16-PLAYER ROSTER + MULTI-CHANNEL CHAT */}
      <div className="pointer-events-none fixed right-3 top-20 bottom-3 z-30 w-[290px] sm:w-[310px] flex flex-col gap-2.5">
        {/* Clickable Player Roster (Super convenient for 16 players!) */}
        <div className="pointer-events-auto glass-panel rounded-2xl p-3 flex flex-col max-h-[38%]">
          <div className="flex items-center justify-between text-[11px] font-bold text-amber-300 mb-2">
            <span>Người Chơi ({room.players.length}/{room.settings.maxPlayers})</span>
            <span className="text-slate-400">Nhấp để chọn mục tiêu</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
            {room.players.map((p) => {
              const isSelected = p.id === selectedTargetId || p.id === secondTargetId;
              const isTeammateWolf = room.privateState.wolfTeammateIds.includes(p.id);
              const revealed = p.revealedRole ? ROLES[p.revealedRole] : null;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPlayer(p)}
                  className={`rounded-lg px-2 py-1.5 text-left border text-[11px] transition flex items-center justify-between gap-1 cursor-pointer ${
                    isSelected
                      ? 'bg-rose-600/80 border-rose-300 text-white'
                      : !p.isAlive
                        ? 'bg-slate-950/60 border-slate-800/70 text-slate-500 line-through'
                        : p.id === myPlayerId
                          ? 'bg-amber-950/60 border-amber-400/50 text-amber-200'
                          : 'bg-slate-900/75 border-slate-800 text-slate-200 hover:border-amber-400/40'
                  }`}
                >
                  <span className="truncate font-semibold">
                    {p.isHost ? '👑 ' : ''}
                    {isTeammateWolf && room.phase !== 'LOBBY' ? '🐺 ' : ''}
                    {p.isCursedByCrow ? '🪶 ' : ''}
                    {p.displayName}
                  </span>
                  {room.phase === 'DAY_VOTE' && p.votesAgainst > 0 ? (
                    <span className="rounded bg-rose-600 px-1 text-[10px] font-bold text-white shrink-0">
                      {p.votesAgainst}
                    </span>
                  ) : revealed ? (
                    <span className="text-[9px] font-bold shrink-0" style={{ color: revealed.color }}>
                      {revealed.name.slice(0, 6)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Multi-channel Chat Box */}
        <div className="pointer-events-auto glass-panel rounded-2xl p-3 flex-1 min-h-0 flex flex-col">
          {/* Channel Switcher */}
          <div className="flex items-center gap-1 mb-2">
            <button
              type="button"
              onClick={() => setChatChannel('public')}
              className={`flex-1 rounded-lg py-1 text-[11px] font-bold transition cursor-pointer ${
                chatChannel === 'public' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-400'
              }`}
            >
              💬 Làng
            </button>
            {isWolf && room.phase !== 'LOBBY' && (
              <button
                type="button"
                onClick={() => setChatChannel('wolves')}
                className={`flex-1 rounded-lg py-1 text-[11px] font-bold transition cursor-pointer ${
                  chatChannel === 'wolves' ? 'bg-rose-600 text-white' : 'bg-rose-950/60 text-rose-300'
                }`}
              >
                🐺 Bầy Sói
              </button>
            )}
            {canSeeGhosts && room.phase !== 'LOBBY' && (
              <button
                type="button"
                onClick={() => setChatChannel('ghosts')}
                className={`flex-1 rounded-lg py-1 text-[11px] font-bold transition cursor-pointer ${
                  chatChannel === 'ghosts' ? 'bg-cyan-600 text-white' : 'bg-cyan-950/60 text-cyan-300'
                }`}
              >
                👻 Linh Hồn
              </button>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-xs">
            {filteredMessages.map((msg) => {
              if (msg.channel === 'system') {
                return (
                  <div
                    key={msg.id}
                    className="rounded-lg bg-amber-500/10 border border-amber-400/20 px-2.5 py-1.5 text-[11px] text-amber-200 leading-snug"
                  >
                    {msg.text}
                  </div>
                );
              }
              return (
                <div
                  key={msg.id}
                  className={`rounded-lg px-2.5 py-1.5 leading-snug ${
                    msg.channel === 'wolves'
                      ? 'bg-rose-950/70 border border-rose-500/25'
                      : msg.channel === 'ghosts'
                        ? 'bg-cyan-950/60 border border-cyan-500/25'
                        : 'bg-slate-900/75'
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
              );
            })}
            <div ref={chatEndRef} />
          </div>

          {/* Chat Input */}
          <form onSubmit={handleSendChat} className="mt-2 flex items-center gap-1.5">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={
                chatChannel === 'wolves'
                  ? 'Nhắn kín với Bầy Sói...'
                  : chatChannel === 'ghosts'
                    ? 'Nhắn trong Kênh Linh Hồn...'
                    : 'Nhập lời biện luận...'
              }
              maxLength={240}
              className="flex-1 rounded-xl bg-slate-950/90 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="p-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>

      {/* DRAMATIC ROLE REVEAL OVERLAY (OR MANUAL INSPECT MODAL) */}
      {(room.phase === 'ROLE_REVEAL' || showRoleCardModal) && myRole && (
        <div
          onClick={() => setShowRoleCardModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel max-w-md w-full rounded-3xl p-6 text-center space-y-4 border-amber-400/50 animate-float-slow"
          >
            <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
              {room.phase === 'ROLE_REVEAL' ? 'Định Mệnh Của Bạn Đêm Nay' : 'Lá Bài Bí Mật Của Bạn'}
            </div>

            <div className="mx-auto w-48 aspect-[3/4] rounded-2xl overflow-hidden tarot-card-frame">
              <img src={myRole.image} alt={myRole.name} className="w-full h-full object-cover" />
            </div>

            <div>
              <h2 className="font-display text-2xl font-extrabold" style={{ color: myRole.color }}>
                {myRole.name}
              </h2>
              <div className="mt-1 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[11px] font-bold bg-slate-900 border border-slate-700 text-slate-200">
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
                      ? 'Phe Độc Lập (Solo)'
                      : 'Phe Dân Làng'}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{myRole.abilityDesc}</p>

            {isWolf && room.privateState.wolfTeammateIds.length > 1 && (
              <div className="rounded-xl bg-rose-950/60 border border-rose-500/40 p-2.5 text-xs text-rose-200">
                🐺 Đồng minh Bầy Sói:{' '}
                <strong>
                  {room.players
                    .filter((p) => room.privateState.wolfTeammateIds.includes(p.id) && p.id !== myPlayerId)
                    .map((p) => p.displayName)
                    .join(', ')}
                </strong>
              </div>
            )}

            {showRoleCardModal && (
              <button
                type="button"
                onClick={() => setShowRoleCardModal(false)}
                className="w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold py-2.5 text-xs cursor-pointer"
              >
                Đóng Lá Bài
              </button>
            )}
          </div>
        </div>
      )}

      {/* DAWN REPORT DRAMATIC BANNER */}
      {room.phase === 'DAWN_REPORT' && room.dawnEvents.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-4">
          <div className="glass-panel max-w-lg w-full rounded-3xl p-6 text-center space-y-3 border-orange-400/50">
            <Sun className="w-10 h-10 mx-auto text-amber-400" />
            <h2 className="font-display text-2xl font-extrabold text-amber-200">
              Bình Minh Ngày {room.dayNumber}
            </h2>
            <div className="space-y-2 text-sm text-slate-100">
              {room.dawnEvents.map((ev, i) => (
                <div
                  key={i}
                  className={`rounded-xl px-4 py-2.5 border ${
                    ev.type === 'peaceful'
                      ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                      : ev.type === 'crow_curse'
                        ? 'bg-indigo-950/60 border-indigo-400/40 text-indigo-200'
                        : 'bg-rose-950/65 border-rose-500/40 text-rose-100'
                  }`}
                >
                  {ev.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER REWARDS OVERLAY */}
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
