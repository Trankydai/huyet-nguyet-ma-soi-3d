import { useState } from 'react';
import { Award, Check, Coins, Gift, PawPrint, Shirt, Sparkles } from 'lucide-react';
import { PETS, SKINS, TITLES, type CosmeticRarity } from '@werewolf/shared';
import { api } from '../lib/api';
import { sound } from '../lib/sound';
import { useGameStore } from '../store/useGameStore';
import { WardrobePreview3D } from './three/WardrobePreview3D';

const RARITY_STYLE: Record<CosmeticRarity, { label: string; cls: string }> = {
  common: { label: 'Phổ Thông', cls: 'bg-slate-700/80 text-slate-200 border-slate-500/40' },
  rare: { label: 'Hiếm', cls: 'bg-sky-900/80 text-sky-200 border-sky-400/40' },
  epic: { label: 'Sử Thi', cls: 'bg-fuchsia-900/80 text-fuchsia-200 border-fuchsia-400/50' },
  legendary: { label: 'Huyền Thoại', cls: 'bg-amber-900/80 text-amber-200 border-amber-400/60' },
};

export function ShopAndLocker() {
  const { profile, setProfile, setActiveTab, pushToast } = useGameStore();
  const [tab, setTab] = useState<'animal' | 'human' | 'pet' | 'title'>('animal');
  const [previewSkin, setPreviewSkin] = useState(profile?.equippedSkin ?? 'farmer_classic');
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

  const filteredSkins = SKINS.filter((s) => (tab === 'animal' ? s.category === 'animal' : s.category === 'human'));

  return (
    <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left Interactive 3D Showcase */}
      <div className="lg:col-span-4 space-y-4">
        <div className="glass-panel rounded-3xl p-5 sticky top-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">Phòng Thử Đồ 3D</div>
              <div className="text-lg font-extrabold text-white">{profile.displayName}</div>
            </div>
            <div className="flex items-center gap-1.5 rounded-xl bg-amber-950/75 border border-amber-400/40 px-3 py-1.5">
              <Coins className="w-4 h-4 text-amber-400" />
              <span className="font-extrabold text-amber-200 text-sm">{profile.coins.toLocaleString()}</span>
            </div>
          </div>

          <WardrobePreview3D skinId={previewSkin} petId={previewPet} heightClass="h-80" />

          <div className="rounded-xl bg-black/45 border border-white/10 p-3 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-400">Skin đang xem:</span>
              <span className="font-bold text-amber-200">{SKINS.find((s) => s.id === previewSkin)?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Thú cưng 3D:</span>
              <span className="font-bold text-cyan-300">{PETS.find((p) => p.id === previewPet)?.name}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Catalog */}
      <div className="lg:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-amber-200 flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-amber-400" />
              Tủ Đồ &amp; Cửa Hàng 3D
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              Chọn Skin Động Vật dễ thương (Capybara, Mèo, Shiba, Husky...) hoặc Nhân Vật 3D thật ngồi quanh lửa trại!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-black/50 p-1 border border-white/10">
            {[
              { id: 'animal', label: 'Động Vật (8)', icon: PawPrint },
              { id: 'human', label: 'Nhân Vật (8)', icon: Shirt },
              { id: 'pet', label: 'Thú Cưng (9)', icon: Sparkles },
              { id: 'title', label: 'Danh Hiệu', icon: Award },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as 'animal' | 'human' | 'pet' | 'title')}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    tab === item.id ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* SKINS GRID (ANIMALS + HUMANS) */}
        {(tab === 'animal' || tab === 'human') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {filteredSkins.map((skin) => {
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
                      <div>
                        <div className="font-bold text-sm text-white">{skin.name}</div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${rarity.cls}`}>
                            {rarity.label}
                          </span>
                          {skin.gachaOnly && (
                            <span className="rounded-md bg-fuchsia-500/20 border border-fuchsia-400/40 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-200">
                              Chỉ Quay Rương
                            </span>
                          )}
                        </div>
                      </div>
                      {equipped && (
                        <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          <Check className="w-3 h-3" /> Đang mặc
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300/90 leading-relaxed">{skin.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/10">
                    <div className="flex items-center gap-1 text-xs font-extrabold text-amber-300">
                      {skin.gachaOnly ? (
                        <span className="text-fuchsia-300 flex items-center gap-1">
                          <Gift className="w-3.5 h-3.5" /> Rương Huyết Nguyệt
                        </span>
                      ) : skin.price === 0 ? (
                        'Miễn phí'
                      ) : (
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
                        className="rounded-xl bg-white/10 hover:bg-white/20 disabled:bg-emerald-950/60 disabled:text-emerald-300 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        {equipped ? 'Đang dùng' : 'Trang bị'}
                      </button>
                    ) : skin.gachaOnly ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTab('gacha');
                        }}
                        className="rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:brightness-110 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        Đi Quay Rương
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === skin.id || profile.coins < skin.price}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleBuy('skin', skin.id);
                        }}
                        className="rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 hover:brightness-110 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                      <div>
                        <div className="font-bold text-sm text-white">{pet.name}</div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${rarity.cls}`}>
                            {rarity.label}
                          </span>
                          {pet.gachaOnly && (
                            <span className="rounded-md bg-fuchsia-500/20 border border-fuchsia-400/40 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-200">
                              Chỉ Quay Rương
                            </span>
                          )}
                        </div>
                      </div>
                      {equipped && (
                        <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          <Check className="w-3 h-3" /> Đang dẫn
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300/90 leading-relaxed">{pet.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/10">
                    <div className="flex items-center gap-1 text-xs font-extrabold text-amber-300">
                      {pet.gachaOnly ? (
                        <span className="text-fuchsia-300 flex items-center gap-1">
                          <Gift className="w-3.5 h-3.5" /> Rương Huyết Nguyệt
                        </span>
                      ) : pet.price === 0 ? (
                        'Mặc định'
                      ) : (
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
                        className="rounded-xl bg-white/10 hover:bg-white/20 disabled:bg-emerald-950/60 disabled:text-emerald-300 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        {equipped ? 'Đang dẫn' : 'Dẫn theo'}
                      </button>
                    ) : pet.gachaOnly ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTab('gacha');
                        }}
                        className="rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:brightness-110 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        Đi Quay Rương
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === pet.id || profile.coins < pet.price}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleBuy('pet', pet.id);
                        }}
                        className="rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:brightness-110 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed"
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

        {/* TITLES */}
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
                        className="rounded-xl bg-white/10 hover:bg-white/20 disabled:bg-emerald-950/60 disabled:text-emerald-300 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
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
