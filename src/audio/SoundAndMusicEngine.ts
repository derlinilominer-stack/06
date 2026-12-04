// ============================================================================
// SoundAndMusicEngine.ts — Global Theme Music (.ogg) + Declare War (.wav)
// + Global Division Radio Voices + Nuclear Siren & Crisp HOI4 Tactical SFX
// ============================================================================

import type { AudioCue } from '../sim/gameEngine';

export interface MusicTrackInfo {
  id: string;
  title: string;
  url: string;
}

export const MUSIC_PLAYLIST: MusicTrackInfo[] = [
  {
    id: 'command_overture',
    title: 'Global Command Overture',
    url: '/assets/aistudio/audio__music__2d6293ae.mp3',
  },
  {
    id: 'iron_mobilization',
    title: 'Iron Mobilization March',
    url: '/assets/aistudio/videoplayback-_5__f631a29e.mp3',
  },
  {
    id: 'nuclear_dawn',
    title: 'Strategic Deterrence',
    url: '/assets/aistudio/videoplayback-_4__a5013454.mp3',
  },
  {
    id: 'modern_theme',
    title: 'Horizon Main Theme',
    url: '/assets/aistudio/MD_maintheme_cefacb4f.ogg',
  },
];

const DECLARE_WAR_CLIP = '/assets/aistudio/player_declare_war_01_9c584f9e.wav';
const NUCLEAR_SIREN_CLIP = '/assets/aistudio/defcon---launch-detected-made-with-Voicemod_21d6d213.mp3';

const VOICE_IDLE_CLIPS = [
  '/assets/aistudio/us_idle_001_6bc855f3.wav',
  '/assets/aistudio/us_idle_002_56cc5787.wav',
  '/assets/aistudio/us_idle_003_0301a587.wav',
  '/assets/aistudio/us_idle_004_c72d5723.wav',
  '/assets/aistudio/us_idle_005_7755ebb2.wav',
  '/assets/aistudio/us_idle_006_1be272d0.wav',
  '/assets/aistudio/us_idle_007_65101303.wav',
];

const VOICE_MOVE_CLIPS = [
  '/assets/aistudio/us_move_001_dd1f453a.wav',
  '/assets/aistudio/us_move_002_e1d6ead4.wav',
  '/assets/aistudio/us_move_003_781641b9.wav',
  '/assets/aistudio/us_move_004_32c566b3.wav',
  '/assets/aistudio/us_move_005_710487be.wav',
  '/assets/aistudio/us_move_006_48f768dc.wav',
  '/assets/aistudio/us_move_007_9d53ad52.wav',
  '/assets/aistudio/us_move_008_0f61e1bd.wav',
];

const VOICE_POSITIVE_CLIPS = [
  '/assets/aistudio/us_positive_001_c3d4616a.wav',
  '/assets/aistudio/us_positive_002_7f27b552.wav',
  '/assets/aistudio/us_positive_003_5d968127.wav',
  '/assets/aistudio/us_positive_004_97a98c8e.wav',
  '/assets/aistudio/us_positive_005_1d5bdec7.wav',
  '/assets/aistudio/us_positive_006_6913f442.wav',
  '/assets/aistudio/us_positive_007_245482cf.wav',
];

const VOICE_NEUTRAL_CLIPS = [
  '/assets/aistudio/us_neutral_001_245482cf.wav',
  '/assets/aistudio/us_neutral_002_6913f442.wav',
  '/assets/aistudio/us_neutral_003_97a98c8e.wav',
  '/assets/aistudio/us_neutral_004_7f27b552.wav',
  '/assets/aistudio/us_neutral_005_5d968127.wav',
  '/assets/aistudio/us_neutral_006_1d5bdec7.wav',
  '/assets/aistudio/us_neutral_007_c3d4616a.wav',
];

const VOICE_RETREAT_CLIPS = [
  '/assets/aistudio/us_retreat_001_fa627ef6.wav',
  '/assets/aistudio/us_retreat_002_9aef913e.wav',
  '/assets/aistudio/us_retreat_003_eff9c6bd.wav',
  '/assets/aistudio/us_retreat_004_1d8bdf52.wav',
];

export class SoundAndMusicEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicEl: HTMLAudioElement | null = null;
  private currentTrackIndex = 0;
  private musicStarted = false;
  private musicDuckTimer: ReturnType<typeof setTimeout> | null = null;
  private musicDuckFactor = 1.0;

  private activeVoiceEl: HTMLAudioElement | null = null;
  private activeSirenEl: HTMLAudioElement | null = null;
  private activeWarEl: HTMLAudioElement | null = null;
  private lastVoiceTime = 0;

  public sfxMuted = false;
  public sfxVolume = 0.72;
  public musicMuted = false;
  public musicVolume = 0.38;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.ctx = new Ctx();
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxMuted ? 0 : this.sfxVolume;
        this.sfxGain.connect(this.ctx.destination);
        this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.ensureMusicStarted();
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.8);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public getTrackList(): MusicTrackInfo[] {
    return MUSIC_PLAYLIST;
  }

  public getCurrentTrackIndex(): number {
    return this.currentTrackIndex;
  }

  public getCurrentTrack(): MusicTrackInfo {
    return MUSIC_PLAYLIST[this.currentTrackIndex] ?? MUSIC_PLAYLIST[0];
  }

  public selectTrack(index: number): void {
    const wrapped = ((index % MUSIC_PLAYLIST.length) + MUSIC_PLAYLIST.length) % MUSIC_PLAYLIST.length;
    this.currentTrackIndex = wrapped;
    const track = this.getCurrentTrack();
    if (!this.musicEl) {
      this.ensureMusicStarted();
      return;
    }
    this.musicEl.src = track.url;
    this.musicEl.currentTime = 0;
    this.musicEl.volume = this.computeEffectiveMusicVolume();
    if (!this.musicMuted) {
      void this.musicEl.play().then(() => {
        this.musicStarted = true;
      }).catch(() => {});
    }
  }

  public nextTrack(): MusicTrackInfo {
    this.selectTrack(this.currentTrackIndex + 1);
    return this.getCurrentTrack();
  }

  public prevTrack(): MusicTrackInfo {
    this.selectTrack(this.currentTrackIndex - 1);
    return this.getCurrentTrack();
  }

  private ensureMusicStarted(): void {
    if (typeof window === 'undefined') return;
    if (!this.musicEl) {
      try {
        const audio = new Audio(this.getCurrentTrack().url);
        audio.loop = false;
        audio.preload = 'auto';
        audio.volume = this.computeEffectiveMusicVolume();
        audio.onended = () => {
          this.nextTrack();
        };
        this.musicEl = audio;
      } catch {
        return;
      }
    }
    if (this.musicMuted) {
      this.musicEl.pause();
      return;
    }
    if (!this.musicStarted || this.musicEl.paused) {
      void this.musicEl
        .play()
        .then(() => {
          this.musicStarted = true;
        })
        .catch(() => {
          // Will retry on next user gesture
        });
    }
  }

  private computeEffectiveMusicVolume(): number {
    if (this.musicMuted) return 0;
    return Math.max(0, Math.min(1, this.musicVolume * this.musicDuckFactor));
  }

  private applyMusicVolume(): void {
    if (this.musicEl) {
      this.musicEl.volume = this.computeEffectiveMusicVolume();
    }
  }

  private duckMusicTemporarily(factor: number, durationMs: number): void {
    this.musicDuckFactor = Math.min(this.musicDuckFactor, factor);
    this.applyMusicVolume();
    if (this.musicDuckTimer) clearTimeout(this.musicDuckTimer);
    this.musicDuckTimer = setTimeout(() => {
      this.musicDuckFactor = 1.0;
      this.applyMusicVolume();
    }, durationMs);
  }

  public setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(muted ? 0 : this.sfxVolume, this.ctx.currentTime, 0.05);
    }
  }

  public setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    if (this.musicEl) {
      if (muted) {
        this.musicEl.pause();
      } else {
        this.applyMusicVolume();
        this.ensureMusicStarted();
      }
    }
  }

  public setVolumes(sfxVol: number, musicVol?: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, sfxVol));
    if (typeof musicVol === 'number') {
      this.musicVolume = Math.max(0, Math.min(1, musicVol));
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxMuted ? 0 : this.sfxVolume, this.ctx.currentTime, 0.05);
    }
    this.applyMusicVolume();
  }

  public setMusicVolume(musicVol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, musicVol));
    this.applyMusicVolume();
  }

  public playCue(cue: AudioCue): void {
    if (this.sfxMuted || typeof window === 'undefined') return;
    this.unlock();

    if (cue === 'select_unit') {
      this.playVoiceClip(VOICE_IDLE_CLIPS);
      return;
    }
    if (cue === 'move_order') {
      this.playVoiceClip(VOICE_MOVE_CLIPS);
      return;
    }
    if (cue === 'attack_order') {
      const pool = Math.random() < 0.68 ? VOICE_POSITIVE_CLIPS : VOICE_NEUTRAL_CLIPS;
      this.playVoiceClip(pool);
      return;
    }
    if (cue === 'retreat_order') {
      this.playVoiceClip(VOICE_RETREAT_CLIPS);
      return;
    }
    if (cue === 'war_declared') {
      try {
        if (this.activeWarEl) {
          this.activeWarEl.pause();
        }
        const a = new Audio(DECLARE_WAR_CLIP);
        a.volume = Math.min(0.95, this.sfxVolume);
        this.activeWarEl = a;
        this.duckMusicTemporarily(0.32, 3200);
        void a.play().catch(() => {});
      } catch {
        // ignore autoplay restrictions
      }
      return;
    }
    if (cue === 'nuclear_launch') {
      try {
        if (this.activeSirenEl) {
          this.activeSirenEl.pause();
        }
        const a = new Audio(NUCLEAR_SIREN_CLIP);
        a.volume = Math.min(0.88, this.sfxVolume);
        this.activeSirenEl = a;
        this.duckMusicTemporarily(0.28, 4200);
        void a.play().catch(() => {});
      } catch {
        // ignore autoplay restrictions
      }
      return;
    }

    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    if (cue === 'click') {
      // Crisp HOI4 steel-ledger mechanical latch click
      this.playTone(960, 420, 0.028, 'triangle', 0.16, now);
      this.playNoiseBurst(0.022, 2400, 'bandpass', 0.08, now);
    } else if (cue === 'focus_done') {
      // Brass & steel command chord
      this.playTone(392, 392, 0.22, 'triangle', 0.15, now);
      this.playTone(493.88, 493.88, 0.24, 'triangle', 0.14, now + 0.06);
      this.playTone(587.33, 783.99, 0.32, 'sine', 0.15, now + 0.12);
    } else if (cue === 'peace_signed') {
      // Treaty seal chime
      this.playTone(329.63, 329.63, 0.26, 'triangle', 0.15, now);
      this.playTone(440, 440, 0.3, 'triangle', 0.14, now + 0.09);
      this.playTone(659.25, 659.25, 0.42, 'sine', 0.16, now + 0.18);
    } else if (cue === 'un_intervention') {
      // Diplomatic UN gavel + dual-tone dispatch alert
      this.playTone(523.25, 523.25, 0.16, 'sine', 0.17, now);
      this.playTone(659.25, 659.25, 0.26, 'sine', 0.16, now + 0.12);
      this.playTone(392, 392, 0.34, 'triangle', 0.12, now + 0.22);
    } else if (cue === 'occupation_zone') {
      // Low command stamp + metallic confirmation
      this.playTone(196, 261.63, 0.18, 'sawtooth', 0.13, now);
      this.playTone(523.25, 587.33, 0.22, 'triangle', 0.14, now + 0.08);
    } else if (cue === 'explosion') {
      // Heavy artillery/impact thud + filtered blast crackle
      this.playTone(115, 30, 0.45, 'sawtooth', 0.28, now);
      this.playNoiseBurst(0.38, 620, 'lowpass', 0.24, now);
    }
  }

  private playVoiceClip(clips: string[]): void {
    const nowMs = performance.now();
    if (nowMs - this.lastVoiceTime < 440) return;
    this.lastVoiceTime = nowMs;

    const url = clips[Math.floor(Math.random() * clips.length)];
    try {
      if (this.activeVoiceEl) {
        this.activeVoiceEl.pause();
      }
      const el = new Audio(url);
      el.volume = Math.min(0.95, this.sfxVolume * 0.9);
      this.activeVoiceEl = el;
      this.duckMusicTemporarily(0.58, 1700);
      void el.play().catch(() => {});
    } catch {
      // ignore playback restriction before user interaction
    }
  }

  private playTone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    amp: number,
    startAt: number
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, startAt);
    osc.frequency.exponentialRampToValueAtTime(Math.max(22, f1), startAt + dur);
    g.gain.setValueAtTime(0.001, startAt);
    g.gain.linearRampToValueAtTime(amp, startAt + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, startAt + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.03);
  }

  private playNoiseBurst(
    dur: number,
    cutoffHz: number,
    filterType: BiquadFilterType,
    amp: number,
    startAt: number
  ): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(cutoffHz, startAt);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, startAt);
    g.gain.linearRampToValueAtTime(amp, startAt + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, startAt + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(startAt);
    src.stop(startAt + dur + 0.02);
  }

  public dispose(): void {
    if (this.musicDuckTimer) {
      clearTimeout(this.musicDuckTimer);
      this.musicDuckTimer = null;
    }
    if (this.musicEl) {
      this.musicEl.pause();
      this.musicEl.src = '';
      this.musicEl = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
