import { useState } from 'react';
import { Coins, Gift, Sparkles, Star } from 'lucide-react';
import {
  GACHA_MULTI_COST,
  GACHA_PITY_LIMIT,
  GACHA_SINGLE_COST,
  PETS,
  SKINS,
  type CosmeticRarity,
  type GachaDropResult,
} from '@werewolf/shared';
import { api } from '../lib/api';
import { sound } from '../lib/sound';
import { useGameStore } from '../store/useGameStore';
import { WardrobePreview3D } from './three/WardrobePreview3D';

const RARITY_BADGE: Record<CosmeticRarity, { label: string; border: string; bg: string; text: string }> = {
  common: { label: 'Phổ Thông', border: 'border-slate-500/50', bg: 'bg-slate-900/90', text: 'text-slate-200' },
  rare: { label: 'Hiếm', border: 'border-sky-400/60', bg: 'bg-sky-950/85', text: 'text-sky-200' },
  epic: { label: 'Sử Thi', border: 'border-fuchsia-400/70', bg: 'bg-fuchsia-950/85', text: 'text-fuchsia-200' },
  legendary: {
    label: 'Huyền Thoại',
    border: 'border-amber-400',
    bg: 'bg-gradient-to-b from-amber-900/80 to-rose-950/90',
    text: 'text-amber-200',
  },
};

export function GachaChestView() {
  const { profile, setProfile, pushToast } = useGameStore();
  const [rolling, setRolling] = useState(false);
  const [drops, setDrops] = useState<GachaDropResult[]>([]);
  const [showcaseIdx, setShowcaseIdx] = useState(0);

  if (!profile) return null;

  const exclusives = [
    ...SKINS.filter((s) => s.gachaOnly).map((s) => ({
      id: s.id,
      type: 'skin' as const,
      name: s.name,
      rarity: s.rarity,
      desc: s.description,
    })),
    ...PETS.filter((p) => p.gachaOnly).map((p) => ({
      id: p.id,
      type: 'pet' as const,
      name: p.name,
      rarity: p.rarity,
      desc: p.description,
    })),
  ];

  const featured = exclusives[showcaseIdx % exclusives.length];
  const previewSkin = featured.type === 'skin' ? featured.id : profile.equippedSkin;
  const previewPet = featured.type === 'pet' ? featured.id : profile.equippedPet;

  const handleRoll = async (count: 1 | 5) => {
    setRolling(true);
    setDrops([]);
    sound.playClick();
    try {
      const [res] = await Promise.all([
        api.rollGacha(count),
        new Promise((r) => setTimeout(r, 850)),
      ]);
      setProfile(res.profile);
      setDrops(res.drops);
      const hasHigh = res.drops.some((d) => d.rarity === 'legendary' || d.rarity === 'epic');
      sound.playGachaReveal(hasHigh);
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setRolling(false);
    }
  };

  const handleEquipDrop = async (drop: GachaDropResult) => {
    try {
      const res = await api.equipItem(drop.itemType, drop.itemId);
      sound.playClick();
      setProfile(res.profile);
      pushToast(`Đã trang bị ${drop.name}!`, 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const pityLeft = Math.max(1, GACHA_PITY_LIMIT - profile.gachaPity);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Featured Exclusive 3D Showcase */}
        <div className="lg:col-span-5 glass-panel rounded-3xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Độc Quyền Rương Huyết Nguyệt
              </div>
              <div className="text-lg font-extrabold text-white mt-0.5">{featured.name}</div>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${RARITY_BADGE[featured.rarity].border} ${RARITY_BADGE[featured.rarity].text}`}
            >
              {RARITY_BADGE[featured.rarity].label}
            </span>
          </div>

          <WardrobePreview3D skinId={previewSkin} petId={previewPet} heightClass="h-72" />

          <p className="text-xs text-slate-300">{featured.desc}</p>

          {/* Clickable Exclusive Carousel Chips */}
          <div className="flex flex-wrap gap-1.5">
            {exclusives.map((ex, i) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => setShowcaseIdx(i)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${
                  i === showcaseIdx
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {ex.name}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Mystery Chest Controls & Drop Reveal */}
        <div className="lg:col-span-7 glass-panel rounded-3xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-orange-300 to-rose-300 flex items-center gap-2">
                  <Gift className="w-6 h-6 text-amber-400" />
                  Rương Báu Huyết Nguyệt
                </h1>
                <p className="text-xs text-slate-300 mt-1">
                  Quay để săn các Skin &amp; Thú Cưng 3D độc quyền như <strong>Capybara Đội Quýt</strong>,{' '}
                  <strong>Đức Vua Huyết Nguyệt</strong>, <strong>Hồ Ly Lửa</strong>, <strong>Tuần Lộc Cổ Đại</strong>!
                </p>
              </div>
              <div className="flex items-center gap-1.5 rounded-2xl bg-amber-950/80 border border-amber-400/50 px-4 py-2">
                <Coins className="w-4 h-4 text-amber-400" />
                <span className="font-extrabold text-amber-200 text-sm">{profile.coins.toLocaleString()} Vàng</span>
              </div>
            </div>

            {/* Pity Counter & Rates */}
            <div className="rounded-2xl bg-black/45 border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-amber-200 flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  Bảo Hiểm Sử Thi / Huyền Thoại
                </span>
                <span className="font-mono text-amber-300 font-bold">
                  Còn {pityLeft} lượt ({profile.gachaPity}/{GACHA_PITY_LIMIT})
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-fuchsia-500 to-amber-400 transition-all duration-500"
                  style={{ width: `${(profile.gachaPity / GACHA_PITY_LIMIT) * 100}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-400 pt-1">
                <span className="text-amber-300 font-semibold">★ Huyền Thoại: 7%</span>
                <span className="text-fuchsia-300 font-semibold">★ Sử Thi: 17%</span>
                <span className="text-sky-300">Hiếm: 32%</span>
                <span>Phổ Thông: 44%</span>
                <span className="text-emerald-300">• Trùng hoàn 40–150 Vàng</span>
              </div>
            </div>

            {/* Spin Result Stage */}
            <div className="min-h-[190px] rounded-2xl bg-black/40 border border-white/10 p-4 flex items-center justify-center">
              {rolling ? (
                <div className="text-center space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-rose-600 flex items-center justify-center animate-spin shadow-lg shadow-amber-500/40">
                    <Sparkles className="w-7 h-7 text-white" />
                  </div>
                  <div className="font-display text-sm font-bold text-amber-200 tracking-wider animate-pulse">
                    ĐANG MỞ RƯƠNG HUYẾT NGUYỆT...
                  </div>
                </div>
              ) : drops.length === 0 ? (
                <div className="text-center space-y-1.5 text-slate-400">
                  <Gift className="w-10 h-10 mx-auto text-amber-500/50" />
                  <div className="text-sm font-semibold text-slate-200">Sẵn sàng thử vận may!</div>
                  <div className="text-xs">Nhấn nút bên dưới để mở 1 hoặc 5 Rương cùng lúc.</div>
                </div>
              ) : (
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {drops.map((d, idx) => {
                    const style = RARITY_BADGE[d.rarity];
                    return (
                      <div
                        key={`${d.itemId}_${idx}`}
                        className={`rounded-2xl border p-3 flex flex-col justify-between gap-2 ${style.border} ${style.bg}`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold uppercase">
                            <span className={style.text}>{style.label}</span>
                            <span className="text-slate-400">{d.itemType === 'skin' ? 'Skin 3D' : 'Thú Cưng'}</span>
                          </div>
                          <div className="font-bold text-sm text-white mt-1 leading-tight">{d.name}</div>
                          {d.isGachaExclusive && (
                            <span className="inline-block mt-1 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300">
                              ĐỘC QUYỀN RƯƠNG
                            </span>
                          )}
                        </div>
                        {d.isDuplicate ? (
                          <div className="text-[11px] font-bold text-amber-300">
                            Đã sở hữu • Hoàn +{d.refundCoins} Vàng
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleEquipDrop(d)}
                            className="w-full rounded-lg bg-white/15 hover:bg-white/25 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Trang bị ngay
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Roll Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={rolling || profile.coins < GACHA_SINGLE_COST}
              onClick={() => void handleRoll(1)}
              className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-110 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 py-3.5 text-sm font-extrabold text-white shadow-lg cursor-pointer disabled:cursor-not-allowed"
            >
              <Sparkles className="w-4 h-4" />
              <span>Quay 1 Lượt ({GACHA_SINGLE_COST} Vàng)</span>
            </button>
            <button
              type="button"
              disabled={rolling || profile.coins < GACHA_MULTI_COST}
              onClick={() => void handleRoll(5)}
              className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-600 via-rose-600 to-amber-500 hover:brightness-110 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 py-3.5 text-sm font-extrabold text-white shadow-lg cursor-pointer disabled:cursor-not-allowed"
            >
              <Gift className="w-4 h-4" />
              <span>Quay 5 Lượt ({GACHA_MULTI_COST} Vàng • Tiết kiệm 50)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
