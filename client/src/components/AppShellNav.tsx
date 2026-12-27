import { BookOpen, Coins, Gift, LogOut, Moon, Play, ShoppingBag, Trophy } from 'lucide-react';
import { DAILY_BONUS_COINS, getTitleById } from '@werewolf/shared';
import { api } from '../lib/api';
import { disconnectSocket } from '../lib/socket';
import { sound } from '../lib/sound';
import { useGameStore, type ActiveTab } from '../store/useGameStore';

/**
 * Full-Screen Desktop Game Client Shell Navigation (replaces generic web navbar!)
 * Floating frosted obsidian-gold Game Dock on the left + compact Player Currency HUD at top-right.
 */
export function AppShellNav() {
  const { profile, activeTab, setActiveTab, setProfile, logout, connected, pushToast } = useGameStore();
  if (!profile) return null;

  const titleDef = getTitleById(profile.equippedTitle);
  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpForNextLevel)) * 100));

  const handleClaimDaily = async () => {
    try {
      const res = await api.claimDailyBonus();
      sound.playCoinChime();
      setProfile(res.profile);
      pushToast(`Nhận thưởng điểm danh +${res.coinsGranted} Vàng!`, 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof Play; badge?: string }> = [
    { id: 'lobby', label: 'Chơi Ngay', icon: Play },
    { id: 'shop', label: 'Tủ Đồ 3D', icon: ShoppingBag },
    { id: 'gacha', label: 'Quay Rương', icon: Gift, badge: 'HOT' },
    { id: 'roles', label: '12 Vai Trò', icon: BookOpen },
    { id: 'profile', label: 'Hồ Sơ', icon: Trophy },
  ];

  return (
    <>
      {/* TOP BAR: Game Logo Left + Compact Currency & Profile Right (floating seamlessly over live 3D world) */}
      <header className="relative z-20 flex items-center justify-between px-4 md:px-6 pt-4 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('lobby')}
          className="flex items-center gap-3 text-left cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-600 via-orange-500 to-amber-400 flex items-center justify-center shadow-lg shadow-rose-900/50 group-hover:scale-105 transition">
            <Moon className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-display text-lg font-extrabold tracking-widest text-amber-200 leading-none">
              HUYẾT NGUYỆT
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-300/80 mt-1">
              <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
              <span>Ma Sói 3D Client • {connected ? 'Online' : 'Đang kết nối'}</span>
            </div>
          </div>
        </button>

        {/* Center/Top Game Client Pill Menu (mobile & desktop crisp navigation) */}
        <nav className="hidden md:flex items-center gap-1 rounded-2xl bg-black/55 backdrop-blur-xl p-1.5 border border-white/10 shadow-xl">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  sound.playClick();
                  setActiveTab(item.id);
                }}
                className={`relative flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold tracking-wide transition cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white shadow-lg shadow-rose-900/40'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.badge && (
                  <span className="rounded bg-amber-300 text-slate-950 px-1 py-0.2 text-[9px] font-black">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Compact Player HUD */}
        <div className="flex items-center gap-2">
          {profile.canClaimDaily && (
            <button
              type="button"
              onClick={handleClaimDaily}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-extrabold text-white shadow-lg animate-pulse cursor-pointer"
              title={`Nhận thưởng điểm danh +${DAILY_BONUS_COINS} Vàng`}
            >
              <Gift className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">+{DAILY_BONUS_COINS} Vàng</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('gacha')}
            className="flex items-center gap-1.5 rounded-xl bg-black/60 backdrop-blur-md border border-amber-400/40 px-3 py-2 hover:border-amber-300 transition cursor-pointer"
          >
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-extrabold text-amber-200">{profile.coins.toLocaleString()}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="hidden sm:flex flex-col items-end rounded-xl bg-black/60 backdrop-blur-md border border-white/10 px-3 py-1.5 hover:border-amber-400/50 transition cursor-pointer"
          >
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-extrabold text-white">{profile.displayName}</span>
              <span className="rounded bg-amber-500/20 px-1.5 text-[10px] font-extrabold text-amber-300">
                Lv.{profile.level}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[10px]" style={{ color: titleDef.color }}>
                {titleDef.name}
              </span>
              <div className="w-14 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-amber-400 to-rose-500" style={{ width: `${xpPct}%` }} />
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              disconnectSocket();
              logout();
            }}
            aria-label="Đăng xuất"
            className="p-2.5 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 text-slate-300 hover:text-rose-400 cursor-pointer"
            title="Đăng xuất"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Bottom Game Dock */}
      <nav className="md:hidden fixed bottom-3 left-3 right-3 z-30 flex items-center justify-around rounded-2xl bg-black/80 backdrop-blur-xl p-1.5 border border-white/15">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10px] font-bold cursor-pointer ${
                active ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
