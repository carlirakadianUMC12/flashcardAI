/**
 * Efek api kecil (CSS) untuk menandai streak beruntun.
 * Menyala lebih nyala saat angka streak bertambah.
 */
export default function StreakFire({ days, intensity = 1 }) {
  return (
    <div className="streak-fire" style={{ '--intensity': intensity }}>
      <div className="flame flame-1" />
      <div className="flame flame-2" />
      <div className="flame flame-3" />
      <div className="glow" />
      {days > 0 && (
        <span className="streak-count">
          🔥 {days} hari
        </span>
      )}
    </div>
  );
}
