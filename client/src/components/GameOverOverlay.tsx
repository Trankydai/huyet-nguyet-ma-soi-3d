import { Coins, Crown, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { ROLES, type RoomStateSnapshot } from '@werewolf/shared';

interface GameOverOverlayProps {
  room: RoomStateSnapshot;
  myPlayerId: string | null;
  isHost: boolean;
  onReturnLobby: () => void;
  onLeaveRoom: () => void;
}

export function GameOverOverlay({
  room,
  myPlayerId,
  isHost,
  onReturnLobby,
  onLeaveRoom,
}: GameOverOverlayProps) {
  const myReward = room.rewards.find((r) => r.playerId === myPlayerId);
  const xpPct = myReward
    ? Math.min(100, Math.round((myReward.newXp / Math.max(1, myReward.xpForNextLevel)) * 100))
    : 0;

  const bannerGradient =
    room.winnerFaction === 'werewolf'
      ? 'from-rose-700 via-red-700 to-amber-700'
      : room.winnerFaction === 'village'
        ? 'from-emerald-600 via-teal-600 to-cyan-600'
        : 'from-purple-600 via-fuchsia-600 to-amber-500';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 overflow-y-auto">
      <div className="glass-panel w-full max-w-4xl rounded-3xl overflow-hidden my-auto border border-amber-400/35">
        {/* Victory Banner */}
        <div className={`bg-gradient-to-r ${bannerGradient} px-6 py-6 text-center space-y-1.5`}>
          <Trophy className="w-10 h-10 mx-auto text-amber-200 drop-shadow" />
          <h2 className="font-display text-2xl md:text-3xl font-extrabold text-white tracking-wide drop-shadow">
            {room.winnerTitle || 'TRẬN ĐẤU KẾT THÚC'}
          </h2>
          <p className="text-xs md:text-sm text-white/90 max-w-2xl mx-auto">{room.winnerSubtitle}</p>
        </div>

        <div className="p-5 md:p-6 space-y-5">
          {/* Personal XP & Coins Reward Card */}
          {myReward && (
            <div className="rounded-2xl bg-gradient-to-r from-amber-950/60 via-slate-900/90 to-rose-950/50 border border-amber-400/35 p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Phần Thưởng Của Bạn
                  </span>
                  {myReward.leveledUp && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 text-slate-950 px-2.5 py-0.5 text-[11px] font-extrabold animate-bounce">
                      <Sparkles className="w-3 h-3" /> LÊN CẤP {myReward.newLevel}!
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-4 text-sm font-extrabold">
                  <span className="text-cyan-300">+{myReward.xpEarned} EXP</span>
                  <span className="flex items-center gap-1 text-amber-300">
                    <Coins className="w-4 h-4 text-amber-400" /> +{myReward.coinsEarned} Vàng
                  </span>
                  <span className="text-xs font-medium text-slate-400">
                    (Tổng Vàng: {myReward.newCoins.toLocaleString()})
                  </span>
                </div>
              </div>

              <div className="w-full sm:w-56 space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-bold text-amber-200">Cấp {myReward.newLevel}</span>
                  <span className="text-slate-300">
                    {myReward.newXp}/{myReward.xpForNextLevel} XP
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-950 border border-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-700"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* All Players Role Reveal Table */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
              Danh Tính Toàn Bộ Người Chơi ({room.rewards.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
              {room.rewards.map((r) => {
                const role = ROLES[r.role];
                return (
                  <div
                    key={r.playerId}
                    className={`flex items-center gap-2.5 rounded-xl p-2 border ${
                      r.won
                        ? 'bg-emerald-950/35 border-emerald-500/35'
                        : 'bg-slate-900/75 border-slate-800'
                    }`}
                  >
                    <img
                      src={role.image}
                      alt={role.name}
                      className="w-10 h-13 rounded-lg object-cover border border-amber-400/30 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                        {r.won && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        <span className="truncate">{r.displayName}</span>
                      </div>
                      <div className="text-[11px] font-semibold" style={{ color: role.color }}>
                        {role.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {r.survived ? 'Sống sót' : 'Đã ngã xuống'} • +{r.xpEarned} XP • +{r.coinsEarned} Vàng
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onLeaveRoom}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Rời Khỏi Phòng
            </button>
            {isHost ? (
              <button
                type="button"
                onClick={onReturnLobby}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 hover:brightness-110 px-5 py-2.5 text-sm font-bold text-white shadow-lg cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Mở Ván Mới (Phòng Chờ)
              </button>
            ) : (
              <span className="text-xs text-slate-400 italic">Đang chờ Chủ Phòng mở lại phòng chờ...</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
