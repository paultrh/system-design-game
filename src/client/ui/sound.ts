import { loadSave, updateSave } from './storage';

/** Tiny synthesised sound effects: no audio files to download or license. */
interface Note {
  freq: number;
  to?: number;
  at?: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
}

const SOUNDS = {
  place: [{ freq: 320, to: 480, duration: 0.07, type: 'triangle' }],
  link: [
    { freq: 520, duration: 0.05, type: 'triangle' },
    { freq: 780, at: 0.05, duration: 0.08, type: 'triangle' },
  ],
  remove: [{ freq: 420, to: 180, duration: 0.12, type: 'triangle' }],
  denied: [{ freq: 170, duration: 0.12, type: 'square', gain: 0.4 }],
  cash: [{ freq: 1180, duration: 0.04, type: 'sine', gain: 0.18 }],
  fail: [{ freq: 210, to: 130, duration: 0.09, type: 'sawtooth', gain: 0.25 }],
  crash: [{ freq: 160, to: 45, duration: 0.45, type: 'sawtooth', gain: 0.8 }],
  squash: [{ freq: 700, to: 240, duration: 0.07, type: 'square', gain: 0.5 }],
  alert: [
    { freq: 660, duration: 0.11, type: 'square', gain: 0.4 },
    { freq: 520, at: 0.14, duration: 0.14, type: 'square', gain: 0.4 },
  ],
  start: [
    { freq: 392, duration: 0.1, type: 'triangle' },
    { freq: 523, at: 0.1, duration: 0.1, type: 'triangle' },
    { freq: 659, at: 0.2, duration: 0.16, type: 'triangle' },
  ],
  win: [523, 659, 784, 1047].map((freq, i) => ({
    freq,
    at: i * 0.12,
    duration: 0.22,
    type: 'triangle' as const,
  })),
  lose: [392, 330, 262].map((freq, i) => ({
    freq,
    at: i * 0.18,
    duration: 0.26,
    type: 'triangle' as const,
  })),
} satisfies Record<string, Note[]>;

type SoundName = keyof typeof SOUNDS;

const VOLUME = 0.12;
const MIN_GAP_MS = 45;

class SoundPlayer {
  private context: AudioContext | null = null;
  private readonly lastPlayed = new Map<SoundName, number>();
  muted = loadSave().muted;

  toggle(): boolean {
    this.muted = !this.muted;
    updateSave({ muted: this.muted });
    return this.muted;
  }

  play(name: SoundName): void {
    const now = performance.now();
    if (this.muted || now - (this.lastPlayed.get(name) ?? -Infinity) < MIN_GAP_MS) return;
    // Browsers only allow audio once the player has interacted with the page.
    if (!navigator.userActivation?.hasBeenActive) return;
    this.lastPlayed.set(name, now);
    this.context ??= new AudioContext();
    for (const note of SOUNDS[name] as Note[]) this.playNote(this.context, note);
  }

  private playNote(context: AudioContext, note: Note): void {
    const start = context.currentTime + (note.at ?? 0);
    const end = start + note.duration;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = note.type ?? 'sine';
    oscillator.frequency.setValueAtTime(note.freq, start);
    if (note.to) oscillator.frequency.exponentialRampToValueAtTime(note.to, end);
    gain.gain.setValueAtTime(VOLUME * (note.gain ?? 1), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end);
  }
}

export const sound = new SoundPlayer();
