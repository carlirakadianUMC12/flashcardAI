/**
 * Ledakan partikel konfeti CSS murni saat sesi belajar selesai (stabil di React 19).
 */
import { useEffect, useState } from "react";

const COLORS = ["#58cc02", "#ffc800", "#1cb0f6", "#ff4b4b", "#ce82ff", "#ff9600"];

export default function ConfettiBurst({ count = 45, onEnd }) {
  const [visible, setVisible] = useState(true);
  const [pieces] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      id: i,
      left: `${Math.random() * 100}%`,
      color: COLORS[i % COLORS.length],
      delay: `${Math.random() * 0.4}s`,
      duration: `${1.4 + Math.random() * 1}s`,
      size: `${8 + Math.random() * 8}px`,
      rotate: `${Math.random() * 360}deg`,
    }))
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      onEnd?.();
    }, 2600);
    return () => clearTimeout(timer);
  }, [onEnd]);

  if (!visible) return null;

  return (
    <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 50, overflow: "hidden" }}>
      <style>{`
        @keyframes duo-confetti-fall {
          0% { transform: translateY(-20px) rotate(0deg); opacity: 1; }
          100% { transform: translateY(100vh) rotate(720deg); opacity: 0; }
        }
      `}</style>
      {pieces.map((p) => (
        <span
          key={p.id}
          style={{
            position: "absolute",
            top: 0,
            left: p.left,
            width: p.size,
            height: p.size,
            borderRadius: p.id % 2 === 0 ? "50%" : "4px",
            background: p.color,
            transform: `rotate(${p.rotate})`,
            animation: `duo-confetti-fall ${p.duration} cubic-bezier(0.25, 0.46, 0.45, 0.94) ${p.delay} forwards`,
          }}
        />
      ))}
    </div>
  );
}