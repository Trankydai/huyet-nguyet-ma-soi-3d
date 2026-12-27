import { BookOpen, Coins, Gift, LogOut, Moon, ShoppingBag, Trophy, Users, Volume2, VolumeX } from 'lucide-react';
import { getTitleById } from '@werewolf/shared';
import { api } from '../lib/api';
import { disconnectSocket } from '../lib/socket';
import { sound } from '../lib/sound';
import { useGameStore, type ActiveTab } from '../store/useGameStore';

export function TopNavbar() {
  const {
    profile,
    activeTab,
    setActiveTab,
    setProfile,
    logout,
    connected,
    pushToast,
    soundEnabled,
    toggleSound,
  } = useGameStore();

  if (!profile) return null;

  const titleDef = getTitleById(profile.equippedTitle);
  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpForNextLevel)) * 100));

  const handleClaimDaily = async () => {
    try {
      const res = await api.claimDailyBonus();
      sound.playCoinChime();
      setProfile(res.profile);
      pushToast(`Nhận thưởng điểm danh +${res.coinsGranted} Vàng thành công!`, 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof Users }> = [
    { id: 'lobby', label: 'Sảnh Phòng', icon: Users },
    { id: 'shop', label: 'Cửa Hàng 3D', icon: ShoppingBag },
    { id: 'roles', label: '12 Vai Trò', icon: BookOpen },
    { id: 'profile', label: 'Hồ Sơ & BXH', icon: Trophy },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-amber-500/15 bg-[#0c0a18]/90 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => setActiveTab('lobby')}
          className="flex items-center gap-2.5 text-left cursor-pointer group"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-600 to-amber-500 flex items-center justify-center shadow-lg shadow-rose-900/40 group-hover:scale-105 transition">
            <Moon className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-display text-base font-extrabold tracking-wider text-amber-200 leading-none">
              HUYẾT NGUYỆT
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-0.5">
              <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
              <span>{connected ? 'Trực tuyến' : 'Đang kết nối...'}</span>
            </div>
          </div>
        </button>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 rounded-xl bg-slate-950/70 p-1 border border-slate-800/80">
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
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-amber-500/90 to-rose-600/90 text-white shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Economy & Quick Actions */}
        <div className="flex items-center gap-2.5">
          {profile.canClaimDaily && (
            <button
              type="button"
              onClick={handleClaimDaily}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white shadow-lg shadow-emerald-950/50 animate-pulse cursor-pointer"
              title="Nhận +100 Vàng điểm danh hàng ngày"
            >
              <Gift className="w-3.5 h-3.5" />
              <span className="hidden md:inline">+100 Vàng</span>
            </button>
          )}

          {/* Coins */}
          <div className="flex items-center gap-1.5 rounded-xl bg-amber-950/60 border border-amber-500/35 px-3 py-1.5">
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-extrabold text-amber-200">{profile.coins.toLocaleString()}</span>
          </div>

          {/* Mini Level + XP */}
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="hidden sm:flex flex-col items-end rounded-xl bg-slate-900/80 border border-slate-700/70 px-3 py-1 hover:border-amber-400/50 transition cursor-pointer"
          >
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-bold text-white">{profile.displayName}</span>
              <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-300">
                Lv.{profile.level}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[10px]" style={{ color: titleDef.color }}>
                {titleDef.name}
              </span>
              <div className="w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-rose-500"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              toggleSound();
              sound.enabled = !soundEnabled;
            }}
            className="p-2 rounded-xl bg-slate-900/80 border border-slate-800 text-slate-300 hover:text-amber-300 transition cursor-pointer"
            title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              disconnectSocket();
              logout();
            }}
            className="p-2 rounded-xl bg-slate-900/80 border border-slate-800 text-slate-400 hover:text-rose-400 transition cursor-pointer"
            title="Đăng xuất"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
