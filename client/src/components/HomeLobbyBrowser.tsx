import { useState } from 'react';
import { Bot, Compass, Gift, KeyRound, Lock, Plus, RefreshCw, Sparkles, Users } from 'lucide-react';
import { MAPS, type MapId } from '@werewolf/shared';
import { getSocket } from '../lib/socket';
import { sound } from '../lib/sound';
import { useGameStore } from '../store/useGameStore';

/**
 * Clean Desktop-Game-Client Play Screen floating over the live 3D Campfire Village!
 */
export function HomeLobbyBrowser() {
  const { profile, rooms, pushToast, setActiveTab } = useGameStore();
  const [roomName, setRoomName] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(16);
  const [mapId, setMapId] = useState<MapId>('village');
  const [isPrivate, setIsPrivate] = useState(false);
  const [password, setPassword] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);

  const handleCreateRoom = (autoFillBots = false) => {
    const socket = getSocket();
    if (!socket) {
      pushToast('Đang kết nối máy chủ...', 'error');
      return;
    }
    sound.playClick();
    setBusy(true);
    socket.emit(
      'room:create',
      {
        name: roomName.trim() || undefined,
        isPrivate,
        password: isPrivate ? password : '',
        maxPlayers,
        mapId,
      },
      (res: { ok: boolean; code?: string; error?: string }) => {
        setBusy(false);
        if (!res.ok) {
          pushToast(res.error || 'Không tạo được phòng.', 'error');
          return;
        }
        pushToast(`Đã mở lửa trại ${res.code}!`, 'success');
        if (autoFillBots) {
          socket.emit('room:bot_fill', maxPlayers);
        }
      }
    );
  };

  const handleJoinRoom = (code: string, needsPass = false) => {
    const socket = getSocket();
    if (!socket) return;
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      pushToast('Nhập mã phòng 6 ký tự.', 'error');
      return;
    }
    const pw = needsPass ? window.prompt('Nhập mật khẩu phòng:') ?? '' : '';
    sound.playClick();
    socket.emit('room:join', { code: cleanCode, password: pw }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) pushToast(res.error || 'Không thể vào phòng.', 'error');
    });
  };

  if (!profile) return null;

  return (
    <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Streamlined Create Room Card */}
      <div className="lg:col-span-5 space-y-4">
        <div className="glass-panel rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-amber-200 flex items-center gap-2">
              <Plus className="w-5 h-5 text-amber-400" />
              Mở Lửa Trại Mới
            </h2>
            <span className="rounded-lg bg-amber-500/15 border border-amber-400/30 px-2.5 py-0.5 text-xs font-extrabold text-amber-300">
              {maxPlayers} chỗ
            </span>
          </div>

          <input
            type="text"
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            placeholder={`Lửa Trại của ${profile.displayName}`}
            maxLength={32}
            className="w-full rounded-2xl bg-black/55 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />

          <div className="grid grid-cols-3 gap-2">
            {MAPS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMapId(m.id)}
                className={`rounded-2xl p-2.5 text-center border transition cursor-pointer ${
                  mapId === m.id
                    ? 'bg-amber-500/20 border-amber-400 text-white'
                    : 'bg-black/40 border-white/10 text-slate-400 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-extrabold truncate" style={{ color: mapId === m.id ? m.accentColor : undefined }}>
                  {m.name}
                </div>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-4 rounded-2xl bg-black/45 border border-white/10 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-slate-200">Số người tối đa</span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={4}
                max={16}
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="w-28 accent-amber-500"
              />
              <span className="w-6 text-right font-extrabold text-amber-300 text-sm">{maxPlayers}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="accent-amber-500"
              />
              <span>Đặt mật khẩu</span>
            </label>
            {isPrivate && (
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mật khẩu..."
                className="w-36 rounded-xl bg-black/60 border border-white/15 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCreateRoom(false)}
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-600 hover:brightness-110 py-3 text-xs font-extrabold text-white shadow-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tạo Phòng Online
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCreateRoom(true)}
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-amber-400/35 py-3 text-xs font-extrabold text-amber-200 cursor-pointer"
            >
              <Bot className="w-4 h-4 text-amber-400" />
              Chơi Thử {maxPlayers} Bot
            </button>
          </div>
        </div>

        {/* Quick Promo Strip to 3D Shop & Gacha */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('shop')}
            className="glass-panel rounded-2xl p-3.5 text-left hover:border-amber-400/50 transition cursor-pointer group"
          >
            <Sparkles className="w-5 h-5 text-amber-400 mb-1 group-hover:scale-110 transition" />
            <div className="text-xs font-extrabold text-white">Tủ Đồ Động Vật 3D</div>
            <div className="text-[10px] text-slate-400">Shiba, Mèo, Husky, Thú cưng</div>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gacha')}
            className="glass-panel rounded-2xl p-3.5 text-left border-fuchsia-400/30 hover:border-fuchsia-400/70 transition cursor-pointer group"
          >
            <Gift className="w-5 h-5 text-fuchsia-400 mb-1 group-hover:scale-110 transition" />
            <div className="text-xs font-extrabold text-fuchsia-200">Rương Huyết Nguyệt</div>
            <div className="text-[10px] text-slate-400">Quay săn Capybara &amp; Vua!</div>
          </button>
        </div>
      </div>

      {/* Right: Join By Code + Server Browser */}
      <div className="lg:col-span-7 space-y-4">
        <div className="glass-panel rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5">
          <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Nhập mã phòng (6 ký tự)..."
            maxLength={6}
            className="flex-1 min-w-[160px] rounded-xl bg-black/60 border border-white/15 px-3 py-2 text-xs font-mono uppercase tracking-widest text-white focus:outline-none focus:border-amber-400"
          />
          <button
            type="button"
            onClick={() => handleJoinRoom(joinCode)}
            className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-5 py-2 text-xs cursor-pointer"
          >
            Vào Ngay
          </button>
        </div>

        <div className="glass-panel rounded-3xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-extrabold text-white flex items-center gap-2">
              <Compass className="w-5 h-5 text-amber-400" />
              Phòng Đang Mở Trực Tuyến
            </h2>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                getSocket()?.emit('rooms:get');
              }}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-bold text-slate-200 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Làm mới
            </button>
          </div>

          {rooms.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-black/35 py-12 px-6 text-center space-y-2">
              <Users className="w-9 h-9 mx-auto text-slate-500" />
              <div className="text-sm font-bold text-slate-200">Chưa có phòng nào đang mở</div>
              <div className="text-xs text-slate-400">
                Bấm <strong className="text-amber-300">Tạo Phòng Online</strong> hoặc{' '}
                <strong className="text-amber-300">Chơi Thử 16 Bot</strong> ở bên trái để bắt đầu ngay!
              </div>
            </div>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {rooms.map((room) => {
                const mapInfo = MAPS.find((m) => m.id === room.mapId);
                const joinable = (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') && room.playerCount < room.maxPlayers;
                return (
                  <div
                    key={room.code}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/45 hover:bg-black/60 border border-white/10 hover:border-amber-400/40 p-3.5 transition"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-extrabold rounded bg-amber-500/20 text-amber-300 px-2 py-0.5">
                          {room.code}
                        </span>
                        <span className="font-bold text-sm text-white">{room.name}</span>
                        {room.isPrivate && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Chủ phòng: {room.hostName} • <span style={{ color: mapInfo?.accentColor }}>{mapInfo?.name}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-xl bg-white/5 px-2.5 py-1 text-xs font-bold text-slate-200">
                        {room.playerCount}/{room.maxPlayers}
                      </span>
                      <button
                        type="button"
                        disabled={!joinable}
                        onClick={() => handleJoinRoom(room.code, room.isPrivate)}
                        className="rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer disabled:cursor-not-allowed"
                      >
                        {joinable ? 'Tham Gia' : 'Đang chơi'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
