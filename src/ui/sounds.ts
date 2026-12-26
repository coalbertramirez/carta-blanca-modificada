let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume();
  }
  return ctx;
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.06): void {
  const audio = getCtx();
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audio.currentTime);
  gain.gain.setValueAtTime(volume, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + duration);
}

export const SoundFX = {
  cardMove(enabled: boolean): void {
    if (!enabled) return;
    playTone(320, 0.05, 'triangle', 0.05);
  },
  cardToFoundation(enabled: boolean): void {
    if (!enabled) return;
    playTone(520, 0.07, 'sine', 0.06);
  },
  undo(enabled: boolean): void {
    if (!enabled) return;
    playTone(250, 0.06, 'sine', 0.04);
  },
  invalid(enabled: boolean): void {
    if (!enabled) return;
    playTone(150, 0.09, 'sawtooth', 0.03);
  },
  win(enabled: boolean): void {
    if (!enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => playTone(n, 0.24, 'triangle', 0.08), idx * 110);
    });
  }
};
