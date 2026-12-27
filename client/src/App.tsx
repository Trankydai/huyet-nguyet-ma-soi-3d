import { useEffect, useState } from 'react';
import type { RoomListItem, RoomStateSnapshot } from '@werewolf/shared';
import { AppShellNav } from './components/AppShellNav';
import { AuthScreen } from './components/AuthScreen';
import { GachaChestView } from './components/GachaChestView';
import { GameArenaRoom } from './components/GameArenaRoom';
import { HomeLobbyBrowser } from './components/HomeLobbyBrowser';
import { ProfileLeaderboard } from './components/ProfileLeaderboard';
import { RoleEncyclopedia } from './components/RoleEncyclopedia';
import { ShopAndLocker } from './components/ShopAndLocker';
import { MenuBackdrop3D } from './components/three/MenuBackdrop3D';
import { api } from './lib/api';
import { connectSocket, disconnectSocket } from './lib/socket';
import { useGameStore } from './store/useGameStore';

export function App() {
  const {
    token,
    profile,
    activeTab,
    currentRoom,
    toasts,
    setProfile,
    logout,
    setConnected,
    setRooms,
    setCurrentRoom,
    pushToast,
    dismissToast,
  } = useGameStore();

  const [booting, setBooting] = useState(Boolean(token));

  useEffect(() => {
    if (!token) {
      setBooting(false);
      return;
    }
    if (profile) {
      setBooting(false);
      return;
    }
    api
      .getMe()
      .then((res) => setProfile(res.profile))
      .catch(() => logout())
      .finally(() => setBooting(false));
  }, [token, profile, setProfile, logout]);

  useEffect(() => {
    if (!token || !profile) return;

    const socket = connectSocket(token);

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('rooms:get');
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('rooms:list', (list: RoomListItem[]) => {
      setRooms(list);
    });

    socket.on('room:state', (snapshot: RoomStateSnapshot) => {
      setCurrentRoom(snapshot);
    });

    socket.on('room:left', () => {
      setCurrentRoom(null);
      socket.emit('rooms:get');
    });

    socket.on('room:kicked', (reason: string) => {
      setCurrentRoom(null);
      pushToast(reason || 'Bạn đã bị mời ra khỏi phòng.', 'error');
    });

    socket.on('connect_error', (err) => {
      if (err.message === 'AUTH_REQUIRED' || err.message === 'USER_NOT_FOUND') {
        logout();
      }
    });

    return () => {
      disconnectSocket();
    };
  }, [token, profile?.id, setConnected, setRooms, setCurrentRoom, pushToast, logout]);

  return (
    <>
      {booting ? (
        <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-amber-200 bg-[#090814]">
          <div className="w-10 h-10 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
          <div className="font-display text-sm tracking-widest">ĐANG THẮP LỬA TRẠI HUYẾT NGUYỆT...</div>
        </div>
      ) : !profile ? (
        <AuthScreen />
      ) : currentRoom ? (
        <GameArenaRoom room={currentRoom} />
      ) : (
        <div className="relative min-h-screen flex flex-col overflow-x-hidden">
          {/* Persistent Live 3D Campfire World behind the entire Desktop Game App */}
          <MenuBackdrop3D skinId={profile.equippedSkin} petId={profile.equippedPet} />

          <AppShellNav />

          <main className="relative z-10 flex-1 px-4 md:px-6 pt-3 pb-24 md:pb-10">
            {activeTab === 'lobby' && <HomeLobbyBrowser />}
            {activeTab === 'shop' && <ShopAndLocker />}
            {activeTab === 'gacha' && <GachaChestView />}
            {activeTab === 'roles' && <RoleEncyclopedia />}
            {activeTab === 'profile' && <ProfileLeaderboard />}
          </main>
        </div>
      )}

      {/* Global Toast Notifications */}
      <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() => dismissToast(t.id)}
            className={`pointer-events-auto cursor-pointer rounded-2xl px-4 py-2 text-xs font-extrabold shadow-2xl border backdrop-blur-xl transition ${
              t.type === 'error'
                ? 'bg-rose-950/95 border-rose-400/60 text-rose-100'
                : t.type === 'success'
                  ? 'bg-emerald-950/95 border-emerald-400/60 text-emerald-100'
                  : 'bg-black/90 border-amber-400/50 text-amber-100'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </>
  );
}

export default App;
