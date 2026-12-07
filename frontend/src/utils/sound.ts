import { useCallback, useRef, useState } from 'react';

/** Tiny synthesized sound effects (no audio assets). The choice is remembered. */
export function useSound(defaultOn = false) {
  const [on, setOn] = useState(() => {
    try {
      const saved = localStorage.getItem('spinora.sound');
      return saved === null ? defaultOn : saved === '1';
    } catch { return defaultOn; }
  });
  const ctx = useRef<AudioContext | null>(null);
  const toggle = () => setOn((v) => { const n = !v; try { localStorage.setItem('spinora.sound', n ? '1' : '0'); } catch { /* storage unavailable */ } return n; });
  const beep = useCallback((freq = 440, ms = 90, type: OscillatorType = 'sine', vol = 0.05) => {
    if (!on) return;
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext; ctx.current ??= new AC();
      const c = ctx.current!, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol; g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + ms / 1000);
      o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + ms / 1000);
    } catch { /* audio unavailable */ }
  }, [on]);
  const win = useCallback((vol = 0.05) => { [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 140, 'triangle', vol), i * 110)); }, [beep]);
  return { on, toggle, beep, win };
}
export const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(16).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '');
