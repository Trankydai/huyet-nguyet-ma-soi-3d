import type { MapDefinition, RoleDefinition, RoleId } from './types.js';

export const ROLES: Record<RoleId, RoleDefinition> = {
  villager: {
    id: 'villager',
    name: 'Dân Làng',
    englishName: 'Villager',
    faction: 'village',
    color: '#34d399',
    accentColor: '#065f46',
    image: '/assets/roles/villager.jpg',
    shortDesc: 'Cư dân trung thực bảo vệ ngôi làng bằng lý trí và lá phiếu.',
    abilityDesc: 'Không có năng lực ban đêm. Quan sát biểu cảm, phân tích lời khai và bỏ phiếu treo cổ Ma Sói vào ban ngày.',
    winCondition: 'Loại bỏ toàn bộ Ma Sói và các phe Độc Lập nguy hiểm.',
    maxPerGame: 10,
    hasNightAction: false,
    nightPriority: 99,
  },
  seer: {
    id: 'seer',
    name: 'Tiên Tri',
    englishName: 'Seer',
    faction: 'village',
    color: '#a78bfa',
    accentColor: '#4c1d95',
    image: '/assets/roles/seer.jpg',
    shortDesc: 'Mỗi đêm soi thấu bản chất thật của một người chơi.',
    abilityDesc: 'Mỗi đêm chọn 1 người để xem chính xác vai trò và phe phái của họ. Hãy dẫn dắt dân làng khéo léo để tránh bị Sói nhắm tới!',
    winCondition: 'Cùng phe Dân Làng loại bỏ toàn bộ Ma Sói và Sát Thủ.',
    maxPerGame: 1,
    hasNightAction: true,
    nightPriority: 2,
  },
  witch: {
    id: 'witch',
    name: 'Phù Thủy',
    englishName: 'Witch',
    faction: 'village',
    color: '#10b981',
    accentColor: '#064e3b',
    image: '/assets/roles/witch.jpg',
    shortDesc: 'Nắm giữ 1 bình Thuốc Cứu và 1 bình Thuốc Độc quyền năng.',
    abilityDesc: 'Biết được nạn nhân đang bị bầy Sói tấn công để dùng Thuốc Cứu (1 lần/ván), hoặc tung Thuốc Độc tiêu diệt 1 kẻ tình nghi (1 lần/ván).',
    winCondition: 'Cùng phe Dân Làng tiêu diệt hết mối đe dọa.',
    maxPerGame: 1,
    hasNightAction: true,
    nightPriority: 5,
  },
  guard: {
    id: 'guard',
    name: 'Bảo Vệ',
    englishName: 'Guard',
    faction: 'village',
    color: '#fbbf24',
    accentColor: '#78350f',
    image: '/assets/roles/guard.jpg',
    shortDesc: 'Dựng khiên ánh sáng che chở một người mỗi đêm.',
    abilityDesc: 'Mỗi đêm chọn 1 người (có thể tự bảo vệ mình) để chặn đòn cắn của Ma Sói và ám sát. Không thể bảo vệ cùng 1 người 2 đêm liên tiếp.',
    winCondition: 'Cùng phe Dân Làng bảo vệ ngôi làng tới bình minh.',
    maxPerGame: 1,
    hasNightAction: true,
    nightPriority: 1,
  },
  hunter: {
    id: 'hunter',
    name: 'Thợ Săn',
    englishName: 'Hunter',
    faction: 'village',
    color: '#f59e0b',
    accentColor: '#92400e',
    image: '/assets/roles/hunter.jpg',
    shortDesc: 'Nổ phát súng bạc cuối cùng kéo theo 1 kẻ khi gục ngã.',
    abilityDesc: 'Bất cứ khi nào bị giết trong đêm hoặc bị treo cổ ban ngày, Thợ Săn lập tức chọn bắn hạ 1 người chơi khác cùng chết theo.',
    winCondition: 'Cùng phe Dân Làng tiêu diệt Ma Sói và Sát Thủ.',
    maxPerGame: 1,
    hasNightAction: false,
    nightPriority: 99,
  },
  cupid: {
    id: 'cupid',
    name: 'Thần Tình Yêu',
    englishName: 'Cupid',
    faction: 'village',
    color: '#f472b6',
    accentColor: '#831843',
    image: '/assets/roles/cupid.jpg',
    shortDesc: 'Đêm đầu tiên se duyên cho 2 người trở thành Cặp Đôi định mệnh.',
    abilityDesc: 'Ở Đêm 1, chọn 2 người bất kỳ để kết đôi. Nếu 1 người chết, người kia lập tức chết theo. Nếu Cặp Đôi khác phe, họ trở thành phe riêng thắng khi sống cuối cùng!',
    winCondition: 'Cùng phe Dân Làng chiến thắng (hoặc chứng kiến tình yêu bất diệt).',
    maxPerGame: 1,
    hasNightAction: true,
    nightPriority: 0,
  },
  crow: {
    id: 'crow',
    name: 'Quạ Đen',
    englishName: 'Crow',
    faction: 'village',
    color: '#818cf8',
    accentColor: '#312e81',
    image: '/assets/roles/crow.jpg',
    shortDesc: 'Gửi lá thư nguyền rủa cộng sẵn +2 phiếu bầu vào mục tiêu.',
    abilityDesc: 'Mỗi đêm chọn 1 người tình nghi để nguyền rủa. Sáng hôm sau người đó tự động gánh sẵn +2 phiếu treo cổ trong phiên bỏ phiếu ban ngày.',
    winCondition: 'Cùng phe Dân Làng loại trừ Ma Sói và Sát Thủ.',
    maxPerGame: 1,
    hasNightAction: true,
    nightPriority: 3,
  },
  medium: {
    id: 'medium',
    name: 'Nhà Ngoại Cảm',
    englishName: 'Medium',
    faction: 'village',
    color: '#2dd4bf',
    accentColor: '#134e4a',
    image: '/assets/roles/medium.jpg',
    shortDesc: 'Lắng nghe linh hồn người đã khuất và triệu hồn giải mã vai trò.',
    abilityDesc: 'Đọc được tin nhắn từ Kênh Linh Hồn của những người đã chết. Ngoài ra có 1 lần triệu hồn ban đêm để xem chính xác vai trò thật của 1 người đã chết.',
    winCondition: 'Cùng phe Dân Làng chiến thắng.',
    maxPerGame: 1,
    hasNightAction: true,
    nightPriority: 6,
  },
  werewolf: {
    id: 'werewolf',
    name: 'Ma Sói',
    englishName: 'Werewolf',
    faction: 'werewolf',
    color: '#ef4444',
    accentColor: '#7f1d1d',
    image: '/assets/roles/werewolf.jpg',
    shortDesc: 'Thức giấc dưới trăng máu cùng đồng bọn săn lùng dân làng.',
    abilityDesc: 'Ban đêm trò chuyện bí mật trong Kênh Bầy Sói và cùng nhau chọn 1 nạn nhân để cắn. Ban ngày hãy diễn vai dân thường thật khéo!',
    winCondition: 'Khi số lượng Ma Sói lớn hơn hoặc bằng số người còn lại (và không còn Sát Thủ).',
    maxPerGame: 4,
    hasNightAction: true,
    nightPriority: 4,
  },
  black_wolf: {
    id: 'black_wolf',
    name: 'Sói Hắc Ám',
    englishName: 'Black Wolf',
    faction: 'werewolf',
    color: '#c084fc',
    accentColor: '#581c87',
    image: '/assets/roles/black_wolf.jpg',
    shortDesc: 'Thủ lĩnh nguyền rủa có thể biến nạn nhân thành Ma Sói mới.',
    abilityDesc: 'Cùng săn mồi với bầy Sói mỗi đêm. 1 lần duy nhất trong ván, có thể chọn "Chuyển Hóa" để biến nạn nhân bị cắn thành Ma Sói đồng minh thay vì giết chết!',
    winCondition: 'Cùng bầy Ma Sói thống trị ngôi làng.',
    maxPerGame: 1,
    hasNightAction: true,
    nightPriority: 4,
  },
  assassin: {
    id: 'assassin',
    name: 'Sát Thủ Bóng Đêm',
    englishName: 'Assassin',
    faction: 'solo',
    color: '#38bdf8',
    accentColor: '#0c4a6e',
    image: '/assets/roles/assassin.jpg',
    shortDesc: 'Kẻ độc hành ám sát mỗi đêm và miễn nhiễm với nanh vuốt Ma Sói.',
    abilityDesc: 'Mỗi đêm hạ sát 1 mục tiêu bằng phi tiêu độc. Không thể bị Ma Sói cắn chết ban đêm (nếu Sói cắn nhầm, đòn tấn công thất bại).',
    winCondition: 'Chiến thắng Độc Lập khi là người sống sót cuối cùng!',
    maxPerGame: 1,
    hasNightAction: true,
    nightPriority: 4,
  },
  angel: {
    id: 'angel',
    name: 'Thiên Thần Lạc Lối',
    englishName: 'Angel',
    faction: 'solo',
    color: '#fde68a',
    accentColor: '#854d0e',
    image: '/assets/roles/angel.jpg',
    shortDesc: 'Muốn bị dân làng treo cổ ngay Ngày 1 để giành chiến thắng tức thì.',
    abilityDesc: 'Hãy khéo léo gây nghi ngờ để cả làng bỏ phiếu treo cổ bạn ở Ngày 1! Nếu sống sót qua Ngày 1, bạn hóa thành Dân Làng bình thường.',
    winCondition: 'Bị treo cổ ngay trong phiên bỏ phiếu Ngày 1.',
    maxPerGame: 1,
    hasNightAction: false,
    nightPriority: 99,
  },
};

export const ROLE_ORDER: RoleId[] = [
  'villager',
  'seer',
  'witch',
  'guard',
  'hunter',
  'cupid',
  'crow',
  'medium',
  'werewolf',
  'black_wolf',
  'assassin',
  'angel',
];

export const MAPS: MapDefinition[] = [
  {
    id: 'village',
    name: 'Làng Sương Mù',
    subtitle: 'Quảng trường lửa trại cổ kính',
    description: 'Những mái nhà gỗ cổ ẩn hiện trong sương đêm và ánh đèn lồng ấm áp quanh đống lửa trung tâm.',
    accentColor: '#f59e0b',
  },
  {
    id: 'forest',
    name: 'Rừng Huyền Bí',
    subtitle: 'Khu rừng thông phát sáng',
    description: 'Bóng thông đại ngàn, nấm phát quang kỳ ảo và đom đóm bay lơ lửng giữa màn sương lam.',
    accentColor: '#34d399',
  },
  {
    id: 'cavern',
    name: 'Hang Đá Cổ',
    subtitle: 'Tế đàn pha lê tím',
    description: 'Những trụ thạch anh tím phát sáng huyền bí bao quanh tế đàn lửa cổ xưa dưới lòng đất.',
    accentColor: '#a78bfa',
  },
];

export function createEmptyRoleDeck(): Record<RoleId, number> {
  return {
    villager: 0,
    seer: 0,
    witch: 0,
    guard: 0,
    hunter: 0,
    cupid: 0,
    crow: 0,
    medium: 0,
    werewolf: 0,
    black_wolf: 0,
    assassin: 0,
    angel: 0,
  };
}

/**
 * Generates an Agrou-balanced role deck tailored for 4..16 players.
 */
export function buildBalancedRoleDeck(
  playerCount: number,
  preset: 'balanced' | 'classic' | 'chaos' = 'balanced'
): Record<RoleId, number> {
  const count = Math.max(4, Math.min(16, playerCount));
  const deck = createEmptyRoleDeck();

  if (preset === 'classic') {
    const wolves = count >= 13 ? 3 : count >= 8 ? 2 : 1;
    deck.werewolf = wolves;
    deck.seer = 1;
    if (count >= 5) deck.witch = 1;
    if (count >= 6) deck.guard = 1;
    if (count >= 7) deck.hunter = 1;
    if (count >= 10) deck.cupid = 1;
    const assigned = Object.values(deck).reduce((a, b) => a + b, 0);
    deck.villager = Math.max(0, count - assigned);
    return deck;
  }

  if (preset === 'chaos') {
    deck.werewolf = count >= 12 ? 2 : 1;
    if (count >= 7) deck.black_wolf = 1;
    if (count >= 6) deck.assassin = 1;
    if (count >= 9) deck.angel = 1;
    deck.seer = 1;
    if (count >= 5) deck.witch = 1;
    if (count >= 7) deck.crow = 1;
    if (count >= 8) deck.cupid = 1;
    if (count >= 10) deck.hunter = 1;
    if (count >= 11) deck.guard = 1;
    if (count >= 12) deck.medium = 1;
    const assigned = Object.values(deck).reduce((a, b) => a + b, 0);
    deck.villager = Math.max(0, count - assigned);
    return deck;
  }

  // Default: Agrou Balanced Scaling (4..16 players)
  if (count <= 5) {
    deck.werewolf = 1;
    deck.seer = 1;
    deck.guard = 1;
    if (count >= 5) deck.witch = 1;
  } else if (count <= 7) {
    deck.werewolf = 2;
    deck.seer = 1;
    deck.witch = 1;
    deck.guard = 1;
    if (count >= 7) deck.hunter = 1;
  } else if (count <= 10) {
    deck.werewolf = 1;
    deck.black_wolf = 1;
    deck.seer = 1;
    deck.witch = 1;
    deck.guard = 1;
    deck.hunter = 1;
    deck.crow = 1;
    if (count >= 9) deck.cupid = 1;
    if (count >= 10) deck.angel = 1;
  } else if (count <= 13) {
    deck.werewolf = 2;
    deck.black_wolf = 1;
    deck.assassin = 1;
    deck.seer = 1;
    deck.witch = 1;
    deck.guard = 1;
    deck.hunter = 1;
    deck.crow = 1;
    deck.medium = 1;
    if (count >= 12) deck.cupid = 1;
  } else {
    // 14..16 players epic lobby!
    deck.werewolf = 3;
    deck.black_wolf = 1;
    deck.assassin = 1;
    deck.angel = 1;
    deck.seer = 1;
    deck.witch = 1;
    deck.guard = 1;
    deck.hunter = 1;
    deck.crow = 1;
    deck.medium = 1;
    deck.cupid = 1;
  }

  const assigned = Object.values(deck).reduce((a, b) => a + b, 0);
  if (assigned < count) {
    deck.villager = count - assigned;
  } else if (assigned > count) {
    // Trim extra non-essential roles if ever over
    let excess = assigned - count;
    for (const r of ['angel', 'cupid', 'medium', 'crow', 'hunter'] as RoleId[]) {
      while (excess > 0 && deck[r] > 0) {
        deck[r] -= 1;
        excess -= 1;
      }
    }
  }
  return deck;
}
