/**
 * Latar belakang bentuk geometris ceria gaya Duolingo berbasis CSS murni
 * (100% stabil di React 19 & saat resize / buka Developer Tools).
 */
export default function OrbitBackground() {
  return (
    <div className="scene-3d" aria-hidden="true">
      <div
        style={{
          position: "absolute",
          top: "12%",
          left: "6%",
          width: "90px",
          height: "90px",
          borderRadius: "24px",
          background: "#58cc02",
          opacity: 0.14,
          transform: "rotate(18deg)",
          animation: "jelly-pulse 6s ease-in-out infinite",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: "24%",
          right: "8%",
          width: "110px",
          height: "110px",
          borderRadius: "50%",
          border: "18px solid #1cb0f6",
          opacity: 0.14,
          animation: "jelly-pulse 7s ease-in-out infinite 1s",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: "18%",
          left: "10%",
          width: "80px",
          height: "80px",
          borderRadius: "20px",
          background: "#ffc800",
          opacity: 0.16,
          transform: "rotate(-15deg)",
          animation: "jelly-pulse 5.5s ease-in-out infinite 0.5s",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: "14%",
          right: "12%",
          width: "95px",
          height: "95px",
          borderRadius: "28px",
          background: "#ce82ff",
          opacity: 0.14,
          transform: "rotate(28deg)",
          animation: "jelly-pulse 6.5s ease-in-out infinite 1.5s",
        }}
      />
    </div>
  );
}