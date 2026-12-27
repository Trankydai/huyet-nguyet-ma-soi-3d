import { useState, type FormEvent } from 'react';
import { Flame, LogIn, Moon, Sparkles, UserPlus, Users } from 'lucide-react';
import { api } from '../lib/api';
import { sound } from '../lib/sound';
import { useGameStore } from '../store/useGameStore';
import { WardrobePreview3D } from './three/WardrobePreview3D';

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
        pushToast(`Chào mừng ${res.profile.displayName}! Bạn nhận được 300 Vàng khởi đầu.`, 'success');
      } else if (mode === 'login') {
        const res = await api.login({ username, password });
        setAuth(res.token, res.profile);
        pushToast(`Chào mừng trở lại, ${res.profile.displayName}!`, 'success');
      } else {
        const res = await api.register({ username, password, displayName: displayName || username });
        setAuth(res.token, res.profile);
        pushToast(`Tạo tài khoản thành công! Tặng bạn 300 Vàng khởi đầu.`, 'success');
      }
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 md:p-8 relative overflow-hidden">
      {/* Subtle atmospheric moon glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[680px] h-[680px] rounded-full bg-rose-600/15 blur-[140px]" />
      <div className="pointer-events-none absolute bottom-0 right-0 w-[420px] h-[420px] rounded-full bg-amber-500/10 blur-[120px]" />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left Hero & Live 3D Showcase */}
        <div className="lg:col-span-7 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/35 bg-rose-950/40 px-3.5 py-1.5 text-xs font-semibold text-rose-200">
            <Moon className="w-3.5 h-3.5 text-rose-400" />
            <span>Ma Sói 3D Trực Tuyến • Tối đa 16 Người Chơi</span>
          </div>

          <div>
            <h1 className="font-display text-4xl md:text-5xl font-extrabold tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-rose-300 to-amber-400">
              HUYẾT NGUYỆT
            </h1>
            <p className="mt-2.5 text-slate-300 text-sm md:text-base leading-relaxed max-w-xl">
              Quây quần bên đống lửa 3D trong màn sương trăng đỏ. Hóa thân thành 12 vai trò huyền bí, đấu trí
              trực tuyến cùng 16 người chơi, tích lũy EXP &amp; Vàng để mở khóa trang phục và thú cưng 3D độc đáo.
            </p>
          </div>

          <WardrobePreview3D skinId="royal_vampire" petId="crystal_dragon" heightClass="h-64 md:h-72" />

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="glass-panel rounded-xl p-3">
              <Users className="w-5 h-5 mx-auto text-amber-400 mb-1" />
              <div className="text-sm font-bold text-white">4 – 16 Người</div>
              <div className="text-[11px] text-slate-400">Phòng Online &amp; Bot AI</div>
            </div>
            <div className="glass-panel rounded-xl p-3">
              <Flame className="w-5 h-5 mx-auto text-rose-400 mb-1" />
              <div className="text-sm font-bold text-white">12 Vai Trò Tarot</div>
              <div className="text-[11px] text-slate-400">3 Phe • Chuẩn Agrou</div>
            </div>
            <div className="glass-panel rounded-xl p-3">
              <Sparkles className="w-5 h-5 mx-auto text-cyan-400 mb-1" />
              <div className="text-sm font-bold text-white">Skin &amp; Thú Cưng 3D</div>
              <div className="text-[11px] text-slate-400">Cày EXP &amp; Đổi Vàng</div>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 md:p-7">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-950/70 p-1 mb-6 border border-slate-800">
            <button
              type="button"
              onClick={() => setMode('guest')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'guest'
                  ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Chơi Nhanh
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'login'
                  ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Đăng Nhập
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'register'
                  ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Đăng Ký
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'guest' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-amber-200/90 mb-1.5">
                    Tên hiển thị quanh lửa trại
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ví dụ: Thợ Săn Đêm (bỏ trống sẽ tạo ngẫu nhiên)"
                    maxLength={18}
                    className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Vào chơi ngay trong 2 giây! Tiến độ EXP, Vàng, Skin và Thú Cưng của bạn vẫn được lưu trực tiếp vào cơ sở dữ liệu.
                </p>
              </>
            )}

            {mode !== 'guest' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-amber-200/90 mb-1.5">Tên đăng nhập</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="chu_thuong_khong_dau"
                    className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-amber-200/90 mb-1.5">Tên hiển thị trong game</label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Tên bạn muốn mọi người thấy"
                      maxLength={18}
                      className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-amber-200/90 mb-1.5">Mật khẩu</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tối thiểu 4 ký tự"
                    className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:brightness-110 active:scale-[0.99] py-3.5 text-sm font-bold text-white shadow-lg shadow-rose-900/40 transition disabled:opacity-60 cursor-pointer"
            >
              {mode === 'register' ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>
                {loading
                  ? 'Đang kết nối...'
                  : mode === 'guest'
                    ? 'Bước Vào Làng Ngay'
                    : mode === 'login'
                      ? 'Đăng Nhập'
                      : 'Tạo Tài Khoản (+300 Vàng)'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
