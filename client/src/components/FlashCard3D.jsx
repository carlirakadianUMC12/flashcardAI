/**
 * Kartu belajar 3D: berbalik di sekitar sumbu Y (ruang nyata) saat disentuh.
 * Front = pertanyaan (gradasi neon gelap), back = jawaban (putih kaca).
 * Menyertakan suara klik + getaman (haptic) untuk sensasi Gen Z.
 */
import useSound from "../hooks/useSound.jsx";
import useHaptic from "../hooks/useHaptic.jsx";

export default function FlashCard3D({
  flipped,
  question,
  answer,
  tag,
  onFlip,
  hint = "Klik atau tekan Spasi untuk membuka jawaban",
}) {
  const { play } = useSound();
  const { vibrateFlip } = useHaptic();

  const showFront = !flipped;

  const handleFlip = () => {
    play("flip");
    vibrateFlip();
    onFlip();
  };

  return (
    <div
      className="card3d-stage"
      onClick={handleFlip}
      role="button"
      tabIndex={0}
      aria-label={flipped ? "Tutup jawaban, kembali ke pertanyaan" : "Buka jawaban kartu"}
    >
      <div className={`card3d ${flipped ? "flipped" : ""}`}>
        {/* Depan: pertanyaan */}
        <div className="card3d__face card3d__face--front">
          <span className="face-label">Pertanyaan</span>
          <strong>{question}</strong>
          {tag && <span className="tag">#{tag}</span>}
          <span className="flip-hint">{hint}</span>
        </div>
        {/* Belakang: jawaban */}
        <div className="card3d__face card3d__face--back">
          <span className="face-label">Jawaban</span>
          <strong>{answer}</strong>
          <span className="flip-hint">Klik untuk kembali ke pertanyaan</span>
        </div>
      </div>
    </div>
  );
}
