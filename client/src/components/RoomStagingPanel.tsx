import { Bot, Check, Crown, Minus, Play, Plus, Settings2, Trash2, UserX } from 'lucide-react';
import { MAPS, ROLES, ROLE_ORDER, type MapId, type RoleId, type RoomStateSnapshot } from '@werewolf/shared';
import { getSocket } from '../lib/socket';
import { sound } from '../lib/sound';
import { useGameStore } from '../store/useGameStore';

interface RoomStagingPanelProps {
  room: RoomStateSnapshot;
  myPlayerId: string | null;
  isHost: boolean;
}

export function RoomStagingPanel({ room, myPlayerId, isHost }: RoomStagingPanelProps) {
  const { pushToast } = useGameStore();
  const socket = getSocket();
  const me = room.players.find((p) => p.id === myPlayerId);

  const totalRolesInDeck = Object.values(room.settings.roleDeck).reduce((a, b) => a + b, 0);

  const updateSettings = (partial: Record<string, unknown>) => {
    socket?.emit('room:settings', partial, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) pushToast(res.error, 'error');
    });
  };

  const adjustRole = (roleId: RoleId, delta: number) => {
    const def = ROLES[roleId];
    const current = room.settings.roleDeck[roleId] ?? 0;
    const next = Math.max(0, Math.min(def.maxPerGame, current + delta));
    const nextDeck = { ...room.settings.roleDeck, [roleId]: next };
    updateSettings({ autoBalance: false, roleDeck: nextDeck });
  };

  const handleStartGame = () => {
    sound.playClick();
    socket?.emit('game:start', (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) pushToast(res.error, 'error');
    });
  };

  return (
    <div className="glass-panel rounded-2xl p-4 space-y-4 max-h-[calc(100vh-120px)] overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase tracking-wider">
            <Settings2 className="w-3.5 h-3.5" />
            Quản Lý Phòng (Chuẩn Agrou)
          </div>
          <div className="text-sm font-extrabold text-white mt-0.5">{room.settings.name}</div>
        </div>
        <span className="rounded-lg bg-amber-500/15 border border-amber-400/30 px-2.5 py-1 text-xs font-bold text-amber-300">
          {room.players.length}/{room.settings.maxPlayers}
        </span>
      </div>

      {/* Host Controls */}
      {isHost ? (
        <div className="space-y-3.5">
          {/* Quick Bot Controls */}
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-200">
              <span className="flex items-center gap-1.5">
                <Bot className="w-4 h-4 text-amber-400" /> Bot AI Luyện Tập / Lấp Chỗ
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => socket?.emit('room:bot_add')}
                disabled={room.players.length >= room.settings.maxPlayers}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                +1 Bot
              </button>
              <button
                type="button"
                onClick={() => socket?.emit('room:bot_fill', room.settings.maxPlayers)}
                disabled={room.players.length >= room.settings.maxPlayers}
                className="rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 disabled:opacity-40 py-1.5 text-[11px] font-bold text-amber-200 cursor-pointer"
              >
                Đầy {room.settings.maxPlayers}
              </button>
              <button
                type="button"
                onClick={() => socket?.emit('room:bot_clear')}
                className="rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/30 py-1.5 text-[11px] font-bold text-rose-200 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Xóa Bot
              </button>
            </div>
          </div>

          {/* 3D Map Switcher */}
          <div>
            <div className="text-[11px] font-bold text-slate-300 mb-1.5">Bản đồ 3D (Đổi trực tiếp)</div>
            <div className="grid grid-cols-3 gap-1.5">
              {MAPS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ mapId: m.id as MapId })}
                  className={`rounded-lg p-2 text-center border text-[11px] font-bold transition cursor-pointer ${
                    room.settings.mapId === m.id
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>

          {/* Presets */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-1.5">
              <span>Bộ Bài Vai Trò</span>
              <span className="text-amber-300">
                {room.settings.autoBalance ? 'Tự động cân bằng' : `${totalRolesInDeck} lá`}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 mb-2.5">
              {[
                { id: 'balanced', label: 'Cân Bằng' },
                { id: 'classic', label: 'Cổ Điển' },
                { id: 'chaos', label: 'Hỗn Loạn' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => socket?.emit('room:preset', p.id)}
                  className="rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 py-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Individual Role Toggles */}
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {ROLE_ORDER.map((rid) => {
                const def = ROLES[rid];
                const qty = room.settings.roleDeck[rid] ?? 0;
                return (
                  <div
                    key={rid}
                    className={`flex items-center justify-between rounded-lg px-2 py-1.5 border text-xs ${
                      qty > 0
                        ? 'bg-slate-900/90 border-slate-700'
                        : 'bg-slate-950/50 border-slate-900 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img src={def.image} alt={def.name} className="w-6 h-8 rounded object-cover shrink-0" />
                      <div className="truncate">
                        <div className="font-bold text-xs truncate" style={{ color: def.color }}>
                          {def.name}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustRole(rid, -1)}
                        className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center font-bold text-white">{qty}</span>
                      <button
                        type="button"
                        onClick={() => adjustRole(rid, 1)}
                        className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Timers & Reveal toggle */}
          <div className="grid grid-cols-3 gap-2 text-[11px]">
            <label className="rounded-lg bg-slate-900/80 border border-slate-800 p-2">
              <span className="text-slate-400 block">Đêm (s)</span>
              <input
                type="number"
                min={15}
                max={90}
                value={room.settings.nightDuration}
                onChange={(e) => updateSettings({ nightDuration: Number(e.target.value) })}
                className="w-full bg-transparent font-bold text-white mt-0.5 focus:outline-none"
              />
            </label>
            <label className="rounded-lg bg-slate-900/80 border border-slate-800 p-2">
              <span className="text-slate-400 block">Ngày (s)</span>
              <input
                type="number"
                min={20}
                max={240}
                value={room.settings.dayDuration}
                onChange={(e) => updateSettings({ dayDuration: Number(e.target.value) })}
                className="w-full bg-transparent font-bold text-white mt-0.5 focus:outline-none"
              />
            </label>
            <label className="rounded-lg bg-slate-900/80 border border-slate-800 p-2">
              <span className="text-slate-400 block">Vote (s)</span>
              <input
                type="number"
                min={15}
                max={90}
                value={room.settings.voteDuration}
                onChange={(e) => updateSettings({ voteDuration: Number(e.target.value) })}
                className="w-full bg-transparent font-bold text-white mt-0.5 focus:outline-none"
              />
            </label>
          </div>

          <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer rounded-lg bg-slate-900/60 px-3 py-2 border border-slate-800">
            <span>Lật vai trò khi bị loại</span>
            <input
              type="checkbox"
              checked={room.settings.revealRoleOnDeath}
              onChange={(e) => updateSettings({ revealRoleOnDeath: e.target.checked })}
              className="accent-amber-500"
            />
          </label>

          {/* START GAME CTA */}
          <button
            type="button"
            onClick={handleStartGame}
            disabled={room.players.length < 4}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:brightness-110 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-rose-900/40 transition cursor-pointer disabled:cursor-not-allowed"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {room.players.length < 4
                ? `Cần thêm ${4 - room.players.length} người (hoặc thêm Bot)`
                : `Bắt Đầu Ván Đấu (${room.players.length} Người)`}
            </span>
          </button>
        </div>
      ) : (
        /* Non-host ready screen */
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-3 text-xs space-y-1.5">
            <div className="text-amber-300 font-bold">Vai trò trong ván này:</div>
            <div className="flex flex-wrap gap-1.5">
              {ROLE_ORDER.filter((rid) => (room.settings.roleDeck[rid] ?? 0) > 0).map((rid) => (
                <span
                  key={rid}
                  className="rounded-md bg-slate-950 border border-slate-700 px-2 py-0.5 text-[11px] font-semibold"
                  style={{ color: ROLES[rid].color }}
                >
                  {ROLES[rid].name} ×{room.settings.roleDeck[rid]}
                </span>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              socket?.emit('room:ready');
            }}
            className={`w-full flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-extrabold transition cursor-pointer ${
              me?.isReady
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-gradient-to-r from-amber-500 to-rose-600 hover:brightness-110 text-white'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{me?.isReady ? 'Đã Sẵn Sàng (Nhấn để hủy)' : 'Nhấn Sẵn Sàng'}</span>
          </button>
        </div>
      )}

      {/* Host Moderation List for human/bot players */}
      {isHost && room.players.length > 1 && (
        <div className="border-t border-slate-800 pt-3 space-y-1.5">
          <div className="text-[11px] font-bold text-slate-400">Quản lý thành viên</div>
          <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
            {room.players
              .filter((p) => p.id !== myPlayerId)
              .map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs rounded-lg bg-slate-900/60 px-2.5 py-1.5">
                  <span className="truncate text-slate-200">{p.displayName}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {!p.isBot && (
                      <button
                        type="button"
                        onClick={() => socket?.emit('room:transfer_host', p.id)}
                        className="p-1 rounded bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 cursor-pointer"
                        title="Chuyển quyền Chủ Phòng"
                      >
                        <Crown className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => socket?.emit('room:kick', p.id)}
                      className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                      title="Mời ra khỏi phòng"
                    >
                      <UserX className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
