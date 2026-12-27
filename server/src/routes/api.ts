import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { MAPS, PETS, ROLES, SKINS, TITLES } from '@werewolf/shared';
import { hashPassword, signToken, verifyPassword, verifyToken } from '../auth.js';
import { db } from '../db/index.js';

function getAuthUserId(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const payload = verifyToken(header.slice(7).trim());
  return payload?.userId ?? null;
}

export function createApiRouter(onProfileUpdated?: (userId: string) => void): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'huyet-nguyet-werewolf-3d',
      database: db.getInfo().driver,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/catalog', (_req: Request, res: Response) => {
    res.json({
      skins: SKINS,
      pets: PETS,
      titles: TITLES,
      roles: ROLES,
      maps: MAPS,
    });
  });

  router.post('/auth/guest', async (req: Request, res: Response) => {
    try {
      const rawName = String(req.body?.displayName ?? '').trim();
      const suffix = crypto.randomInt(1000, 9999);
      const displayName = rawName.length >= 2 ? rawName.slice(0, 18) : `Lữ Khách #${suffix}`;
      const username = `guest_${crypto.randomBytes(4).toString('hex')}`;
      const passwordHash = hashPassword(crypto.randomBytes(16).toString('hex'));

      const profile = await db.createUser({
        username,
        displayName,
        passwordHash,
        isGuest: true,
      });
      const token = signToken(profile.id, profile.username);
      res.status(201).json({ token, profile });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message || 'Không thể tạo tài khoản khách.' });
    }
  });

  router.post('/auth/register', async (req: Request, res: Response) => {
    try {
      const username = String(req.body?.username ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');
      const displayName = String(req.body?.displayName ?? username).trim();

      if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        res.status(400).json({ error: 'Tên đăng nhập gồm 3-20 ký tự (chữ thường, số, gạch dưới).' });
        return;
      }
      if (password.length < 4) {
        res.status(400).json({ error: 'Mật khẩu phải có ít nhất 4 ký tự.' });
        return;
      }
      if (displayName.length < 2 || displayName.length > 18) {
        res.status(400).json({ error: 'Tên hiển thị phải từ 2 đến 18 ký tự.' });
        return;
      }

      const existing = await db.findUserByUsername(username);
      if (existing) {
        res.status(409).json({ error: 'Tên đăng nhập này đã có người sử dụng.' });
        return;
      }

      const profile = await db.createUser({
        username,
        displayName,
        passwordHash: hashPassword(password),
        isGuest: false,
      });
      const token = signToken(profile.id, profile.username);
      res.status(201).json({ token, profile });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message || 'Lỗi đăng ký tài khoản.' });
    }
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    try {
      const username = String(req.body?.username ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');

      const user = await db.findUserByUsername(username);
      if (!user || !verifyPassword(password, user.password_hash)) {
        res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
        return;
      }

      await db.touchLastLogin(user.id);
      const profile = await db.getUserProfile(user.id);
      if (!profile) {
        res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
        return;
      }

      const token = signToken(profile.id, profile.username);
      res.json({ token, profile });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message || 'Lỗi đăng nhập.' });
    }
  });

  router.get('/me', async (req: Request, res: Response) => {
    const userId = getAuthUserId(req);
    if (!userId) {
      res.status(401).json({ error: 'Chưa đăng nhập.' });
      return;
    }
    const profile = await db.getUserProfile(userId);
    if (!profile) {
      res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
      return;
    }
    res.json({ profile });
  });

  router.patch('/me/name', async (req: Request, res: Response) => {
    const userId = getAuthUserId(req);
    if (!userId) {
      res.status(401).json({ error: 'Chưa đăng nhập.' });
      return;
    }
    const displayName = String(req.body?.displayName ?? '').trim();
    if (displayName.length < 2 || displayName.length > 18) {
      res.status(400).json({ error: 'Tên hiển thị phải từ 2 đến 18 ký tự.' });
      return;
    }
    try {
      const profile = await db.updateDisplayName(userId, displayName);
      onProfileUpdated?.(userId);
      res.json({ profile });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/me/daily', async (req: Request, res: Response) => {
    const userId = getAuthUserId(req);
    if (!userId) {
      res.status(401).json({ error: 'Chưa đăng nhập.' });
      return;
    }
    try {
      const result = await db.claimDailyBonus(userId);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/shop/buy', async (req: Request, res: Response) => {
    const userId = getAuthUserId(req);
    if (!userId) {
      res.status(401).json({ error: 'Chưa đăng nhập.' });
      return;
    }
    const itemType = req.body?.itemType as 'skin' | 'pet' | 'title';
    const itemId = String(req.body?.itemId ?? '');
    if (!['skin', 'pet', 'title'].includes(itemType)) {
      res.status(400).json({ error: 'Loại vật phẩm không hợp lệ.' });
      return;
    }
    try {
      const profile = await db.buyItem(userId, itemType, itemId);
      onProfileUpdated?.(userId);
      res.json({ profile });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/shop/equip', async (req: Request, res: Response) => {
    const userId = getAuthUserId(req);
    if (!userId) {
      res.status(401).json({ error: 'Chưa đăng nhập.' });
      return;
    }
    const itemType = req.body?.itemType as 'skin' | 'pet' | 'title';
    const itemId = String(req.body?.itemId ?? '');
    if (!['skin', 'pet', 'title'].includes(itemType)) {
      res.status(400).json({ error: 'Loại vật phẩm không hợp lệ.' });
      return;
    }
    try {
      const profile = await db.equipItem(userId, itemType, itemId);
      onProfileUpdated?.(userId);
      res.json({ profile });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/gacha/roll', async (req: Request, res: Response) => {
    const userId = getAuthUserId(req);
    if (!userId) {
      res.status(401).json({ error: 'Chưa đăng nhập.' });
      return;
    }
    const count = Number(req.body?.count) === 5 ? 5 : 1;
    try {
      const result = await db.rollGacha(userId, count);
      onProfileUpdated?.(userId);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.get('/leaderboard', async (_req: Request, res: Response) => {
    try {
      const entries = await db.getLeaderboard(25);
      res.json({ entries });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  router.get('/me/history', async (req: Request, res: Response) => {
    const userId = getAuthUserId(req);
    if (!userId) {
      res.status(401).json({ error: 'Chưa đăng nhập.' });
      return;
    }
    try {
      const history = await db.getUserMatchHistory(userId, 20);
      res.json({ history });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  return router;
}
