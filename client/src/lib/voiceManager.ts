import type { Socket } from 'socket.io-client';

export type VoiceMode = 'ptt' | 'open' | 'muted';

interface PeerEntry {
  pc: RTCPeerConnection;
  gainNode: GainNode | null;
  anchorAudio: HTMLAudioElement | null;
  makingOffer: boolean;
  polite: boolean;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

/**
 * Production-grade Mesh WebRTC Voice Chat Manager for up to 16 players:
 * - Perfect negotiation to eliminate offer glare
 * - Per-player GainNode volume mixer (0%..200%) + Mute
 * - Push-to-Talk (PTT) & Open Mic (VAD) with real-time RMS level meter
 * - Automatic channel gating (Day / Wolf Night / Ghost)
 */
class VoiceManager {
  private socket: Socket | null = null;
  private myPlayerId: string | null = null;
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private peers = new Map<string, PeerEntry>();

  private mode: VoiceMode = 'ptt';
  private pttPressed = false;
  private canTransmitByPhase = true;
  private vadThreshold = 8; // 0..100
  private masterVolume = 1.0; // 0..1.5
  private peerVolumes = new Map<string, number>(); // playerId -> 0..2
  private mutedPeers = new Set<string>();
  private allowedHearPeers: Set<string> | null = null; // null = hear all

  private active = false;
  private isCurrentlySpeaking = false;
  private meterTimer: number | null = null;
  private onLevelChange: ((level: number, transmitting: boolean) => void) | null = null;
  private onStatusChange: ((joined: boolean, error?: string) => void) | null = null;

  private boundOnPeerJoined = (data: { playerId: string }) => this.handlePeerJoined(data.playerId);
  private boundOnPeerLeft = (data: { playerId: string }) => this.removePeer(data.playerId);
  private boundOnSignal = (data: { fromPlayerId: string; signal: unknown }) =>
    void this.handleSignal(data.fromPlayerId, data.signal);

  isJoined(): boolean {
    return this.active;
  }

  setCallbacks(
    onLevelChange: (level: number, transmitting: boolean) => void,
    onStatusChange: (joined: boolean, error?: string) => void
  ): void {
    this.onLevelChange = onLevelChange;
    this.onStatusChange = onStatusChange;
  }

  async join(
    socket: Socket,
    myPlayerId: string,
    existingPeerIds: string[],
    deviceId?: string
  ): Promise<boolean> {
    if (this.active && this.myPlayerId === myPlayerId && this.socket === socket) {
      return true;
    }
    this.leave();

    this.socket = socket;
    this.myPlayerId = myPlayerId;

    try {
      const audioConstraint: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      };
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint, video: false });
    } catch {
      this.onStatusChange?.(false, 'Không thể mở Micro. Hãy cấp quyền Micro trên trình duyệt.');
      return false;
    }

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx();
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }

    // Local mic analyser for VAD + live volume meter
    const source = this.audioCtx.createMediaStreamSource(this.localStream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 256;
    source.connect(this.analyser);

    this.active = true;
    this.applyLocalTrackEnabled();

    socket.on('voice:peer_joined', this.boundOnPeerJoined);
    socket.on('voice:peer_left', this.boundOnPeerLeft);
    socket.on('voice:signal', this.boundOnSignal);
    socket.emit('voice:join');

    // Connect to all existing human peers in the room
    for (const pid of existingPeerIds) {
      if (pid !== myPlayerId) {
        this.ensurePeerConnection(pid);
      }
    }

    this.startMeterLoop();
    this.onStatusChange?.(true);
    return true;
  }

  leave(): void {
    if (this.meterTimer !== null) {
      window.clearInterval(this.meterTimer);
      this.meterTimer = null;
    }
    if (this.socket) {
      this.socket.off('voice:peer_joined', this.boundOnPeerJoined);
      this.socket.off('voice:peer_left', this.boundOnPeerLeft);
      this.socket.off('voice:signal', this.boundOnSignal);
      if (this.active) {
        this.socket.emit('voice:leave');
      }
    }
    for (const pid of Array.from(this.peers.keys())) {
      this.removePeer(pid);
    }
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.active = false;
    this.isCurrentlySpeaking = false;
    this.onLevelChange?.(0, false);
    this.onStatusChange?.(false);
  }

  setMode(mode: VoiceMode): void {
    this.mode = mode;
    this.applyLocalTrackEnabled();
  }

  setPttPressed(pressed: boolean): void {
    if (this.pttPressed === pressed) return;
    this.pttPressed = pressed;
    this.applyLocalTrackEnabled();
  }

  setVadThreshold(threshold: number): void {
    this.vadThreshold = Math.max(2, Math.min(60, threshold));
  }

  setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1.5, vol));
    this.refreshAllRemoteGains();
  }

  setPeerVolume(playerId: string, vol: number): void {
    this.peerVolumes.set(playerId, Math.max(0, Math.min(2.0, vol)));
    this.refreshPeerGain(playerId);
  }

  setPeerMuted(playerId: string, muted: boolean): void {
    if (muted) this.mutedPeers.add(playerId);
    else this.mutedPeers.delete(playerId);
    this.refreshPeerGain(playerId);
  }

  /**
   * Agrou-style automatic voice gating per game phase:
   * - canTalk: whether player is allowed to broadcast voice in current phase
   * - allowedHearIds: null (hear all) or exact Set of peer playerIds audible right now
   */
  updatePhaseGating(canTalk: boolean, allowedHearIds: Set<string> | null): void {
    this.canTransmitByPhase = canTalk;
    this.allowedHearPeers = allowedHearIds;
    this.applyLocalTrackEnabled();
    this.refreshAllRemoteGains();
  }

  private isTrackShouldTransmit(): boolean {
    if (!this.active || !this.canTransmitByPhase) return false;
    if (this.mode === 'muted') return false;
    if (this.mode === 'ptt') return this.pttPressed;
    return true;
  }

  private applyLocalTrackEnabled(): void {
    const enabled = this.isTrackShouldTransmit();
    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = enabled;
    });
    if (!enabled && this.isCurrentlySpeaking) {
      this.isCurrentlySpeaking = false;
      this.socket?.emit('voice:speaking', false);
    }
  }

  private startMeterLoop(): void {
    const dataArray = new Uint8Array(this.analyser ? this.analyser.frequencyBinCount : 128);
    this.meterTimer = window.setInterval(() => {
      if (!this.analyser || !this.active) return;
      this.analyser.getByteTimeDomainData(dataArray);
      let sumSq = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const centered = (dataArray[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / dataArray.length);
      const level = Math.min(100, Math.round(rms * 320));
      const canTransmit = this.isTrackShouldTransmit();
      const speaking =
        canTransmit && (this.mode === 'ptt' ? this.pttPressed : level >= this.vadThreshold);

      this.onLevelChange?.(canTransmit ? level : 0, speaking);

      if (speaking !== this.isCurrentlySpeaking) {
        this.isCurrentlySpeaking = speaking;
        this.socket?.emit('voice:speaking', speaking);
      }
    }, 95);
  }

  private handlePeerJoined(peerId: string): void {
    if (!this.active || peerId === this.myPlayerId) return;
    this.ensurePeerConnection(peerId);
  }

  private ensurePeerConnection(peerId: string): PeerEntry {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const polite = (this.myPlayerId ?? '') < peerId;
    const entry: PeerEntry = {
      pc,
      gainNode: null,
      anchorAudio: null,
      makingOffer: false,
      polite,
    };
    this.peers.set(peerId, entry);

    // Attach our local microphone tracks
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onnegotiationneeded = async () => {
      try {
        entry.makingOffer = true;
        await pc.setLocalDescription();
        this.socket?.emit('voice:signal', {
          targetPlayerId: peerId,
          signal: { description: pc.localDescription },
        });
      } catch {
        // Ignore transient glare errors
      } finally {
        entry.makingOffer = false;
      }
    };

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        this.socket?.emit('voice:signal', {
          targetPlayerId: peerId,
          signal: { candidate },
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
        try {
          pc.restartIce();
        } catch {
          // ignore
        }
      }
    };

    pc.ontrack = (event) => {
      const remoteStream = event.streams[0] || new MediaStream([event.track]);
      this.attachRemoteAudio(peerId, entry, remoteStream);
    };

    return entry;
  }

  private attachRemoteAudio(peerId: string, entry: PeerEntry, stream: MediaStream): void {
    // Anchor hidden muted <audio> element so Chrome/Chromium WebAudio MediaStreamSource never goes silent!
    if (!entry.anchorAudio) {
      const audioEl = document.createElement('audio');
      audioEl.srcObject = stream;
      audioEl.muted = true;
      audioEl.autoplay = true;
      void audioEl.play().catch(() => {});
      entry.anchorAudio = audioEl;
    }

    if (!this.audioCtx) return;
    try {
      const src = this.audioCtx.createMediaStreamSource(stream);
      const gain = this.audioCtx.createGain();
      src.connect(gain);
      gain.connect(this.audioCtx.destination);
      entry.gainNode = gain;
      this.refreshPeerGain(peerId);
    } catch {
      // Fallback: unmute anchor element directly
      if (entry.anchorAudio) {
        entry.anchorAudio.muted = false;
      }
    }
  }

  private async handleSignal(fromPlayerId: string, raw: unknown): Promise<void> {
    if (!this.active || !raw || typeof raw !== 'object') return;
    const signal = raw as { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
    const entry = this.ensurePeerConnection(fromPlayerId);
    const { pc } = entry;

    try {
      if (signal.description) {
        const offerCollision =
          signal.description.type === 'offer' && (entry.makingOffer || pc.signalingState !== 'stable');
        if (offerCollision && !entry.polite) return;

        await pc.setRemoteDescription(signal.description);
        if (signal.description.type === 'offer') {
          await pc.setLocalDescription();
          this.socket?.emit('voice:signal', {
            targetPlayerId: fromPlayerId,
            signal: { description: pc.localDescription },
          });
        }
      } else if (signal.candidate) {
        await pc.addIceCandidate(signal.candidate).catch(() => {});
      }
    } catch {
      // Resilient ignore of stale signaling messages
    }
  }

  private refreshPeerGain(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    const muted = this.mutedPeers.has(peerId);
    const allowedByPhase = this.allowedHearPeers === null || this.allowedHearPeers.has(peerId);
    const peerVol = this.peerVolumes.get(peerId) ?? 1.0;
    const effective = muted || !allowedByPhase ? 0 : peerVol * this.masterVolume;

    if (entry.gainNode && this.audioCtx) {
      entry.gainNode.gain.setTargetAtTime(effective, this.audioCtx.currentTime, 0.04);
    } else if (entry.anchorAudio) {
      entry.anchorAudio.muted = effective <= 0;
      entry.anchorAudio.volume = Math.min(1, effective);
    }
  }

  private refreshAllRemoteGains(): void {
    for (const pid of this.peers.keys()) {
      this.refreshPeerGain(pid);
    }
  }

  private removePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    try {
      entry.pc.close();
      entry.gainNode?.disconnect();
      if (entry.anchorAudio) {
        entry.anchorAudio.pause();
        entry.anchorAudio.srcObject = null;
      }
    } catch {
      // ignore
    }
    this.peers.delete(peerId);
  }
}

export const voiceManager = new VoiceManager();
