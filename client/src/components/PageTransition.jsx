/**
 * Transisi halaman: konten baru naik pelan dengan sedikit kemiringan 3D.
 * Animasinya ada di CSS (.page-content); key membuatnya berjalan tiap pindah rute.
 */
import { useLocation } from "react-router-dom";

export default function PageTransition({ children }) {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="page-content">
      {children}
    </div>
  );
}
