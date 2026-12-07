import { useCallback, useEffect, useRef, useState } from 'react';

const CHORDS = [
  [174.61, 220, 261.63, 329.63],
  [146.83, 174.61, 220, 261.63],
  [116.54, 146.83, 174.61, 220],
  [130.81, 164.81, 196, 233.08],
];

export function useBackgroundMusic() {
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem('spinora.music') !== '0'; } catch { return true; }
  });
  const [playing, setPlaying] = useState(false);
  const context = useRef<AudioContext | null>(null);
  const timer = useRef<number>();
  const started = useRef(false);
  const chordIndex = useRef(0);

  const stop = useCallback(() => {
    started.current = false;
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    timer.current = undefined;
    const current = context.current;
    context.current = null;
    setPlaying(false);
    if (current && current.state !== 'closed') void current.close();
  }, []);

  const start = useCallback(async () => {
    if (!enabled || started.current || !window.AudioContext) return;
    let current: AudioContext;
    try { current = context.current ?? (context.current = new AudioContext()); } catch { return; }
    try { await current.resume(); } catch { return; }
    if (current.state !== 'running' || started.current) return;
    started.current = true;
    setPlaying(true);

    const playChord = () => {
      if (!started.current || current.state !== 'running') return;
      const now = current.currentTime;
      for (const [index, frequency] of CHORDS[chordIndex.current % CHORDS.length].entries()) {
        const oscillator = current.createOscillator();
        const gain = current.createGain();
        oscillator.type = index === 0 ? 'sine' : 'triangle';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(index === 0 ? 0.018 : 0.011, now + 1.1);
        gain.gain.setValueAtTime(index === 0 ? 0.018 : 0.011, now + 2.5);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
        oscillator.connect(gain).connect(current.destination);
        oscillator.start(now);
        oscillator.stop(now + 3.9);
      }
      chordIndex.current++;
      timer.current = window.setTimeout(playChord, 3600);
    };
    playChord();
  }, [enabled]);

  useEffect(() => {
    const unlock = () => { void start(); };
    if (enabled) {
      void start();
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock);
    }
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stop();
    };
  }, [enabled, start, stop]);

  const toggle = () => {
    setEnabled((value) => {
      const next = !value;
      try { localStorage.setItem('spinora.music', next ? '1' : '0'); } catch { /* storage unavailable */ }
      return next;
    });
  };
  return { enabled, playing, toggle };
}
