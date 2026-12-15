import { MusicPreset } from '../types';

interface ChordProgression {
  tempoMs: number;
  chords: number[][];
  waveform: OscillatorType;
  gain: number;
}

const PROGRESSIONS: Record<Exclude<MusicPreset, 'custom-url' | 'none'>, ChordProgression> = {
  'romantic-piano': {
    tempoMs: 2600,
    // Warm Fmaj7 -> Dm7 -> Bbmaj7 -> C6 (Hz)
    chords: [
      [174.61, 220.0, 261.63, 329.63, 440.0],
      [146.83, 220.0, 261.63, 349.23, 392.0],
      [116.54, 174.61, 220.0, 293.66, 349.23],
      [130.81, 196.0, 261.63, 329.63, 392.0],
    ],
    waveform: 'sine',
    gain: 0.055,
  },
  'gentle-strings': {
    tempoMs: 3200,
    // Serene Dmaj7 -> Bm7 -> Gmaj7 -> Asus4
    chords: [
      [146.83, 220.0, 277.18, 369.99],
      [123.47, 185.0, 246.94, 293.66],
      [98.0, 196.0, 246.94, 369.99],
      [110.0, 220.0, 293.66, 329.63],
    ],
    waveform: 'triangle',
    gain: 0.04,
  },
  'editorial-ambient': {
    tempoMs: 3400,
    // Minimalist Am9 -> Fmaj7 -> Cmaj9 -> Em7
    chords: [
      [110.0, 164.81, 246.94, 261.63],
      [87.31, 174.61, 220.0, 329.63],
      [130.81, 196.0, 246.94, 293.66],
      [82.41, 164.81, 246.94, 293.66],
    ],
    waveform: 'sine',
    gain: 0.045,
  },
};

let sharedAudioCtx: AudioContext | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Call synchronously inside a user gesture (e.g. clicking "Desbloquear Álbum")
 * so browsers allow automatic background music immediately when the album opens.
 */
export function unlockWebAudio(): void {
  try {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private chordIndex = 0;
  private isRunning = false;
  private muted = false;

  public async start(preset: Exclude<MusicPreset, 'custom-url' | 'none'>): Promise<boolean> {
    this.stop();
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    if (ctx.state !== 'running') {
      return false;
    }

    this.ctx = ctx;
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 1;
    this.masterGain.connect(this.ctx.destination);

    const prog = PROGRESSIONS[preset];
    this.isRunning = true;
    this.chordIndex = 0;

    const triggerChord = () => {
      if (!this.isRunning || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const notes = prog.chords[this.chordIndex % prog.chords.length];
      this.chordIndex += 1;

      notes.forEach((freq, i) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const noteGain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = prog.waveform;
        osc.frequency.setValueAtTime(freq, now + i * 0.14);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1100, now);

        const attackStart = now + i * 0.14;
        const durationSec = (prog.tempoMs / 1000) * 1.15;

        noteGain.gain.setValueAtTime(0.0001, attackStart);
        noteGain.gain.exponentialRampToValueAtTime(prog.gain / Math.sqrt(notes.length), attackStart + 0.45);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, attackStart + durationSec);

        osc.connect(filter);
        filter.connect(noteGain);
        noteGain.connect(this.masterGain);

        osc.start(attackStart);
        osc.stop(attackStart + durationSec + 0.08);
      });
    };

    triggerChord();
    this.timerId = window.setInterval(triggerChord, prog.tempoMs);
    return true;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 1, this.ctx.currentTime, 0.08);
    }
  }

  public stop() {
    this.isRunning = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.masterGain = null;
    }
    this.ctx = null;
  }
}

export const MUSIC_PRESET_LABELS: Record<MusicPreset, string> = {
  'romantic-piano': 'Piano Romântico (Ideal para Casal)',
  'gentle-strings': 'Cordas & Piano Suave (Gestante / Família)',
  'editorial-ambient': 'Ambiente Minimalista (Moda / Corporativo)',
  'custom-url': 'Link de Música MP3 Personalizado',
  none: 'Sem música neste álbum',
};
