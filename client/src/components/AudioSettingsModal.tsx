import { useEffect, useState } from 'react';
import { Keyboard, Mic, MicOff, Sliders, Volume2, VolumeX, X } from 'lucide-react';
import type { PlayerPublicState } from '@werewolf/shared';
import { sound } from '../lib/sound';
import { voiceManager, type VoiceMode } from '../lib/voiceManager';
import { useGameStore } from '../store/useGameStore';

interface AudioSettingsModalProps {
  open: boolean;
  onClose: () => void;
  players: PlayerPublicState[];
  myPlayerId: string | null;
  voiceJoined: boolean;
  micLevel: number;
  onJoinOrReconnectVoice: (deviceId?: string) => void;
  onLeaveVoice: () => void;
}

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'SPACE';
  if (code === 'Backquote') return '`';
  return code.toUpperCase();
}

export function AudioSettingsModal({
  open,
  onClose,
  players,
  myPlayerId,
  voiceJoined,
  micLevel,
  onJoinOrReconnectVoice,
  onLeaveVoice,
}: AudioSettingsModalProps) {
  const { audioPrefs, updateAudioPrefs, setPeerVolume, toggleMutePeer } = useGameStore();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [capturingKey, setCapturingKey] = useState(false);

  useEffect(() => {
    if (!open || !navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => setDevices(list.filter((d) => d.kind === 'audioinput')))
      .catch(() => {});
  }, [open, voiceJoined]);

  useEffect(() => {
    if (!capturingKey) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setCapturingKey(false);
        return;
      }
      updateAudioPrefs({ pttKey: e.code });
      setCapturingKey(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturingKey, updateAudioPrefs]);

  if (!open) return null;

  const remoteHumans = players.filter((p) => p.id !== myPlayerId && !p.isBot);

  const handleModeChange = (mode: VoiceMode) => {
    sound.playClick();
    updateAudioPrefs({ voiceMode: mode });
    voiceManager.setMode(mode);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl bg-[#0e0c1a]/95 border border-amber-400/30 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-extrabold text-amber-200">
                Cài Đặt Âm Thanh &amp; Micro Thoại
              </h2>
              <p className="text-[11px] text-slate-400">
                Điều chỉnh chế độ Đè giữ để nói (Push-to-Talk) &amp; âm lượng riêng từng người chơi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {/* Voice Connection & Live Mic Test */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    voiceJoined
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {voiceJoined ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                </div>
                <div>
                  <div className="text-sm font-bold text-white">
                    {voiceJoined ? 'Kênh Thoại WebRTC Đang Hoạt Động' : 'Chưa Kết Nối Kênh Thoại'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Tự động lọc ồn, khử vọng &amp; giữ kết nối ổn định trong lúc thảo luận
                  </div>
                </div>
              </div>

              {voiceJoined ? (
                <button
                  type="button"
                  onClick={onLeaveVoice}
                  className="rounded-xl bg-rose-600/80 hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Ngắt Kênh Thoại
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onJoinOrReconnectVoice(audioPrefs.inputDeviceId || undefined)}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Kết Nối Micro Ngay
                </button>
              )}
            </div>

            {/* Live Mic Input Level Meter */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Kiểm tra tín hiệu Micro</span>
                <span className="font-mono text-emerald-300">{micLevel}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-900 overflow-hidden border border-white/5">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500 transition-all duration-75"
                  style={{ width: `${Math.min(100, micLevel)}%` }}
                />
              </div>
            </div>

            {/* Input Device Selector */}
            {devices.length > 0 && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs text-slate-300">Thiết bị Micro đầu vào</span>
                <select
                  value={audioPrefs.inputDeviceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    updateAudioPrefs({ inputDeviceId: id });
                    if (voiceJoined) onJoinOrReconnectVoice(id || undefined);
                  }}
                  className="max-w-[280px] rounded-xl bg-slate-900 border border-white/15 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="">Mặc định hệ thống</option>
                  {devices.map((d, idx) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Micro #${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Voice Transmission Mode: Push-to-Talk / Open Mic / Muted */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Chế Độ Micro</div>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                {
                  id: 'ptt' as VoiceMode,
                  title: 'Đè Giữ Để Nói',
                  desc: `Giữ phím [${formatKeyCode(audioPrefs.pttKey)}] khi nói`,
                },
                {
                  id: 'open' as VoiceMode,
                  title: 'Mở Tự Do',
                  desc: 'Tự nhận giọng nói khi thảo luận',
                },
                {
                  id: 'muted' as VoiceMode,
                  title: 'Tắt Tiếng Mic',
                  desc: 'Chỉ nghe, không phát tiếng',
                },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeChange(m.id)}
                  className={`rounded-2xl p-3 text-left border transition cursor-pointer ${
                    audioPrefs.voiceMode === m.id
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : 'bg-white/[0.02] border-white/10 text-slate-400 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-extrabold">{m.title}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{m.desc}</div>
                </button>
              ))}
            </div>

            {/* Keybind picker for Push-To-Talk */}
            {audioPrefs.voiceMode === 'ptt' && (
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] border border-white/10 px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-200">
                  <Keyboard className="w-4 h-4 text-amber-400" />
                  <span>Phím đè giữ để nói (Push-to-Talk)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCapturingKey(true)}
                  className={`rounded-xl px-4 py-1.5 text-xs font-extrabold font-mono border cursor-pointer ${
                    capturingKey
                      ? 'bg-amber-500 text-slate-950 border-amber-200 animate-pulse'
                      : 'bg-slate-900 text-amber-300 border-amber-400/40 hover:bg-slate-800'
                  }`}
                >
                  {capturingKey ? 'Nhấn 1 phím bất kỳ...' : `[ ${formatKeyCode(audioPrefs.pttKey)} ] — Đổi phím`}
                </button>
              </div>
            )}

            {/* Open mic sensitivity slider */}
            {audioPrefs.voiceMode === 'open' && (
              <div className="flex items-center justify-between gap-4 rounded-xl bg-white/[0.03] border border-white/10 px-4 py-2.5">
                <span className="text-xs text-slate-300">Ngưỡng nhận giọng nói ({audioPrefs.vadThreshold}%)</span>
                <input
                  type="range"
                  min={3}
                  max={40}
                  value={audioPrefs.vadThreshold}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    updateAudioPrefs({ vadThreshold: v });
                    voiceManager.setVadThreshold(v);
                  }}
                  className="w-44 accent-amber-400"
                />
              </div>
            )}
          </div>

          {/* Master Volumes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-slate-200">Âm lượng thoại chung</span>
                <span className="font-mono text-amber-300">{Math.round(audioPrefs.masterVoiceVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={150}
                value={Math.round(audioPrefs.masterVoiceVolume * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  updateAudioPrefs({ masterVoiceVolume: v });
                  voiceManager.setMasterVolume(v);
                }}
                className="w-full accent-amber-400"
              />
            </div>

            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-slate-200">Âm lượng hiệu ứng game</span>
                <span className="font-mono text-amber-300">
                  {audioPrefs.sfxEnabled ? `${Math.round(audioPrefs.sfxVolume * 100)}%` : 'Tắt'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={audioPrefs.sfxEnabled ? Math.round(audioPrefs.sfxVolume * 100) : 0}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  updateAudioPrefs({ sfxVolume: v, sfxEnabled: v > 0 });
                  sound.sfxVolume = v;
                  sound.enabled = v > 0;
                }}
                className="w-full accent-amber-400"
              />
            </div>
          </div>

          {/* PER-PLAYER VOLUME MIXER */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Âm Lượng Mic Từng Người Chơi Trong Phòng ({remoteHumans.length})
            </div>
            {remoteHumans.length === 0 ? (
              <div className="rounded-2xl bg-white/[0.02] border border-dashed border-white/10 p-4 text-center text-xs text-slate-400">
                Khi có người chơi thật khác vào phòng, bạn có thể chỉnh riêng âm lượng (0% – 200%) hoặc tắt tiếng từng người tại đây.
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {remoteHumans.map((p) => {
                  const vol = audioPrefs.peerVolumes[p.id] ?? 1.0;
                  const muted = Boolean(audioPrefs.mutedPeers[p.id]);
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] border border-white/10 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full ${p.isSpeaking ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                        <span className="text-xs font-bold text-white truncate">{p.displayName}</span>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <input
                          type="range"
                          min={0}
                          max={200}
                          disabled={muted}
                          value={muted ? 0 : Math.round(vol * 100)}
                          onChange={(e) => {
                            const next = Number(e.target.value) / 100;
                            setPeerVolume(p.id, next);
                            voiceManager.setPeerVolume(p.id, next);
                          }}
                          className="w-28 accent-emerald-400"
                        />
                        <span className="w-10 text-right font-mono text-[11px] text-slate-300">
                          {muted ? '0%' : `${Math.round(vol * 100)}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            toggleMutePeer(p.id);
                            voiceManager.setPeerMuted(p.id, !muted);
                          }}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            muted
                              ? 'bg-rose-600/80 text-white'
                              : 'bg-white/10 hover:bg-white/20 text-slate-200'
                          }`}
                          title={muted ? 'Bật lại tiếng' : 'Tắt tiếng người này'}
                        >
                          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
