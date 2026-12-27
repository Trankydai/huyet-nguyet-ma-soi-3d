import { useState } from 'react';
import { Bot, Compass, KeyRound, Lock, Plus, RefreshCw, Sparkles, Users } from 'lucide-react';
import { MAPS, type MapId } from '@werewolf/shared';
import { getSocket } from '../lib/socket';
import { sound } from '../lib/sound';
import { useGameStore } from '../store/useGameStore';
import { WardrobePreview3D } from './three/WardrobePreview3D';

export function HomeLobbyBrowser() {
  const { profile, rooms, pushToast, setActiveTab } = useGameStore();
  const [roomName, setRoomName] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(16);
  const [mapId, setMapId] = useState<MapId>('village');
  const [isPrivate, setIsPrivate] = useState(false);
  const [password, setPassword] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleCreateRoom = (autoFillBots = false) => {
    const socket = getSocket();
    if (!socket) {
      pushToast('Đang kết nối lại máy chủ...', 'error');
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
        pushToast(`Đã tạo phòng ${res.code}! Mời tối đa ${maxPlayers} người chơi.`, 'success');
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
    let pw = joinPassword;
    if (needsPass && !pw) {
      pw = window.prompt('Phòng có mật khẩu. Vui lòng nhập mật khẩu:') ?? '';
    }
    sound.playClick();
    socket.emit('room:join', { code: cleanCode, password: pw }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) {
        pushToast(res.error || 'Không thể vào phòng.', 'error');
      }
    });
  };

  const handleRefresh = () => {
    sound.playClick();
    getSocket()?.emit('rooms:get');
  };

  if (!profile) return null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Character 3D Card & Quick Create */}
      <div className="lg:col-span-5 space-y-5">
        {/* Player 3D Showcase */}
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-amber-300/80 font-semibold">NHÂN VẬT CỦA BẠN</div>
              <div className="text-lg font-extrabold text-white">{profile.displayName}</div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('shop')}
              className="flex items-center gap-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 px-3 py-1.5 text-xs font-bold text-amber-200 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Đổi Skin / Pet
            </button>
          </div>
          <WardrobePreview3D skinId={profile.equippedSkin} petId={profile.equippedPet} heightClass="h-56" />
        </div>

        {/* Create New Room (Agrou Style) */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-amber-200 flex items-center gap-2">
              <Plus className="w-5 h-5 text-amber-400" />
              Tạo Lửa Trại Mới
            </h2>
            <span className="text-[11px] text-slate-400">Hỗ trợ tới 16 người</span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Tên phòng</label>
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder={`Lửa Trại của ${profile.displayName}`}
                maxLength={32}
                className="w-full rounded-xl bg-slate-900/90 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Map Selector */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Bản đồ 3D</label>
              <div className="grid grid-cols-3 gap-2">
                {MAPS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMapId(m.id)}
                    className={`rounded-xl p-2.5 text-left border transition cursor-pointer ${
                      mapId === m.id
                        ? 'bg-amber-500/15 border-amber-400 text-white'
                        : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-bold truncate" style={{ color: mapId === m.id ? m.accentColor : undefined }}>
                      {m.name}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{m.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Max Players Slider */}
            <div className="flex items-center justify-between gap-4 rounded-xl bg-slate-900/70 border border-slate-800 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-slate-200">Số người tối đa</div>
                <div className="text-[10px] text-slate-400">Cân bằng tự động từ 4 – 16 người</div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={4}
                  max={16}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-24 accent-amber-500"
                />
                <span className="w-8 text-center font-bold text-amber-300 text-sm">{maxPlayers}</span>
              </div>
            </div>

            {/* Private Toggle */}
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="rounded accent-amber-500"
                />
                <span>Phòng riêng tư (có mật khẩu)</span>
              </label>
              {isPrivate && (
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mật khẩu..."
                  className="w-36 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCreateRoom(false)}
              className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 hover:brightness-110 py-3 text-sm font-bold text-white shadow-lg cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              Tạo Phòng Online
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCreateRoom(true)}
              className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/35 py-3 text-xs font-bold text-amber-200 transition cursor-pointer disabled:opacity-60"
            >
              <Bot className="w-4 h-4 text-amber-400" />
              Tạo &amp; Đầy {maxPlayers} Bot Thử
            </button>
          </div>
        </div>
      </div>

      {/* Right Column: Join By Code + Public Room Server Browser */}
      <div className="lg:col-span-7 space-y-5">
        {/* Join By Code */}
        <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
            <KeyRound className="w-4 h-4" />
            Vào bằng mã phòng:
          </div>
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="VD: A7K9P2"
            maxLength={6}
            className="w-32 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-mono uppercase tracking-widest text-white focus:outline-none focus:border-amber-400"
          />
          <input
            type="password"
            value={joinPassword}
            onChange={(e) => setJoinPassword(e.target.value)}
            placeholder="Mật khẩu (nếu có)"
            className="flex-1 min-w-[140px] rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
          />
          <button
            type="button"
            onClick={() => handleJoinRoom(joinCode)}
            className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2 text-xs transition cursor-pointer"
          >
            Tham Gia
          </button>
        </div>

        {/* Live Public Rooms List */}
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Compass className="w-5 h-5 text-amber-400" />
                Danh Sách Phòng Đang Mở
              </h2>
              <p className="text-xs text-slate-400">
                Chọn phòng bên dưới hoặc tự tạo lửa trại mời bạn bè qua mã 6 ký tự.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Làm mới
            </button>
          </div>

          {rooms.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700/80 bg-slate-950/40 py-14 px-6 text-center space-y-3">
              <Users className="w-10 h-10 mx-auto text-slate-600" />
              <div className="text-sm font-semibold text-slate-300">Chưa có lửa trại nào đang cháy</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Hãy bấm <strong className="text-amber-300">Tạo Phòng Online</strong> để mời bạn bè, hoặc bấm{' '}
                <strong className="text-amber-300">Tạo &amp; Đầy 16 Bot Thử</strong> để trải nghiệm ngay một ván 16 người 3D hoàn chỉnh!
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {rooms.map((room) => {
                const mapInfo = MAPS.find((m) => m.id === room.mapId);
                const isLobby = room.phase === 'LOBBY' || room.phase === 'GAME_OVER';
                const isFull = room.playerCount >= room.maxPlayers;
                return (
                  <div
                    key={room.code}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-amber-500/40 p-3.5 transition"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold rounded bg-amber-500/15 border border-amber-400/30 text-amber-300 px-2 py-0.5">
                          {room.code}
                        </span>
                        <span className="font-bold text-sm text-white">{room.name}</span>
                        {room.isPrivate && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-400">
                        <span>Chủ phòng: {room.hostName}</span>
                        <span>•</span>
                        <span style={{ color: mapInfo?.accentColor }}>{mapInfo?.name}</span>
                        <span>•</span>
                        <span className={isLobby ? 'text-emerald-400' : 'text-rose-400'}>
                          {isLobby ? 'Đang chờ' : 'Đang giao chiến'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 rounded-lg bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-slate-200 border border-slate-800">
                        <Users className="w-3.5 h-3.5 text-amber-400" />
                        <span>
                          {room.playerCount}/{room.maxPlayers}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={!isLobby || isFull}
                        onClick={() => handleJoinRoom(room.code, room.isPrivate)}
                        className="rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 hover:brightness-110 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 px-4 py-2 text-xs font-bold text-white transition cursor-pointer disabled:cursor-not-allowed"
                      >
                        {!isLobby ? 'Đang chơi' : isFull ? 'Đã đầy' : 'Vào Phòng'}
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
