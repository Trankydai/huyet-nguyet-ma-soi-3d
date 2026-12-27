import { useState } from 'react';
import { Bot, Check, ChevronDown, ChevronUp, Crown, Minus, Play, Plus, SlidersHorizontal, Trash2, UserX } from 'lucide-react';
import { MAPS, ROLES, ROLE_ORDER, type MapId, type RoleId, type RoomStateSnapshot } from '@werewolf/shared';
import { getSocket } from '../lib/socket';
import { sound } from '../lib/sound';
import { useGameStore } from '../store/useGameStore';

interface RoomStagingPanelProps {
  room: RoomStateSnapshot;
  myPlayerId: string | null;
  isHost: boolean;
}

/**
 * Minimalist Agrou-style Lobby Configuration Drawer (keeps the 3D campfire arena clean & open!)
 */
export function RoomStagingPanel({ room, myPlayerId, isHost }: RoomStagingPanelProps) {
  const { pushToast } = useGameStore();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const socket = getSocket();
  const me = room.players.find((p) => p.id === myPlayerId);

  const updateSettings = (partial: Record<string, unknown>) => {
    socket?.emit('room:settings', partial, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) pushToast(res.error, 'error');
    });
  };

  const adjustRole = (roleId: RoleId, delta: number) => {
    const def = ROLES[roleId];
    const current = room.settings.roleDeck[roleId] ?? 0;
    const next = Math.max(0, Math.min(def.maxPerGame, current + delta));
    updateSettings({ autoBalance: false, roleDeck: { ...room.settings.roleDeck, [roleId]: next } });
  };

  const handleStartGame = () => {
    sound.playClick();
    socket?.emit('game:start', (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) pushToast(res.error, 'error');
    });
  };

  return (
    <div className="glass-panel rounded-2xl p-3.5 space-y-3 max-h-[calc(100vh-220px)] overflow-y-auto">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">Phòng Chờ</div>
          <div className="text-sm font-extrabold text-white truncate">{room.settings.name}</div>
        </div>
        <span className="rounded-lg bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 text-xs font-extrabold text-amber-300">
          {room.players.length}/{room.settings.maxPlayers}
        </span>
      </div>

      {isHost ? (
        <div className="space-y-3">
          {/* Quick 3D Map Switcher */}
          <div className="grid grid-cols-3 gap-1.5">
            {MAPS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => updateSettings({ mapId: m.id as MapId })}
                className={`rounded-xl py-1.5 px-2 text-center border text-[11px] font-bold transition cursor-pointer ${
                  room.settings.mapId === m.id
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {m.name}
              </button>
            ))}
          </div>

          {/* Minimalist Presets + Bot Quick Fill */}
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'balanced', label: 'Cân Bằng' },
              { id: 'classic', label: 'Cổ Điển' },
              { id: 'chaos', label: 'Hỗn Loạn' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => socket?.emit('room:preset', p.id)}
                className="rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 py-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Essential Toggle: Reveal Role on Death */}
          <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer rounded-xl bg-black/40 px-3 py-2 border border-white/10">
            <span>Hiện vai trò khi chết</span>
            <input
              type="checkbox"
              checked={room.settings.revealRoleOnDeath}
              onChange={(e) => updateSettings({ revealRoleOnDeath: e.target.checked })}
              className="accent-amber-500"
            />
          </label>

          {/* Compact Bot Row */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => socket?.emit('room:bot_add')}
              disabled={room.players.length >= room.settings.maxPlayers}
              className="rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 py-1.5 text-[11px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" /> +1 Bot
            </button>
            <button
              type="button"
              onClick={() => socket?.emit('room:bot_fill', room.settings.maxPlayers)}
              disabled={room.players.length >= room.settings.maxPlayers}
              className="rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 disabled:opacity-40 py-1.5 text-[11px] font-bold text-amber-200 cursor-pointer"
            >
              Đầy {room.settings.maxPlayers}
            </button>
            <button
              type="button"
              onClick={() => socket?.emit('room:bot_clear')}
              className="rounded-xl bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/30 py-1.5 text-[11px] font-bold text-rose-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" /> Xóa
            </button>
          </div>

          {/* Collapsible Advanced Settings (keeps Lobby ultra clean!) */}
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="w-full flex items-center justify-between rounded-xl bg-black/35 hover:bg-black/50 border border-white/10 px-3 py-1.5 text-[11px] font-bold text-slate-300 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
              Tùy chỉnh vai trò &amp; thời gian
            </span>
            {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showAdvanced && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                <label className="rounded-lg bg-black/45 border border-white/10 p-1.5">
                  <span className="text-slate-400 block">Mỗi lượt Đêm</span>
                  <input
                    type="number"
                    min={6}
                    max={30}
                    value={room.settings.turnDuration}
                    onChange={(e) => updateSettings({ turnDuration: Number(e.target.value) })}
                    className="w-full bg-transparent font-bold text-white text-xs focus:outline-none"
                  />
                </label>
                <label className="rounded-lg bg-black/45 border border-white/10 p-1.5">
                  <span className="text-slate-400 block">Thảo luận (s)</span>
                  <input
                    type="number"
                    min={20}
                    max={240}
                    value={room.settings.dayDuration}
                    onChange={(e) => updateSettings({ dayDuration: Number(e.target.value) })}
                    className="w-full bg-transparent font-bold text-white text-xs focus:outline-none"
                  />
                </label>
                <label className="rounded-lg bg-black/45 border border-white/10 p-1.5">
                  <span className="text-slate-400 block">Bỏ phiếu (s)</span>
                  <input
                    type="number"
                    min={15}
                    max={90}
                    value={room.settings.voteDuration}
                    onChange={(e) => updateSettings({ voteDuration: Number(e.target.value) })}
                    className="w-full bg-transparent font-bold text-white text-xs focus:outline-none"
                  />
                </label>
              </div>

              <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                {ROLE_ORDER.map((rid) => {
                  const def = ROLES[rid];
                  const qty = room.settings.roleDeck[rid] ?? 0;
                  return (
                    <div
                      key={rid}
                      className="flex items-center justify-between rounded-lg bg-black/40 px-2 py-1 text-xs border border-white/5"
                    >
                      <span className="font-semibold truncate" style={{ color: def.color }}>
                        {def.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => adjustRole(rid, -1)}
                          className="w-5 h-5 rounded bg-white/10 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-4 text-center font-bold">{qty}</span>
                        <button
                          type="button"
                          onClick={() => adjustRole(rid, 1)}
                          className="w-5 h-5 rounded bg-white/10 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick Host Kick/Transfer */}
              {room.players.length > 1 && (
                <div className="space-y-1 max-h-28 overflow-y-auto pr-1 pt-1 border-t border-white/10">
                  {room.players
                    .filter((p) => p.id !== myPlayerId)
                    .map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-[11px] px-1">
                        <span className="truncate text-slate-300">{p.displayName}</span>
                        <div className="flex gap-1">
                          {!p.isBot && (
                            <button
                              type="button"
                              onClick={() => socket?.emit('room:transfer_host', p.id)}
                              className="p-1 rounded bg-amber-500/20 text-amber-300 cursor-pointer"
                              title="Chuyển Chủ Phòng"
                            >
                              <Crown className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => socket?.emit('room:kick', p.id)}
                            className="p-1 rounded bg-rose-500/20 text-rose-300 cursor-pointer"
                            title="Mời ra"
                          >
                            <UserX className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleStartGame}
            disabled={room.players.length < 4}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:brightness-110 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 py-3 text-sm font-extrabold text-white shadow-lg cursor-pointer disabled:cursor-not-allowed"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {room.players.length < 4
                ? `Cần thêm ${4 - room.players.length} người`
                : `Bắt Đầu (${room.players.length} Người)`}
            </span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            socket?.emit('room:ready');
          }}
          className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold transition cursor-pointer ${
            me?.isReady
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
              : 'bg-gradient-to-r from-amber-500 to-rose-600 text-white'
          }`}
        >
          <Check className="w-4 h-4" />
          <span>{me?.isReady ? 'Đã Sẵn Sàng' : 'Nhấn Sẵn Sàng'}</span>
        </button>
      )}
    </div>
  );
}
