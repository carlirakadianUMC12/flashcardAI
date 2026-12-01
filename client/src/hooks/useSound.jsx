/**
 * Generator suara ringan dengan Web Audio API (tanpa file eksternal).
 * Digunakan untuk klik kartu, sukses, dan celebrasi.
 */
import { useState, useEffect } from "react";

export default function useSound() {
  const [ctx, setCtx] = useState(null);

  useEffect(() => {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) setCtx(new AudioContext());
  }, []);

  const play = (type = "click") => {
    if (!ctx || ctx.state === "suspended") return;
    const now = ctx.currentTime;

    if (type === "click") {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.type = "sine";
      o.frequency.setValueAtTime(900, now);
      o.frequency.exponentialRampToValueAtTime(120, now + 0.06);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      o.start(now);
      o.stop(now + 0.06);
    } else if (type === "success") {
      [520, 780, 1040].forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g);
        g.connect(ctx.destination);
        o.type = "sine";
        const t = now + i * 0.07;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.start(t);
        o.stop(t + 0.18);
      });
    } else if (type === "flip") {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.type = "square";
      o.frequency.setValueAtTime(160, now);
      o.frequency.exponentialRampToValueAtTime(320, now + 0.1);
      g.gain.setValueAtTime(0.05, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      o.start(now);
      o.stop(now + 0.1);
    }
  };

  return { play, ready: !!ctx };
}
