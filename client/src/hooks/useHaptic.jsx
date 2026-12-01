/**
 * Getaman (haptic) melalui Vibration API Browser.
 * Aman dipakai di semua perangkat (tidak ada yang terjadi jika tidak didukung).
 */
export default function useHaptic() {
  const vibrate = (pattern = 12) => {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  };

  const vibrateSuccess = () => vibrate([10, 30, 10]);
  const vibrateFlip = () => vibrate(8);

  return { vibrate, vibrateSuccess, vibrateFlip };
}
