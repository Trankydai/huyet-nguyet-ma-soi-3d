import { useState } from 'react';
import { BookOpen, Shield, Skull, Sparkles } from 'lucide-react';
import { ROLES, ROLE_ORDER, type Faction } from '@werewolf/shared';

export function RoleEncyclopedia() {
  const [filter, setFilter] = useState<'all' | Faction>('all');

  const roles = ROLE_ORDER.map((id) => ROLES[id]).filter(
    (r) => filter === 'all' || r.faction === filter
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-amber-200 flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-amber-400" />
            Bách Khoa 12 Lá Bài Vai Trò Tarot
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Bộ bài độc bản thiết kế riêng cho Huyết Nguyệt — tham khảo cơ chế cân bằng chuẩn Agrou cho 4 đến 16 người chơi.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl bg-slate-900/90 p-1 border border-slate-800">
          {[
            { id: 'all', label: 'Tất cả (12)' },
            { id: 'village', label: 'Phe Dân Làng (8)' },
            { id: 'werewolf', label: 'Phe Ma Sói (2)' },
            { id: 'solo', label: 'Phe Độc Lập (2)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as 'all' | Faction)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                filter === tab.id ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {roles.map((role) => {
          const factionBadge =
            role.faction === 'werewolf'
              ? { label: 'Phe Ma Sói', icon: Skull, cls: 'bg-rose-950/90 text-rose-300 border-rose-500/40' }
              : role.faction === 'solo'
                ? { label: 'Phe Độc Lập', icon: Sparkles, cls: 'bg-sky-950/90 text-sky-300 border-sky-500/40' }
                : { label: 'Phe Dân Làng', icon: Shield, cls: 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40' };
          const Icon = factionBadge.icon;

          return (
            <div
              key={role.id}
              className="glass-panel rounded-2xl overflow-hidden flex flex-col group hover:-translate-y-1 transition duration-300"
            >
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-950">
                <img
                  src={role.image}
                  alt={role.name}
                  loading="lazy"
                  className="h-full w-full object-cover group-hover:scale-105 transition duration-500"
                />
                <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0d0b1a] via-[#0d0b1a]/80 to-transparent" />
                <div className="absolute top-3 left-3">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-md ${factionBadge.cls}`}
                  >
                    <Icon className="w-3 h-3" />
                    {factionBadge.label}
                  </span>
                </div>
                <div className="absolute bottom-3 left-3 right-3">
                  <div className="font-display text-lg font-extrabold text-white drop-shadow">{role.name}</div>
                  <div className="text-[11px] font-semibold" style={{ color: role.color }}>
                    {role.englishName}
                  </div>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3 text-xs">
                <p className="text-slate-300 leading-relaxed">{role.abilityDesc}</p>
                <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-2.5">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-amber-300 block mb-0.5">
                    Điều kiện thắng
                  </span>
                  <span className="text-[11px] text-slate-300">{role.winCondition}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
