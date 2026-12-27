import { useEffect, useState } from 'react';
import { Award, Coins, Crown, Edit3, History, Shield, Skull, Sparkles, Trophy } from 'lucide-react';
import { MAPS, ROLES, getTitleById } from '@werewolf/shared';
import { api, type LeaderboardEntry, type MatchHistoryEntry } from '../lib/api';
import { useGameStore } from '../store/useGameStore';
import { WardrobePreview3D } from './three/WardrobePreview3D';

export function ProfileLeaderboard() {
  const { profile, setProfile, pushToast } = useGameStore();
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [history, setHistory] = useState<MatchHistoryEntry[]>([]);
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState(profile?.displayName ?? '');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([api.getLeaderboard(), api.getMyHistory()])
      .then(([lb, hist]) => {
        if (!active) return;
        setLeaderboard(lb.entries);
        setHistory(hist.history);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!profile) return null;

  const titleDef = getTitleById(profile.equippedTitle);
  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpForNextLevel)) * 100));
  const winRate = profile.gamesPlayed > 0 ? Math.round((profile.gamesWon / profile.gamesPlayed) * 100) : 0;

  const handleSaveName = async () => {
    try {
      const res = await api.updateDisplayName(newName);
      setProfile(res.profile);
      setEditingName(false);
      pushToast('Đổi tên hiển thị thành công!', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Profile Overview */}
      <div className="lg:col-span-5 space-y-5">
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              {editingName ? (
                <div className="flex items-center gap-2">
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    maxLength={18}
                    className="rounded-lg bg-slate-900 border border-amber-400 px-2.5 py-1 text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveName()}
                    className="rounded-lg bg-amber-500 text-slate-950 font-bold px-2.5 py-1 text-xs cursor-pointer"
                  >
                    Lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    className="rounded-lg bg-slate-800 text-slate-300 px-2 py-1 text-xs cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-extrabold text-white">{profile.displayName}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setNewName(profile.displayName);
                      setEditingName(true);
                    }}
                    className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-amber-300 cursor-pointer"
                    title="Đổi tên hiển thị"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="text-xs font-bold" style={{ color: titleDef.color }}>
                ✦ {titleDef.name}
              </div>
            </div>

            <div className="text-right">
              <div className="inline-flex items-center gap-1 rounded-xl bg-amber-500/20 border border-amber-400/40 px-3 py-1 text-xs font-extrabold text-amber-300">
                <Award className="w-3.5 h-3.5" /> Cấp {profile.level}
              </div>
            </div>
          </div>

          <WardrobePreview3D skinId={profile.equippedSkin} petId={profile.equippedPet} heightClass="h-56" />

          {/* XP Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400 font-medium">Kinh nghiệm (EXP)</span>
              <span className="font-bold text-amber-300">
                {profile.xp} / {profile.xpForNextLevel} XP ({xpPct}%)
              </span>
            </div>
            <div className="h-3 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-all duration-500"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
              <div className="text-lg font-extrabold text-white">{profile.gamesPlayed}</div>
              <div className="text-[10px] text-slate-400">Số ván</div>
            </div>
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
              <div className="text-lg font-extrabold text-emerald-400">{winRate}%</div>
              <div className="text-[10px] text-slate-400">Tỉ lệ thắng</div>
            </div>
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
              <div className="text-lg font-extrabold text-amber-300 flex items-center justify-center gap-1">
                <Coins className="w-4 h-4" />
                {profile.coins}
              </div>
              <div className="text-[10px] text-slate-400">Vàng hiện có</div>
            </div>
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
              <div className="text-lg font-extrabold text-cyan-300">
                {profile.ownedSkins.length + profile.ownedPets.length - 1}
              </div>
              <div className="text-[10px] text-slate-400">Skin &amp; Pet</div>
            </div>
          </div>

          {/* Faction Breakdown */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/25 p-2.5 flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <div className="font-bold text-white">{profile.villageWins}</div>
                <div className="text-[10px] text-emerald-300/80">Thắng Dân</div>
              </div>
            </div>
            <div className="rounded-xl bg-rose-950/40 border border-rose-500/25 p-2.5 flex items-center gap-2">
              <Skull className="w-4 h-4 text-rose-400 shrink-0" />
              <div>
                <div className="font-bold text-white">{profile.wolfWins}</div>
                <div className="text-[10px] text-rose-300/80">Thắng Sói</div>
              </div>
            </div>
            <div className="rounded-xl bg-sky-950/40 border border-sky-500/25 p-2.5 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <div className="font-bold text-white">{profile.soloWins}</div>
                <div className="text-[10px] text-sky-300/80">Thắng Solo</div>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Match History */}
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-amber-200 flex items-center gap-2">
            <History className="w-4 h-4 text-amber-400" />
            Lịch Sử Trận Đấu Gần Đây
          </h3>
          {loading ? (
            <div className="text-xs text-slate-400 py-4 text-center">Đang tải...</div>
          ) : history.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">
              Bạn chưa hoàn thành trận đấu nào. Hãy tham gia một phòng để tích lũy EXP &amp; Vàng!
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {history.map((m) => {
                const role = ROLES[m.roleId as keyof typeof ROLES];
                const map = MAPS.find((mp) => mp.id === m.mapId);
                return (
                  <div
                    key={m.matchId}
                    className={`rounded-xl p-3 border text-xs flex items-center justify-between gap-2 ${
                      m.won
                        ? 'bg-emerald-950/30 border-emerald-500/30'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`font-bold ${m.won ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {m.won ? 'CHIẾN THẮNG' : 'THẤT BẠI'}
                        </span>
                        <span className="text-slate-300">• {role?.name ?? m.roleId}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {map?.name} • {m.playerCount} người • {Math.floor(m.durationSec / 60)}p {m.durationSec % 60}s
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-amber-300 font-bold">+{m.coinsEarned} Vàng</div>
                      <div className="text-[11px] text-cyan-300">+{m.xpEarned} EXP</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Global Leaderboard */}
      <div className="lg:col-span-7 glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-xl font-extrabold text-amber-200 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              Bảng Xếp Hạng Làng Huyết Nguyệt
            </h2>
            <p className="text-xs text-slate-400">Xếp hạng theo Cấp độ, số trận thắng và tổng kinh nghiệm.</p>
          </div>
        </div>

        <div className="space-y-2">
          {leaderboard.map((entry, idx) => {
            const isMe = entry.id === profile.id;
            const tDef = getTitleById(entry.equippedTitle);
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border transition ${
                  isMe
                    ? 'bg-amber-500/15 border-amber-400/50'
                    : 'bg-slate-900/75 border-slate-800/80'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold ${
                      idx === 0
                        ? 'bg-amber-400 text-slate-950'
                        : idx === 1
                          ? 'bg-slate-300 text-slate-950'
                          : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {idx === 0 ? <Crown className="w-4 h-4" /> : idx + 1}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <span>{entry.displayName}</span>
                      {isMe && (
                        <span className="text-[10px] rounded bg-amber-500/25 px-1.5 py-0.5 text-amber-200">
                          Bạn
                        </span>
                      )}
                    </div>
                    <div className="text-[11px]" style={{ color: tDef.color }}>
                      {tDef.name}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-right text-xs">
                  <div>
                    <div className="font-extrabold text-amber-300">Lv.{entry.level}</div>
                    <div className="text-[10px] text-slate-400">{entry.xp} XP</div>
                  </div>
                  <div className="w-20">
                    <div className="font-bold text-emerald-400">{entry.gamesWon} thắng</div>
                    <div className="text-[10px] text-slate-400">
                      {entry.gamesPlayed} ván ({entry.winRate}%)
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
