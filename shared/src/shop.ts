import type { PetItem, SkinItem, TitleItem } from './types.js';

export const SKINS: SkinItem[] = [
  // === HUMAN CHARACTERS (Quaternius CC0 Rigged 3D Models) ===
  {
    id: 'farmer_classic',
    name: 'Dân Làng Mộc Mạc',
    description: 'Cư dân hiền hậu của Làng Sương Mù trong bộ trang phục quen thuộc.',
    price: 0,
    rarity: 'common',
    category: 'human',
    modelPath: '/models/characters/farmer.glb',
    accentColor: '#f59e0b',
  },
  {
    id: 'medieval_lady',
    name: 'Quý Cô Làng Sương',
    description: 'Trang phục cổ điển thanh lịch dưới ánh lửa trại đêm trăng.',
    price: 160,
    rarity: 'common',
    category: 'human',
    modelPath: '/models/characters/medieval.glb',
    accentColor: '#f472b6',
  },
  {
    id: 'adventurer_scout',
    name: 'Thợ Săn Lang Thang',
    description: 'Kẻ lữ hành giàu kinh nghiệm, ánh mắt sắc bén nhìn thấu mọi lời nói dối.',
    price: 240,
    rarity: 'rare',
    category: 'human',
    modelPath: '/models/characters/adventurer.glb',
    accentColor: '#34d399',
  },
  {
    id: 'midnight_punk',
    name: 'Kẻ Nổi Loạn Bóng Đêm',
    description: 'Phong cách cá tính, luôn sẵn sàng lật kèo trên bàn nghị sự.',
    price: 300,
    rarity: 'rare',
    category: 'human',
    modelPath: '/models/characters/punk.glb',
    accentColor: '#a855f7',
  },
  {
    id: 'crimson_witch',
    name: 'Phù Thủy Huyết Nguyệt',
    description: 'Nữ pháp sư bí ẩn khoác áo choàng đêm cùng chiếc mũ chóp huyền thoại.',
    price: 420,
    rarity: 'epic',
    category: 'human',
    modelPath: '/models/characters/witch.glb',
    accentColor: '#e879f9',
    glowColor: '#c026d3',
  },
  {
    id: 'golden_knight',
    name: 'Hiệp Sĩ Ánh Sáng',
    description: 'Khoác lên bộ chiến giáp kiên cố bảo vệ công lý cho ngôi làng.',
    price: 480,
    rarity: 'epic',
    category: 'human',
    modelPath: '/models/characters/knight.glb',
    accentColor: '#fbbf24',
    glowColor: '#f59e0b',
  },
  {
    id: 'phantom_suit',
    name: 'Quý Ông Bóng Đêm',
    description: 'Bộ vest lịch lãm đầy mưu lược — Độc quyền chỉ nhận từ Rương Huyết Nguyệt.',
    price: 0,
    rarity: 'epic',
    category: 'human',
    gachaOnly: true,
    modelPath: '/models/characters/suit.glb',
    accentColor: '#38bdf8',
    glowColor: '#0ea5e9',
  },
  {
    id: 'blood_king',
    name: 'Đức Vua Huyết Nguyệt',
    description: 'Vương miện hoàng gia tối thượng — Cực phẩm Huyền Thoại chỉ quay ra từ Rương!',
    price: 0,
    rarity: 'legendary',
    category: 'human',
    gachaOnly: true,
    modelPath: '/models/characters/king.glb',
    accentColor: '#fbbf24',
    glowColor: '#f43f5e',
  },

  // === CUTE REALISTIC ANIMAL SKINS (Ngồi ghế lửa trại + hành động riêng lẻ!) ===
  {
    id: 'animal_cat',
    name: 'Mèo Mướp Đáng Yêu',
    description: 'Chú mèo tinh nghịch hay vẫy đuôi, ngó nghiêng và thỉnh thoảng lim dim ngủ gật.',
    price: 180,
    rarity: 'common',
    category: 'animal',
    modelPath: '/models/animals/cat.glb',
    accentColor: '#fb923c',
  },
  {
    id: 'animal_rabbit',
    name: 'Hươu Sao Rừng Sâu',
    description: 'Chú hươu hiền lành hay cúi đầu gặm cỏ, vểnh tai lắng nghe và nhảy nhót đáng yêu.',
    price: 220,
    rarity: 'common',
    category: 'animal',
    modelPath: '/models/animals/deer.glb',
    accentColor: '#f9a8d4',
  },
  {
    id: 'animal_shiba',
    name: 'Chó Shiba Inu',
    description: 'Boss Shiba cực kỳ biểu cảm — tự động vẫy đuôi, cúi đánh hơi và lắc đầu ngộ nghĩnh!',
    price: 300,
    rarity: 'rare',
    category: 'animal',
    modelPath: '/models/animals/shiba.glb',
    accentColor: '#f59e0b',
  },
  {
    id: 'animal_penguin',
    name: 'Chim Cánh Cụt Hoàng Đế',
    description: 'Chú cánh cụt lạch bạch đáng yêu, thỉnh thoảng nghiêng người chào cả làng.',
    price: 340,
    rarity: 'rare',
    category: 'animal',
    modelPath: '/models/animals/penguin.glb',
    accentColor: '#38bdf8',
  },
  {
    id: 'animal_husky',
    name: 'Chó Husky Ngáo',
    description: 'Gương mặt đầy biểu cảm và những pha hú nhẹ khiến cả làng vừa nghi vừa buồn cười.',
    price: 420,
    rarity: 'epic',
    category: 'animal',
    modelPath: '/models/animals/husky.glb',
    accentColor: '#93c5fd',
  },
  {
    id: 'animal_fox',
    name: 'Hồ Ly Lửa Rừng Sâu',
    description: 'Linh thú thông minh và lém lỉnh — Độc quyền chỉ nhận qua Rương Quay Thưởng!',
    price: 0,
    rarity: 'epic',
    category: 'animal',
    gachaOnly: true,
    modelPath: '/models/animals/fox.glb',
    accentColor: '#fb923c',
    glowColor: '#ea580c',
  },
  {
    id: 'animal_capybara',
    name: 'Capybara Bộ Trưởng Ngoại Giao',
    description: 'Capybara siêu cấp bình tĩnh đội trái quýt trên đầu — Cực phẩm Huyền Thoại chỉ có trong Rương!',
    price: 0,
    rarity: 'legendary',
    category: 'animal',
    gachaOnly: true,
    modelPath: '/models/animals/capybara.glb',
    accentColor: '#fb923c',
    glowColor: '#fbbf24',
    hasMandarin: true,
  },
  {
    id: 'animal_alpaca',
    name: 'Alpaca Bông Xù Hoàng Gia',
    description: 'Chú lạc đà không bướu sang chảnh — Độc quyền Huyền Thoại chỉ quay ra từ Rương!',
    price: 0,
    rarity: 'legendary',
    category: 'animal',
    gachaOnly: true,
    modelPath: '/models/animals/alpaca.glb',
    accentColor: '#f472b6',
    glowColor: '#e879f9',
  },
];

export const PETS: PetItem[] = [
  {
    id: 'none',
    name: 'Không mang thú cưng',
    description: 'Ngồi một mình bên ánh lửa trại.',
    price: 0,
    rarity: 'common',
    modelPath: null,
    accentColor: '#64748b',
    glowColor: '#64748b',
  },
  {
    id: 'pet_duck',
    name: 'Vịt Con Lạch Bạch',
    description: 'Bé vịt nhỏ tròn xoe hay nhún nhảy và nghiêng đầu quan sát.',
    price: 160,
    rarity: 'common',
    modelPath: '/models/animals/duck.glb',
    accentColor: '#facc15',
    glowColor: '#fde047',
  },
  {
    id: 'pet_cat',
    name: 'Mèo Con Ngủ Gật',
    description: 'Chú mèo nhỏ cuộn tròn bên cạnh ghế gỗ, thi thoảng vươn vai dễ thương.',
    price: 210,
    rarity: 'common',
    modelPath: '/models/animals/cat.glb',
    accentColor: '#fb923c',
    glowColor: '#fdba74',
  },
  {
    id: 'pet_hamster',
    name: 'Chuột Hamster Má Phính',
    description: 'Bé hamster bé xíu siêu dễ thương, thi thoảng nhảy bật lên ăn hạt.',
    price: 240,
    rarity: 'rare',
    modelPath: '/models/animals/hamster.glb',
    accentColor: '#fbbf24',
    glowColor: '#fcd34d',
  },
  {
    id: 'pet_shiba',
    name: 'Cún Shiba Con',
    description: 'Chú cún Shiba tinh nhanh hay đánh hơi và ngoắc đuôi bên chủ nhân.',
    price: 320,
    rarity: 'rare',
    modelPath: '/models/animals/shiba.glb',
    accentColor: '#f59e0b',
    glowColor: '#fbbf24',
  },
  {
    id: 'pet_koala',
    name: 'Gấu Túi Koala',
    description: 'Chú Koala hiền lành cực kỳ thư giãn giữa bầu không khí căng thẳng.',
    price: 360,
    rarity: 'rare',
    modelPath: '/models/animals/koala.glb',
    accentColor: '#94a3b8',
    glowColor: '#cbd5e1',
  },
  {
    id: 'pet_bear',
    name: 'Gấu Nâu Mũm Mĩm',
    description: 'Chú gấu con ấm áp luôn canh chừng phía sau ghế ngồi của bạn.',
    price: 440,
    rarity: 'epic',
    modelPath: '/models/animals/bear.glb',
    accentColor: '#b45309',
    glowColor: '#f59e0b',
  },
  {
    id: 'pet_wolf',
    name: 'Sói Bạc Linh Hồn',
    description: 'Sói đồng hành ánh trăng — Độc quyền chỉ nhận từ Rương Quay Thưởng!',
    price: 0,
    rarity: 'epic',
    gachaOnly: true,
    modelPath: '/models/animals/wolf.glb',
    accentColor: '#38bdf8',
    glowColor: '#7dd3fc',
  },
  {
    id: 'pet_capybara',
    name: 'Tiểu Capybara Đội Quýt',
    description: 'Bé Capybara mini đội quả quýt vàng trên đầu — Huyền Thoại chỉ quay ra từ Rương!',
    price: 0,
    rarity: 'legendary',
    gachaOnly: true,
    modelPath: '/models/animals/capybara.glb',
    accentColor: '#fb923c',
    glowColor: '#fbbf24',
    hasMandarin: true,
  },
  {
    id: 'pet_deer',
    name: 'Tuần Lộc Rừng Cổ Đại',
    description: 'Linh thú ánh sáng hiếm bậc nhất — Huyền Thoại chỉ quay ra từ Rương!',
    price: 0,
    rarity: 'legendary',
    gachaOnly: true,
    modelPath: '/models/animals/deer.glb',
    accentColor: '#34d399',
    glowColor: '#5eead4',
  },
];

export const TITLES: TitleItem[] = [
  { id: 'tan_thu', name: 'Tân Thủ Làng Sương', price: 0, minLevel: 1, color: '#94a3b8' },
  { id: 'ke_san_soi', name: 'Kẻ Săn Ma Sói', price: 150, minLevel: 2, color: '#fbbf24' },
  { id: 'bac_thay_noi_doi', name: 'Bậc Thầy Ngụy Trang', price: 260, minLevel: 3, color: '#f87171' },
  { id: 'tham_tu_trang_mau', name: 'Thám Tử Trăng Máu', price: 380, minLevel: 4, color: '#a78bfa' },
  { id: 'huyen_thoai_huyet_nguyet', name: 'Huyền Thoại Huyết Nguyệt', price: 600, minLevel: 5, color: '#fb7185' },
];

// Fallback mapping for legacy DB rows saved before the Big Update
const LEGACY_SKIN_MAP: Record<string, string> = {
  villager_classic: 'farmer_classic',
  midnight_hunter: 'adventurer_scout',
  crimson_mage: 'crimson_witch',
  golden_paladin: 'golden_knight',
  frost_shaman: 'animal_husky',
  shadow_ninja: 'midnight_punk',
  plague_doctor: 'phantom_suit',
  royal_vampire: 'blood_king',
};

const LEGACY_PET_MAP: Record<string, string> = {
  spirit_wolf: 'pet_wolf',
  shadow_crow: 'pet_duck',
  ember_fox: 'pet_shiba',
  moon_owl: 'pet_koala',
  ghost_cat: 'pet_cat',
  crystal_dragon: 'pet_deer',
};

export function normalizeSkinId(id: string): string {
  const mapped = LEGACY_SKIN_MAP[id] ?? id;
  return SKINS.some((s) => s.id === mapped) ? mapped : SKINS[0].id;
}

export function normalizePetId(id: string): string {
  const mapped = LEGACY_PET_MAP[id] ?? id;
  return PETS.some((p) => p.id === mapped) ? mapped : PETS[0].id;
}

export function getSkinById(id: string): SkinItem {
  const norm = normalizeSkinId(id);
  return SKINS.find((s) => s.id === norm) ?? SKINS[0];
}

export function getPetById(id: string): PetItem {
  const norm = normalizePetId(id);
  return PETS.find((p) => p.id === norm) ?? PETS[0];
}

export function getTitleById(id: string): TitleItem {
  return TITLES.find((t) => t.id === id) ?? TITLES[0];
}
