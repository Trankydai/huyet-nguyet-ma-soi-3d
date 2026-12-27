import { PETS, SKINS, TITLES, type EmoteType, type RoleId } from '@werewolf/shared';

const BOT_NAMES = [
  'Bạch Lang',
  'Minh Nguyệt',
  'Hắc Ưng',
  'Thanh Phong',
  'Lâm Vũ',
  'Ngọc Lan',
  'Kỳ Lân',
  'Tuyết Nhi',
  'Hải Đăng',
  'Sơn Tùng',
  'Dạ Quỷ',
  'Thiên Vũ',
  'Ánh Dương',
  'Huyền Cơ',
  'Hoàng Hôn',
  'Linh Hồ',
];

const DAY_CHAT_LINES = [
  'Đêm qua im ắng đáng ngờ thật, ai có thông tin gì không?',
  'Mọi người chú ý thái độ khi bỏ phiếu nhé!',
  'Mình thấy người ngồi đối diện hơi trầm lắng đấy...',
  'Nếu Tiên Tri có manh mối thì nhớ gợi ý khéo nha!',
  'Đừng vội treo bừa, phân tích kỹ kẻo mất người của làng.',
  'Ai bị Quạ nguyền thì giải thích đi nào!',
  'Bầy Sói chắc chắn đang ẩn nấp rất kỹ trong đám đông.',
  'Mình tin linh cảm lần này, cùng bỏ phiếu thôi!',
];

const WOLF_CHAT_LINES = [
  'Đêm nay xử người này đi cho an toàn!',
  'Tránh ai có vẻ được Bảo Vệ nhé đồng đội.',
  'Ban ngày nhớ diễn tự nhiên vào đó.',
  'Mục tiêu này có vẻ là Tiên Tri hoặc Phù Thủy!',
];

export function createBotIdentity(usedNames: Set<string>, index: number): {
  displayName: string;
  skinId: string;
  petId: string;
  title: string;
  level: number;
} {
  let name = BOT_NAMES[index % BOT_NAMES.length];
  if (usedNames.has(name)) {
    name = `${name} ${index + 1}`;
  }
  const skin = SKINS[Math.floor(Math.random() * SKINS.length)];
  const pet = Math.random() < 0.72 ? PETS[1 + Math.floor(Math.random() * (PETS.length - 1))] : PETS[0];
  const title = TITLES[Math.floor(Math.random() * TITLES.length)];
  const level = 1 + Math.floor(Math.random() * 8);
  return {
    displayName: `[Bot] ${name}`,
    skinId: skin.id,
    petId: pet.id,
    title: title.id,
    level,
  };
}

export function pickRandom<T>(arr: T[]): T | null {
  if (arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomDayLine(): string {
  return DAY_CHAT_LINES[Math.floor(Math.random() * DAY_CHAT_LINES.length)];
}

export function randomWolfLine(): string {
  return WOLF_CHAT_LINES[Math.floor(Math.random() * WOLF_CHAT_LINES.length)];
}

export function randomBotEmote(): EmoteType {
  const pool: EmoteType[] = ['suspect', 'trust', 'question', 'laugh', 'scared'];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function isWolfRole(role: RoleId | null): boolean {
  return role === 'werewolf' || role === 'black_wolf';
}
