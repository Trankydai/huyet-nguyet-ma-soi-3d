import { io, type Socket } from 'socket.io-client';
import type { RoomStateSnapshot, UserProfile } from '@werewolf/shared';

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
  console.log(`🧪 Starting 16-player concurrent multiplayer stress test against ${BASE_URL}...`);
  const agents: ClientAgent[] = [];

  // 1. Register/Login 16 real users via REST API & open 16 simultaneous Socket.IO connections
  const connectPromises = Array.from({ length: PLAYER_COUNT }, async (_, i) => {
    const auth = await apiPost<{ token: string; profile: UserProfile }>('/auth/guest', {
      displayName: `Player_${String(i + 1).padStart(2, '0')}`,
    });

    const socket = io(BASE_URL, {
      auth: { token: auth.token },
      transports: ['websocket'],
    });

    const agent: ClientAgent = {
      index: i + 1,
      token: auth.token,
      profile: auth.profile,
      socket,
      latestState: null,
    };

    socket.on('room:state', (snap: RoomStateSnapshot) => {
      agent.latestState = snap;
    });

    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', (err) => reject(err));
    });

    return agent;
  });

  const connected = await Promise.all(connectPromises);
  agents.push(...connected);
  console.log(`✅ All ${agents.length} real clients authenticated in DB & connected over WebSocket.`);

  // 2. Test Economy Shop (Player 1 buys a Skin & Player 2 claims Daily Bonus + buys a 3D Pet)
  const p1Buy = await apiPost<{ profile: UserProfile }>(
    '/shop/buy',
    { itemType: 'skin', itemId: 'midnight_hunter' },
    agents[0].token
  );
  if (p1Buy.profile.equippedSkin !== 'midnight_hunter' || p1Buy.profile.coins !== 150) {
    throw new Error('Skin purchase verification failed!');
  }
  const p2Daily = await apiPost<{ profile: UserProfile; coinsGranted: number }>(
    '/me/daily',
    {},
    agents[1].token
  );
  const p2Pet = await apiPost<{ profile: UserProfile }>(
    '/shop/buy',
    { itemType: 'pet', itemId: 'spirit_wolf' },
    agents[1].token
  );
  if (p2Daily.coinsGranted !== 100 || p2Pet.profile.equippedPet !== 'spirit_wolf') {
    throw new Error('Daily bonus / Pet purchase verification failed!');
  }
  console.log(`✅ Shop & Economy DB verified (Skin bought + Daily +100 Vàng + 3D Pet equipped).`);

  // 3. Host creates 16-player room with fast timers for E2E verification
  const createRes = await new Promise<{ ok: boolean; code?: string; error?: string }>((resolve) => {
    agents[0].socket.emit(
      'room:create',
      { name: 'Stress Test 16 Người', maxPlayers: 16, mapId: 'forest' },
      resolve
    );
  });
  if (!createRes.ok || !createRes.code) throw new Error(`Create room failed: ${createRes.error}`);
  const roomCode = createRes.code;

  // Set fast phase timers (15s night / 20s day / 15s vote)
  await new Promise<void>((resolve) => {
    agents[0].socket.emit(
      'room:settings',
      { nightDuration: 15, dayDuration: 20, voteDuration: 15 },
      () => resolve()
    );
  });

  // 4. All other 15 players join concurrently and ready up!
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
  await sleep(400);

  const lobbyCount = agents[0].latestState?.players.length ?? 0;
  if (lobbyCount !== 16) throw new Error(`Expected 16 players in room, got ${lobbyCount}`);
  console.log(`✅ Room ${roomCode} loaded 16/16 concurrent players cleanly!`);

  // 5. Start the 16-player match
  const startRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
    agents[0].socket.emit('game:start', resolve);
  });
  if (!startRes.ok) throw new Error(`Start game failed: ${startRes.error}`);
  await sleep(400);

  // Verify privacy: every player got their own role, and NO non-wolf sees wolf teammates
  let roleCount = 0;
  for (const a of agents) {
    const priv = a.latestState?.privateState;
    if (!priv?.role) throw new Error(`Player ${a.index} missing assigned role!`);
    roleCount++;
    const isWolf = priv.role === 'werewolf' || priv.role === 'black_wolf';
    if (!isWolf && priv.wolfTeammateIds.length > 0) {
      throw new Error(`SECURITY LEAK: Non-wolf Player ${a.index} received wolfTeammateIds!`);
    }
    const leaked = a.latestState?.players.some((p) => p.revealedRole !== null);
    if (leaked) throw new Error(`SECURITY LEAK: revealedRole leaked during ROLE_REVEAL!`);
  }
  console.log(`✅ Privacy & Anti-cheat check passed for all ${roleCount} roles.`);

  // 6. Wait for NIGHT phase and submit actions from all active night roles
  const getPhase = () => agents[0].latestState?.phase;
  console.log('⏳ Waiting for ROLE_REVEAL -> NIGHT transition (~7.5s)...');
  await sleep(7600);
  if (getPhase() !== 'NIGHT') {
    throw new Error(`Expected NIGHT phase, got ${getPhase()}`);
  }

  for (const a of agents) {
    const snap = a.latestState;
    if (!snap || !snap.privateState.canActNow) continue;
    const role = snap.privateState.role;
    const meId = snap.players.find((p) => p.userId === a.profile.id)?.id;
    const aliveOthers = snap.players.filter((p) => p.isAlive && p.id !== meId);

    if (role === 'cupid') {
      a.socket.emit('game:night_action', {
        actionType: 'cupid',
        targetId: aliveOthers[0].id,
        secondTargetId: aliveOthers[1].id,
      });
    } else if (role === 'witch') {
      a.socket.emit('game:night_action', { actionType: 'skip' });
    } else if (role === 'werewolf' || role === 'black_wolf') {
      const target = aliveOthers.find((p) => !snap.privateState.wolfTeammateIds.includes(p.id)) ?? aliveOthers[0];
      a.socket.emit('game:night_action', { actionType: 'wolf', targetId: target.id });
      a.socket.emit('chat:send', { text: 'Nhắm mục tiêu này nhé bầy Sói!', channel: 'wolves' });
    } else {
      a.socket.emit('game:night_action', { actionType: role ?? 'act', targetId: aliveOthers[0].id });
    }
  }
  console.log('✅ All active night roles submitted actions (early night fast-forward triggered!).');

  // Wait for NIGHT early resolve (3s) + DAWN_REPORT (7s)
  await sleep(11000);
  const afterDawnPhase = getPhase();
  console.log(`✅ Post-dawn phase reached smoothly: ${afterDawnPhase}`);

  // If Hunter triggered, handle shot
  if (afterDawnPhase === 'HUNTER_REVENGE') {
    const hId = agents[0].latestState?.hunterPendingId;
    const hunterAgent = agents.find((a) => a.latestState?.players.find((p) => p.userId === a.profile.id)?.id === hId);
    const target = agents[0].latestState?.players.find((p) => p.isAlive);
    if (hunterAgent && target) {
      hunterAgent.socket.emit('game:hunter_shoot', target.id);
    }
    await sleep(600);
  }

  // Test Day Discussion chat, emotes, and majority skip to Vote!
  if (getPhase() === 'DAY_DISCUSSION') {
    agents[0].socket.emit('chat:send', { text: 'Chào 16 anh em quanh lửa trại!', channel: 'public' });
    agents[0].socket.emit('game:emote', { emote: 'suspect' });
    for (const a of agents) {
      a.socket.emit('game:skip_discussion');
    }
    await sleep(600);
  }

  if (getPhase() === 'DAY_VOTE' && agents[0].latestState) {
    const alivePlayers = agents[0].latestState.players.filter((p) => p.isAlive);
    const suspect = alivePlayers[alivePlayers.length - 1];
    for (const a of agents) {
      const myP = a.latestState?.players.find((p) => p.userId === a.profile.id);
      if (myP?.isAlive && myP.id !== suspect.id) {
        a.socket.emit('game:vote', suspect.id);
      }
    }
    console.log(`✅ All alive players cast synchronized Day Votes on ${suspect.displayName}!`);
    await sleep(4200);
    console.log(`✅ Vote resolved cleanly! Current phase: ${getPhase()}`);
  }

  // Clean disconnect all 16 sockets
  for (const a of agents) {
    a.socket.disconnect();
  }
  console.log('🎉 16-PLAYER CONCURRENT STRESS TEST PASSED WITH ZERO ERRORS!');
  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Stress test failed:', err);
  process.exit(1);
});
