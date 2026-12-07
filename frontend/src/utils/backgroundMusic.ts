import { useCallback, useEffect, useRef, useState } from 'react';

const MELODY = [659.25, 0, 783.99, 659.25, 880, 659.25, 783.99, 0, 659.25, 523.25, 587.33, 659.25, 783.99, 0, 880, 783.99];
const BASS = [130.81, 98, 110, 87.31];
const CHORDS = [
  [261.63, 329.63, 392],
  [196, 246.94, 293.66],
  [220, 261.63, 329.63],
  [174.61, 220, 261.63],
];
const STEP_MS = 250;

function savedVolume() {
  try {
    const stored = localStorage.getItem('spinora.music.volume');
    const value = stored === null ? 0.9 : Number(stored);
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.9;
  } catch { return 0.9; }
}

function playNote(context: AudioContext, output: GainNode, frequency: number, when: number, peak: number, wave: OscillatorType, length: number) {
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(frequency, when);
  envelope.gain.setValueAtTime(0.0001, when);
  envelope.gain.exponentialRampToValueAtTime(peak, when + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.0001, when + length);
  oscillator.connect(envelope).connect(output);
  oscillator.start(when);
  oscillator.stop(when + length + 0.01);
}

export function useBackgroundMusic(active = true) {
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem('spinora.music') !== '0'; } catch { return true; }
  });
  const [volume, setVolume] = useState(savedVolume);
  const [playing, setPlaying] = useState(false);
  const context = useRef<AudioContext | null>(null);
  const master = useRef<GainNode | null>(null);
  const volumeRef = useRef(volume);
  const timer = useRef<number>();
  const started = useRef(false);

  const stop = useCallback(() => {
    started.current = false;
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    timer.current = undefined;
    const current = context.current;
    context.current = null;
    master.current = null;
    setPlaying(false);
    if (current && current.state !== 'closed') void current.close();
  }, []);

  const start = useCallback(async () => {
    if (!enabled || !active || started.current || !window.AudioContext) return;
    let current: AudioContext;
    try { current = context.current ?? (context.current = new AudioContext()); } catch { return; }
    try { await current.resume(); } catch { return; }
    if (current.state !== 'running' || started.current) return;

    const output = current.createGain();
    output.gain.setValueAtTime(volumeRef.current, current.currentTime);
    const limiter = current.createDynamicsCompressor();
    limiter.threshold.value = -5;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;
    output.connect(limiter).connect(current.destination);
    master.current = output;
    started.current = true;
    setPlaying(true);

    let step = 0;
    const playStep = () => {
      if (!started.current || current.state !== 'running' || !master.current) return;
      const now = current.currentTime;
      const melodyNote = MELODY[step];
      if (melodyNote) playNote(current, output, melodyNote, now, 0.24, 'triangle', 0.17);
      if (step % 4 === 0) {
        const chord = step / 4;
        playNote(current, output, BASS[chord], now, 0.22, 'sine', 0.32);
        CHORDS[chord].forEach((note) => playNote(current, output, note, now, 0.05, 'square', 0.12));
      }
      step = (step + 1) % MELODY.length;
      timer.current = window.setTimeout(playStep, STEP_MS);
    };
    playStep();
  }, [active, enabled]);

  useEffect(() => {
    const unlock = () => { void start(); };
    if (enabled && active) {
      void start();
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock);
    }
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stop();
    };
  }, [active, enabled, start, stop]);

  useEffect(() => {
    volumeRef.current = volume;
    try { localStorage.setItem('spinora.music.volume', String(volume)); } catch { /* storage unavailable */ }
    if (master.current && context.current) master.current.gain.setTargetAtTime(volume, context.current.currentTime, 0.04);
  }, [volume]);

  const toggle = () => {
    setEnabled((value) => {
      const next = !value;
      try { localStorage.setItem('spinora.music', next ? '1' : '0'); } catch { /* storage unavailable */ }
      return next;
    });
  };
  return { enabled, playing, volume, setVolume, toggle };
}
