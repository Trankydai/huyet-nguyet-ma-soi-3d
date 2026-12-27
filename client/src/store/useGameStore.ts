import { create } from 'zustand';
import type { RoomListItem, RoomStateSnapshot, UserProfile } from '@werewolf/shared';

export type ActiveTab = 'lobby' | 'shop' | 'roles' | 'profile';

interface ToastMessage {
  id: number;
  type: 'info' | 'success' | 'error';
  text: string;
}

interface GameStore {
  token: string | null;
  profile: UserProfile | null;
  activeTab: ActiveTab;
  connected: boolean;
  rooms: RoomListItem[];
  currentRoom: RoomStateSnapshot | null;
  toasts: ToastMessage[];
  soundEnabled: boolean;

  setAuth: (token: string, profile: UserProfile) => void;
  setProfile: (profile: UserProfile) => void;
  logout: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  setConnected: (connected: boolean) => void;
  setRooms: (rooms: RoomListItem[]) => void;
  setCurrentRoom: (room: RoomStateSnapshot | null) => void;
  pushToast: (text: string, type?: 'info' | 'success' | 'error') => void;
  dismissToast: (id: number) => void;
  toggleSound: () => void;
}

let toastSeq = 1;

export const useGameStore = create<GameStore>((set) => ({
  token: localStorage.getItem('hn_token'),
  profile: null,
  activeTab: 'lobby',
  connected: false,
  rooms: [],
  currentRoom: null,
  toasts: [],
  soundEnabled: true,

  setAuth: (token, profile) => {
    localStorage.setItem('hn_token', token);
    set({ token, profile });
  },
  setProfile: (profile) => set({ profile }),
  logout: () => {
    localStorage.removeItem('hn_token');
    set({ token: null, profile: null, currentRoom: null, connected: false });
  },
  setActiveTab: (activeTab) => set({ activeTab }),
  setConnected: (connected) => set({ connected }),
  setRooms: (rooms) => set({ rooms }),
  setCurrentRoom: (currentRoom) => set({ currentRoom }),
  pushToast: (text, type = 'info') => {
    const id = toastSeq++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, type, text }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4000);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
}));
