import { useState } from 'react';
import { Award, Check, Coins, PawPrint, Shirt, Sparkles } from 'lucide-react';
import { PETS, SKINS, TITLES, type CosmeticRarity } from '@werewolf/shared';
import { api } from '../lib/api';
import { sound } from '../lib/sound';
import { useGameStore } from '../store/useGameStore';
import { WardrobePreview3D } from './three/WardrobePreview3D';

const RARITY_STYLE: Record<CosmeticRarity, { label: string; cls: string }> = {
  common: { label: 'Phổ Thông', cls: 'bg-slate-700/80 text-slate-200 border-slate-500/40' },
  rare: { label: 'Hiếm', cls: 'bg-sky-900/80 text-sky-200 border-sky-400/40' },
  epic: { label: 'Sử Thi', cls: 'bg-purple-900/80 text-purple-200 border-purple-400/50' },
  legendary: { label: 'Huyền Thoại', cls: 'bg-amber-900/80 text-amber-200 border-amber-400/60' },
};

export function ShopAndLocker() {
  const { profile, setProfile, pushToast } = useGameStore();
  const [tab, setTab] = useState<'skin' | 'pet' | 'title'>('skin');
  const [previewSkin, setPreviewSkin] = useState(profile?.equippedSkin ?? 'villager_classic');
  const [previewPet, setPreviewPet] = useState(profile?.equippedPet ?? 'none');
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!profile) return null;

  const handleBuy = async (itemType: 'skin' | 'pet' | 'title', itemId: string) => {
    setBusyId(itemId);
    try {
      const res = await api.buyItem(itemType, itemId);
      sound.playCoinChime();
      setProfile(res.profile);
      if (itemType === 'skin') setPreviewSkin(itemId);
      if (itemType === 'pet') setPreviewPet(itemId);
      pushToast('Mua và trang bị thành công!', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleEquip = async (itemType: 'skin' | 'pet' | 'title', itemId: string) => {
    setBusyId(itemId);
    try {
      const res = await api.equipItem(itemType, itemId);
      sound.playClick();
      setProfile(res.profile);
      if (itemType === 'skin') setPreviewSkin(itemId);
      if (itemType === 'pet') setPreviewPet(itemId);
      pushToast('Đã cập nhật trang bị 3D!', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Interactive 3D Showcase */}
      <div className="lg:col-span-4 space-y-4">
        <div className="glass-panel rounded-2xl p-5 sticky top-20 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Phòng Thử Đồ 3D</div>
              <div className="text-lg font-extrabold text-white">{profile.displayName}</div>
            </div>
            <div className="flex items-center gap-1.5 rounded-xl bg-amber-950/70 border border-amber-400/40 px-3 py-1.5">
              <Coins className="w-4 h-4 text-amber-400" />
              <span className="font-extrabold text-amber-200 text-sm">{profile.coins.toLocaleString()}</span>
            </div>
          </div>

          <WardrobePreview3D skinId={previewSkin} petId={previewPet} heightClass="h-80" />

          <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-400">Skin đang xem:</span>
              <span className="font-bold text-amber-200">{SKINS.find((s) => s.id === previewSkin)?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Thú cưng 3D:</span>
              <span className="font-bold text-cyan-300">{PETS.find((p) => p.id === previewPet)?.name}</span>
            </div>
            <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800">
              Nhấn vào bất kỳ trang phục hoặc thú cưng nào bên phải để xem thử mô hình 3D xoay 360° trước khi mua!
            </p>
          </div>
        </div>
      </div>

      {/* Right Catalog */}
      <div className="lg:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-amber-200 flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-amber-400" />
              Cửa Hàng Trang Phục &amp; Thú Cưng 3D
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Kiếm Vàng từ các trận đấu Ma Sói và điểm danh hàng ngày để sưu tầm skin &amp; thú cưng nổi bật quanh lửa trại!
            </p>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-slate-900/90 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => setTab('skin')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                tab === 'skin' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Shirt className="w-3.5 h-3.5" />
              Skin Nhân Vật ({SKINS.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('pet')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                tab === 'pet' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <PawPrint className="w-3.5 h-3.5" />
              Thú Cưng 3D ({PETS.length - 1})
            </button>
            <button
              type="button"
              onClick={() => setTab('title')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                tab === 'title' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              Danh Hiệu ({TITLES.length})
            </button>
          </div>
        </div>

        {/* SKINS GRID */}
        {tab === 'skin' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {SKINS.map((skin) => {
              const owned = profile.ownedSkins.includes(skin.id);
              const equipped = profile.equippedSkin === skin.id;
              const isViewing = previewSkin === skin.id;
              const rarity = RARITY_STYLE[skin.rarity];
              return (
                <div
                  key={skin.id}
                  onClick={() => setPreviewSkin(skin.id)}
                  className={`glass-panel rounded-2xl p-4 flex flex-col justify-between gap-3 transition cursor-pointer ${
                    isViewing ? 'ring-2 ring-amber-400 border-amber-400/60' : 'hover:border-amber-500/40'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-10 h-10 rounded-xl border border-white/20 shadow-inner shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${skin.primaryColor}, ${skin.secondaryColor})`,
                          }}
                        />
                        <div>
                          <div className="font-bold text-sm text-white">{skin.name}</div>
                          <span className={`inline-block mt-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${rarity.cls}`}>
                            {rarity.label}
                          </span>
                        </div>
                      </div>
                      {equipped && (
                        <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          <Check className="w-3 h-3" /> Đang mặc
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{skin.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                    <div className="flex items-center gap-1 text-xs font-extrabold text-amber-300">
                      {skin.price === 0 ? 'Miễn phí' : (
                        <>
                          <Coins className="w-3.5 h-3.5 text-amber-400" />
                          <span>{skin.price} Vàng</span>
                        </>
                      )}
                    </div>

                    {owned ? (
                      <button
                        type="button"
                        disabled={equipped || busyId === skin.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleEquip('skin', skin.id);
                        }}
                        className="rounded-xl bg-slate-800 hover:bg-slate-700 disabled:bg-emerald-950/60 disabled:text-emerald-300 px-3.5 py-1.5 text-xs font-bold text-white transition cursor-pointer disabled:cursor-default"
                      >
                        {equipped ? 'Đang dùng' : 'Trang bị'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === skin.id || profile.coins < skin.price}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleBuy('skin', skin.id);
                        }}
                        className="rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 hover:brightness-110 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 px-4 py-1.5 text-xs font-bold text-white transition cursor-pointer disabled:cursor-not-allowed"
                      >
                        {profile.coins < skin.price ? 'Thiếu Vàng' : 'Mua Ngay'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* PETS GRID */}
        {tab === 'pet' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {PETS.map((pet) => {
              const owned = profile.ownedPets.includes(pet.id);
              const equipped = profile.equippedPet === pet.id;
              const isViewing = previewPet === pet.id;
              const rarity = RARITY_STYLE[pet.rarity];
              return (
                <div
                  key={pet.id}
                  onClick={() => setPreviewPet(pet.id)}
                  className={`glass-panel rounded-2xl p-4 flex flex-col justify-between gap-3 transition cursor-pointer ${
                    isViewing ? 'ring-2 ring-cyan-400 border-cyan-400/60' : 'hover:border-cyan-500/40'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-10 h-10 rounded-xl border border-white/20 flex items-center justify-center shadow-inner shrink-0"
                          style={{
                            background: `radial-gradient(circle, ${pet.glowColor}, ${pet.bodyColor})`,
                          }}
                        >
                          <PawPrint className="w-5 h-5 text-white drop-shadow" />
                        </div>
                        <div>
                          <div className="font-bold text-sm text-white">{pet.name}</div>
                          <span className={`inline-block mt-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${rarity.cls}`}>
                            {rarity.label}
                          </span>
                        </div>
                      </div>
                      {equipped && (
                        <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          <Check className="w-3 h-3" /> Đang dẫn
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{pet.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                    <div className="flex items-center gap-1 text-xs font-extrabold text-amber-300">
                      {pet.price === 0 ? 'Mặc định' : (
                        <>
                          <Coins className="w-3.5 h-3.5 text-amber-400" />
                          <span>{pet.price} Vàng</span>
                        </>
                      )}
                    </div>

                    {owned ? (
                      <button
                        type="button"
                        disabled={equipped || busyId === pet.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleEquip('pet', pet.id);
                        }}
                        className="rounded-xl bg-slate-800 hover:bg-slate-700 disabled:bg-emerald-950/60 disabled:text-emerald-300 px-3.5 py-1.5 text-xs font-bold text-white transition cursor-pointer disabled:cursor-default"
                      >
                        {equipped ? 'Đang dẫn' : 'Dẫn theo'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === pet.id || profile.coins < pet.price}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleBuy('pet', pet.id);
                        }}
                        className="rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:brightness-110 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 px-4 py-1.5 text-xs font-bold text-white transition cursor-pointer disabled:cursor-not-allowed"
                      >
                        {profile.coins < pet.price ? 'Thiếu Vàng' : 'Mua Thú Cưng'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TITLES LIST */}
        {tab === 'title' && (
          <div className="space-y-3">
            {TITLES.map((t) => {
              const owned = profile.ownedTitles.includes(t.id);
              const equipped = profile.equippedTitle === t.id;
              const levelLocked = profile.level < t.minLevel;
              return (
                <div key={t.id} className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-base" style={{ color: t.color }}>
                      ✦ {t.name}
                    </div>
                    <div className="text-xs text-slate-400">
                      Yêu cầu: Cấp {t.minLevel} {levelLocked ? `(Hiện tại: Lv.${profile.level})` : '✓'}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-amber-300">
                      {t.price === 0 ? 'Miễn phí' : `${t.price} Vàng`}
                    </span>
                    {owned ? (
                      <button
                        type="button"
                        disabled={equipped || busyId === t.id}
                        onClick={() => void handleEquip('title', t.id)}
                        className="rounded-xl bg-slate-800 hover:bg-slate-700 disabled:bg-emerald-950/60 disabled:text-emerald-300 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        {equipped ? 'Đang đeo' : 'Đeo Danh Hiệu'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={levelLocked || profile.coins < t.price || busyId === t.id}
                        onClick={() => void handleBuy('title', t.id)}
                        className="rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                      >
                        {levelLocked ? `Cần Lv.${t.minLevel}` : profile.coins < t.price ? 'Thiếu Vàng' : 'Mở Khóa'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
