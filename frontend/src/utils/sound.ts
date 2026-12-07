import { useCallback, useRef, useState } from 'react';

/** Tiny synthesized sound effects (no audio assets). The choice is remembered. */
export function useSound(defaultOn = false) {
  const [on, setOn] = useState(() => {
    try {
      const saved = localStorage.getItem('spinora.sound');
      return saved === null ? defaultOn : saved === '1';
    } catch { return defaultOn; }
  });
  const enabled = useRef(on); enabled.current = on;
  const ctx = useRef<AudioContext | null>(null);
  const toggle = () => setOn((v) => { const n = !v; try { localStorage.setItem('spinora.sound', n ? '1' : '0'); } catch { /* storage unavailable */ } return n; });
  const activate = useCallback(() => {
    if (!enabled.current) return;
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      ctx.current ??= new AC();
      if (ctx.current.state === 'suspended') void ctx.current.resume().catch(() => {});
    } catch { /* audio unavailable */ }
  }, []);
  const beep = useCallback((freq = 440, ms = 90, type: OscillatorType = 'sine', vol = 0.05) => {
    if (!enabled.current) return;
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext; ctx.current ??= new AC();
      const c = ctx.current!, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol; g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + ms / 1000);
      o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + ms / 1000);
    } catch { /* audio unavailable */ }
  }, []);
  const win = useCallback((vol = 0.07) => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 170, 'triangle', vol), i * 115)); }, [beep]);
  const lose = useCallback((vol = 0.065) => { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 190, 'triangle', vol), i * 145)); }, [beep]);
  const wheelSpin = useCallback((durationMs = 4600) => {
    if (!enabled.current) return () => {};
    let oscillator: OscillatorNode;
    let gain: GainNode;
    let audio: AudioContext;
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      ctx.current ??= new AC();
      audio = ctx.current;
      oscillator = audio.createOscillator();
      gain = audio.createGain();
      const filter = audio.createBiquadFilter();
      const seconds = durationMs / 1000;
      const pitchCurve = Float32Array.from({ length: 32 }, (_, i) => 150 + 620 * Math.pow(1 - i / 31, 1.65));
      oscillator.type = 'triangle';
      oscillator.frequency.setValueCurveAtTime(pitchCurve, audio.currentTime, seconds);
      filter.type = 'lowpass'; filter.frequency.value = 1200;
      gain.gain.setValueAtTime(0.0001, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.035, audio.currentTime + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.014, audio.currentTime + seconds * 0.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + seconds);
      oscillator.connect(filter).connect(gain).connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + seconds + 0.03);
    } catch { return () => {}; }
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      const now = audio.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.035);
      oscillator.stop(now + 0.15);
    };
  }, []);
  return { on, toggle, activate, beep, win, lose, wheelSpin };
}
export const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(16).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '');
