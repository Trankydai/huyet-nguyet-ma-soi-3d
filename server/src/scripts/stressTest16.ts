import { io, type Socket } from 'socket.io-client';
import type { GachaDropResult, RoomStateSnapshot, UserProfile } from '@werewolf/shared';

const BASE_URL = process.env.TEST_URL || 'http://localhost:3001';
const PLAYER_COUNT = 16;

interface ClientAgent {
  index: number;
  token: string;
  profile: UserProfile;
  socket: Socket;
  latestState: RoomStateSnapshot | null;
}

async function apiPost<T>(path: string, body: unknown, token?: string): Promise<T> {
  const res = await fetch(`${BASE_URL}/api${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path} failed: ${JSON.stringify(data)}`);
  return data as T;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  console.log(`🧪 Starting Big Update 16-player E2E test against ${BASE_URL}...`);
  const agents: ClientAgent[] = [];

  const connected = await Promise.all(
    Array.from({ length: PLAYER_COUNT }, async (_, i) => {
      const auth = await apiPost<{ token: string; profile: UserProfile }>('/auth/guest', {
        displayName: `Player_${String(i + 1).padStart(2, '0')}`,
      });
      const socket = io(BASE_URL, { auth: { token: auth.token }, transports: ['websocket'] });
      const agent: ClientAgent = { index: i + 1, token: auth.token, profile: auth.profile, socket, latestState: null };
      socket.on('room:state', (snap: RoomStateSnapshot) => {
        agent.latestState = snap;
      });
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', () => resolve());
        socket.once('connect_error', (err) => reject(err));
      });
      return agent;
    })
  );
  agents.push(...connected);
  console.log(`✅ All ${agents.length} clients connected (starter coins: ${agents[0].profile.coins}).`);

  // 1. Verify Gacha-exclusive protection (cannot buy Capybara directly!)
  let blockedGachaBuy = false;
  try {
    await apiPost('/shop/buy', { itemType: 'skin', itemId: 'animal_capybara' }, agents[0].token);
  } catch {
    blockedGachaBuy = true;
  }
  if (!blockedGachaBuy) throw new Error('SECURITY BUG: gachaOnly skin was bought directly!');

  // 2. Verify Daily Bonus (+40 Vàng) + Gacha Roll (100 Vàng)
  const daily = await apiPost<{ profile: UserProfile; coinsGranted: number }>('/me/daily', {}, agents[0].token);
  if (daily.coinsGranted !== 40) throw new Error(`Expected 40 daily coins, got ${daily.coinsGranted}`);
  const roll = await apiPost<{ profile: UserProfile; drops: GachaDropResult[] }>('/gacha/roll', { count: 1 }, agents[0].token);
  if (roll.drops.length !== 1) throw new Error('Gacha roll failed!');
  console.log(`✅ Rebalanced Economy & Gacha verified (+40 daily, rolled "${roll.drops[0].name}" [${roll.drops[0].rarity}]).`);

  // 3. Create 16-player room with fast turnDuration (6s)
  const createRes = await new Promise<{ ok: boolean; code?: string; error?: string }>((resolve) => {
    agents[0].socket.emit('room:create', { name: 'Agrou 16P Turn Test', maxPlayers: 16, mapId: 'village' }, resolve);
  });
  if (!createRes.ok || !createRes.code) throw new Error(createRes.error || 'Create failed');
  const roomCode = createRes.code;

  await new Promise<void>((resolve) => {
    agents[0].socket.emit('room:settings', { turnDuration: 6, dayDuration: 20, voteDuration: 15 }, () => resolve());
  });

  await Promise.all(
    agents.slice(1).map(
      (a) =>
        new Promise<void>((resolve, reject) => {
          a.socket.emit('room:join', { code: roomCode }, (res: { ok: boolean; error?: string }) => {
            if (!res.ok) reject(new Error(res.error));
            else {
              a.socket.emit('room:ready');
              resolve();
            }
          });
        })
    )
  );
  await sleep(300);

  // Start match
  const startRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
    agents[0].socket.emit('game:start', resolve);
  });
  if (!startRes.ok) throw new Error(startRes.error || 'Start failed');
  console.log(`✅ 16/16 players started match in room ${roomCode}. Waiting for Role Reveal (~6.5s)...`);
  await sleep(6600);

  // 4. Step through SEQUENTIAL role-by-role Night Turns!
  const seenTurns: string[] = [];
  for (let tick = 0; tick < 60; tick++) {
    const snap0 = agents[0].latestState;
    if (!snap0) break;
    if (snap0.phase !== 'NIGHT') break;

    const activeRole = snap0.activeNightRole;
    if (activeRole && !seenTurns.includes(activeRole)) {
      seenTurns.push(activeRole);
      console.log(`🌙 Active Night Turn -> ${activeRole} (${snap0.nightTurnIndex + 1}/${snap0.nightTurnOrder.length})`);
    }

    // Only agents whose turn it currently is submit their action!
    for (const a of agents) {
      const s = a.latestState;
      if (!s || !s.privateState.isMyTurnNow || s.privateState.nightActionSubmitted) continue;
      const role = s.privateState.role;
      const myId = s.players.find((p) => p.userId === a.profile.id)?.id;
      const aliveOthers = s.players.filter((p) => p.isAlive && p.id !== myId);

      if (role === 'cupid') {
        a.socket.emit('game:night_action', {
          actionType: 'cupid',
          targetId: aliveOthers[0].id,
          secondTargetId: aliveOthers[1].id,
        });
      } else if (role === 'witch') {
        a.socket.emit('game:night_action', { actionType: 'skip' });
      } else if (role === 'werewolf' || role === 'black_wolf') {
        const target = aliveOthers.find((p) => !s.privateState.wolfTeammateIds.includes(p.id)) ?? aliveOthers[0];
        a.socket.emit('game:night_action', { actionType: 'wolf', targetId: target.id });
      } else {
        a.socket.emit('game:night_action', { actionType: role ?? 'act', targetId: aliveOthers[0].id });
      }
    }

    await sleep(650);
  }

  if (seenTurns.length < 4) {
    throw new Error(`Expected sequential night turns, only saw: ${seenTurns.join(', ')}`);
  }
  console.log(`✅ Sequential Night Turn Timeline verified: ${seenTurns.join(' → ')}`);

  // 5. Verify Dawn announcements & Round Logs do NOT leak kill cause!
  const dawnLogs = agents[0].latestState?.roundLogs ?? [];
  const leakedCause = dawnLogs.some((l) => /cắn|độc|ám sát|phi tiêu/i.test(l.text));
  if (leakedCause) {
    throw new Error(`LEAK: Round log revealed kill cause: ${JSON.stringify(dawnLogs)}`);
  }
  console.log(`✅ Clean Round Chronicle verified (${dawnLogs.length} entries, zero kill-cause leaks):`);
  for (const l of dawnLogs) console.log(`   - ${l.text}`);

  for (const a of agents) a.socket.disconnect();
  console.log('🎉 BIG UPDATE 16-PLAYER E2E STRESS TEST PASSED!');
  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
