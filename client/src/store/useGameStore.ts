import { create } from 'zustand';
import type { RoomListItem, RoomStateSnapshot, UserProfile } from '@werewolf/shared';
import type { VoiceMode } from '../lib/voiceManager';

export type ActiveTab = 'lobby' | 'shop' | 'gacha' | 'roles' | 'profile';

interface ToastMessage {
  id: number;
  type: 'info' | 'success' | 'error';
  text: string;
}

export interface AudioPrefs {
  voiceMode: VoiceMode;
  pttKey: string; // KeyboardEvent.code e.g. 'KeyV'
  vadThreshold: number; // 2..50
  masterVoiceVolume: number; // 0..1.5
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  inputDeviceId: string;
  peerVolumes: Record<string, number>; // playerId -> 0..2
  mutedPeers: Record<string, boolean>;
}

const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  voiceMode: 'ptt',
  pttKey: 'KeyV',
  vadThreshold: 10,
  masterVoiceVolume: 1.0,
  sfxEnabled: true,
  sfxVolume: 0.8,
  inputDeviceId: '',
  peerVolumes: {},
  mutedPeers: {},
};

function loadAudioPrefs(): AudioPrefs {
  try {
    const raw = localStorage.getItem('hn_audio_prefs');
    if (!raw) return DEFAULT_AUDIO_PREFS;
    return { ...DEFAULT_AUDIO_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AUDIO_PREFS;
  }
}

function saveAudioPrefs(prefs: AudioPrefs): void {
  try {
    localStorage.setItem('hn_audio_prefs', JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

interface GameStore {
  token: string | null;
  profile: UserProfile | null;
  activeTab: ActiveTab;
  connected: boolean;
  rooms: RoomListItem[];
  currentRoom: RoomStateSnapshot | null;
  toasts: ToastMessage[];
  audioPrefs: AudioPrefs;

  setAuth: (token: string, profile: UserProfile) => void;
  setProfile: (profile: UserProfile) => void;
  logout: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  setConnected: (connected: boolean) => void;
  setRooms: (rooms: RoomListItem[]) => void;
  setCurrentRoom: (room: RoomStateSnapshot | null) => void;
  pushToast: (text: string, type?: 'info' | 'success' | 'error') => void;
  dismissToast: (id: number) => void;
  updateAudioPrefs: (partial: Partial<AudioPrefs>) => void;
  setPeerVolume: (playerId: string, volume: number) => void;
  toggleMutePeer: (playerId: string) => void;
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
  audioPrefs: loadAudioPrefs(),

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
    }, 3800);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  updateAudioPrefs: (partial) =>
    set((s) => {
      const next = { ...s.audioPrefs, ...partial };
      saveAudioPrefs(next);
      return { audioPrefs: next };
    }),
  setPeerVolume: (playerId, volume) =>
    set((s) => {
      const next = {
        ...s.audioPrefs,
        peerVolumes: { ...s.audioPrefs.peerVolumes, [playerId]: volume },
      };
      saveAudioPrefs(next);
      return { audioPrefs: next };
    }),
  toggleMutePeer: (playerId) =>
    set((s) => {
      const next = {
        ...s.audioPrefs,
        mutedPeers: {
          ...s.audioPrefs.mutedPeers,
          [playerId]: !s.audioPrefs.mutedPeers[playerId],
        },
      };
      saveAudioPrefs(next);
      return { audioPrefs: next };
    }),
}));
