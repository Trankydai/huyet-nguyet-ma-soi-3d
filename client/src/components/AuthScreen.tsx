import { useState, type FormEvent } from 'react';
import { LogIn, Moon, Sparkles, UserPlus } from 'lucide-react';
import { STARTER_COINS } from '@werewolf/shared';
import { api } from '../lib/api';
import { sound } from '../lib/sound';
import { useGameStore } from '../store/useGameStore';
import { MenuBackdrop3D } from './three/MenuBackdrop3D';

export function AuthScreen() {
  const { setAuth, pushToast } = useGameStore();
  const [mode, setMode] = useState<'guest' | 'login' | 'register'>('guest');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      sound.playClick();
      if (mode === 'guest') {
        const res = await api.loginGuest(displayName);
        setAuth(res.token, res.profile);
        pushToast(`Chào mừng ${res.profile.displayName}! Tặng ${STARTER_COINS} Vàng khởi đầu.`, 'success');
      } else if (mode === 'login') {
        const res = await api.login({ username, password });
        setAuth(res.token, res.profile);
        pushToast(`Chào mừng trở lại, ${res.profile.displayName}!`, 'success');
      } else {
        const res = await api.register({ username, password, displayName: displayName || username });
        setAuth(res.token, res.profile);
        pushToast(`Tạo tài khoản thành công! Tặng ${STARTER_COINS} Vàng khởi đầu.`, 'success');
      }
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-6 overflow-hidden">
      {/* Live Full-Screen 3D Campfire Village & Animals Backdrop (Desktop Game Client feel!) */}
      <MenuBackdrop3D skinId="blood_king" petId="pet_capybara" />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Game Title Overlay */}
        <div className="lg:col-span-7 space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-black/55 backdrop-blur-md px-4 py-1.5 text-xs font-bold text-amber-200">
            <Moon className="w-3.5 h-3.5 text-rose-400" />
            <span>MA SÓI 3D NHẬP VAI • 4 – 16 NGƯỜI CHƠI</span>
          </div>
          <h1 className="font-display text-5xl md:text-6xl font-extrabold tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-orange-300 to-rose-400 drop-shadow-2xl">
            HUYẾT NGUYỆT
          </h1>
          <p className="text-sm md:text-base text-slate-200/90 max-w-lg leading-relaxed drop-shadow">
            Ngồi xuống chiếc ghế gỗ quanh đống lửa 3D ở góc nhìn thứ nhất, thảo luận bằng Micro thoại trực tiếp,
            hành động theo lượt từng vai trò chuẩn Agrou và sưu tầm Skin Động Vật cực dễ thương qua Rương Huyết Nguyệt.
          </p>
          <div className="flex flex-wrap gap-2 text-[11px] font-bold text-amber-200/90">
            <span className="rounded-xl bg-black/55 border border-white/10 px-3 py-1.5 backdrop-blur-md">
              🎥 Góc nhìn thứ nhất Agrou
            </span>
            <span className="rounded-xl bg-black/55 border border-white/10 px-3 py-1.5 backdrop-blur-md">
              🦫 Capybara • Mèo • Shiba • Husky 3D
            </span>
            <span className="rounded-xl bg-black/55 border border-white/10 px-3 py-1.5 backdrop-blur-md">
              🎙️ Voice Chat WebRTC + Đè Giữ Để Nói
            </span>
          </div>
        </div>

        {/* Right Sleek Game Login Panel */}
        <div className="lg:col-span-5 glass-panel rounded-3xl p-6 md:p-7 border-amber-400/30">
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-black/60 p-1 mb-5 border border-white/10">
            {[
              { id: 'guest', label: 'Vào Ngay' },
              { id: 'login', label: 'Đăng Nhập' },
              { id: 'register', label: 'Đăng Ký' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMode(t.id as 'guest' | 'login' | 'register')}
                className={`rounded-xl py-2 text-xs font-extrabold transition cursor-pointer ${
                  mode === t.id
                    ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'guest' ? (
              <div>
                <label className="block text-xs font-bold text-amber-200 mb-1.5">Tên nhân vật của bạn</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nhập tên (bỏ trống sẽ tạo ngẫu nhiên)"
                  maxLength={18}
                  className="w-full rounded-2xl bg-black/65 border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-bold text-amber-200 mb-1.5">Tên đăng nhập</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="chu_thuong_khong_dau"
                    className="w-full rounded-2xl bg-black/65 border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-bold text-amber-200 mb-1.5">Tên hiển thị</label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      maxLength={18}
                      placeholder="Tên quanh lửa trại"
                      className="w-full rounded-2xl bg-black/65 border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-amber-200 mb-1.5">Mật khẩu</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tối thiểu 4 ký tự"
                    className="w-full rounded-2xl bg-black/65 border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:brightness-110 py-3.5 text-sm font-extrabold text-white shadow-xl shadow-rose-900/40 transition cursor-pointer disabled:opacity-60"
            >
              {mode === 'register' ? (
                <UserPlus className="w-4 h-4" />
              ) : mode === 'guest' ? (
                <Sparkles className="w-4 h-4" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>
                {loading
                  ? 'Đang kết nối...'
                  : mode === 'guest'
                    ? 'Bắt Đầu Chơi Ngay'
                    : mode === 'login'
                      ? 'Đăng Nhập'
                      : `Tạo Tài Khoản (+${STARTER_COINS} Vàng)`}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
