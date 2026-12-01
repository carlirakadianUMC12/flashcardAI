/** Pesan status singkat (info, sukses, atau error). */
export default function Notice({ tone = "info", children }) {
  if (!children) return null;
  return (
    <p className={`notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}
