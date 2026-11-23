// Lapisan 3D bersama untuk semua halaman.
// Isi: latar kartu melayang (canvas), kemiringan kartu mengikuti kursor,
// kubus deck/hiasan, dan dukungan "reduce motion" tanpa pustaka luar.

(function () {
  "use strict";

  const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  let reduce = reduceQuery.matches;

  // ---------- Latar berkedalaman ----------
  const canvas = document.createElement("canvas");
  canvas.className = "fx-depth";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const ctx = canvas.getContext("2d");

  const COLORS = ["#c2410c", "#0f766e", "#6d28d9", "#d97706", "#be185d", "#0369a1"];
  const TAU = Math.PI * 2;
  let W = 0;
  let H = 0;
  let cards = [];
  let raf = 0;
  let last = 0;
  let resizeRaf = 0;
  // Posisi kursor dan scroll yang dihaluskan agar gerak tidak kaku.
  let targetX = 0;
  let targetY = 0;
  let shiftX = 0;
  let shiftY = 0;
  let targetScroll = 0;
  let scrollDepth = 0;

  function roundRect(c, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    if (typeof c.roundRect === "function") {
      c.beginPath();
      c.roundRect(x, y, w, h, radius);
      return;
    }
    c.beginPath();
    c.moveTo(x + radius, y);
    c.lineTo(x + w - radius, y);
    c.quadraticCurveTo(x + w, y, x + w, y + radius);
    c.lineTo(x + w, y + h - radius);
    c.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    c.lineTo(x + radius, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - radius);
    c.lineTo(x, y + radius);
    c.quadraticCurveTo(x, y, x + radius, y);
    c.closePath();
  }

  function makeCards() {
    const count = Math.max(9, Math.min(24, Math.round((W * H) / 62000)));
    cards = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      z: 0.25 + Math.random() * 0.75,
      w: 24 + Math.random() * 46,
      h: 16 + Math.random() * 30,
      rot: (Math.random() - 0.5) * 0.8,
      spin: (Math.random() - 0.5) * 0.00012,
      phase: Math.random() * TAU,
      speed: 0.006 + Math.random() * 0.016,
      color: COLORS[i % COLORS.length],
      alpha: 0.05 + Math.random() * 0.08,
      radius: 3 + Math.random() * 4,
    }));
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    makeCards();
    if (reduce) draw(performance.now());
  }

  function draw(now) {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    const t = now || 0;

    for (const p of cards) {
      const sway = Math.sin(t * 0.00035 + p.phase) * 8 * p.z;
      const px = p.x + sway + shiftX * p.z * 30;
      const py = p.y + shiftY * p.z * 20 - scrollDepth * p.z * 70;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.rot + shiftX * p.z * 0.12);

      // Badan kartu putih dengan garis warna, lembut agar teks tetap terbaca.
      ctx.globalAlpha = Math.min(0.34, p.alpha * 2.2);
      ctx.fillStyle = "#fffdf8";
      roundRect(ctx, -p.w / 2, -p.h / 2, p.w, p.h, p.radius);
      ctx.fill();

      ctx.globalAlpha = Math.min(0.5, p.alpha * 3.4);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Dua garis kecil seperti isi flashcard.
      ctx.globalAlpha = Math.min(0.38, p.alpha * 2.8);
      ctx.beginPath();
      ctx.moveTo(-p.w / 2 + 6, -p.h * 0.16);
      ctx.lineTo(p.w / 2 - 6, -p.h * 0.16);
      ctx.moveTo(-p.w / 2 + 6, p.h * 0.12);
      ctx.lineTo(p.w / 2 - p.w * 0.34, p.h * 0.12);
      ctx.stroke();
      ctx.restore();
    }

    // Kilau tipis di sudut kanan atas.
    ctx.globalAlpha = 1;
    const glow = ctx.createRadialGradient(W * 0.84, H * 0.1, 0, W * 0.84, H * 0.1, Math.min(W, H) * 0.55);
    glow.addColorStop(0, "rgba(251, 191, 36, 0.10)");
    glow.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  function frame(now) {
    const dt = Math.min(42, now - (last || now));
    last = now;

    shiftX += (targetX - shiftX) * 0.055;
    shiftY += (targetY - shiftY) * 0.055;
    scrollDepth += (targetScroll - scrollDepth) * 0.07;

    for (const p of cards) {
      p.y -= p.speed * dt * p.z;
      p.rot += p.spin * dt;
      if (p.y < -70) {
        p.y = H + 70;
        p.x = Math.random() * W;
      }
    }

    draw(now);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (reduce || document.hidden || raf) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (!raf) return;
    cancelAnimationFrame(raf);
    raf = 0;
  }

  function syncScroll() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    targetScroll = Math.max(0, Math.min(1, window.scrollY / max));
  }

  if (ctx) {
    resize();
    syncScroll();
    draw(performance.now());
    start();

    if (finePointer) {
      window.addEventListener("pointermove", (ev) => {
        targetX = (ev.clientX / Math.max(1, W) - 0.5) * 2;
        targetY = (ev.clientY / Math.max(1, H) - 0.5) * 2;
      }, { passive: true });
    }

    window.addEventListener("scroll", syncScroll, { passive: true });
    window.addEventListener("resize", () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resize();
        syncScroll();
      });
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
      else start();
    });
  }

  // Perubahan pengaturan "reduce motion" langsung diikuti.
  const onReduceChange = () => {
    reduce = reduceQuery.matches;
    if (reduce) {
      stop();
      shiftX = shiftY = targetX = targetY = 0;
      scrollDepth = targetScroll = 0;
      document.querySelectorAll("[data-tilt]").forEach(resetTilt);
      draw(performance.now());
    } else {
      syncScroll();
      start();
    }
  };
  if (typeof reduceQuery.addEventListener === "function") {
    reduceQuery.addEventListener("change", onReduceChange);
  } else if (typeof reduceQuery.addListener === "function") {
    reduceQuery.addListener(onReduceChange);
  }

  // ---------- Kemiringan kartu mengikuti kursor ----------
  function resetTilt(node) {
    node.style.setProperty("--rx", "0deg");
    node.style.setProperty("--ry", "0deg");
    node.style.setProperty("--mx", "0");
    node.style.setProperty("--my", "0");
    node.classList.remove("is-tilting");
  }

  if (finePointer) {
    document.addEventListener("pointermove", (ev) => {
      if (reduce) return;
      const node = ev.target.closest && ev.target.closest("[data-tilt]");
      if (!node) return;
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const px = (ev.clientX - rect.left) / rect.width;
      const py = (ev.clientY - rect.top) / rect.height;
      const max = Number(node.dataset.tilt) || 6;

      node.style.setProperty("--rx", ((0.5 - py) * max).toFixed(2) + "deg");
      node.style.setProperty("--ry", ((px - 0.5) * max).toFixed(2) + "deg");
      node.style.setProperty("--mx", (px * 2 - 1).toFixed(3));
      node.style.setProperty("--my", (py * 2 - 1).toFixed(3));
      node.classList.add("is-tilting");
    }, { passive: true });

    document.addEventListener("pointerout", (ev) => {
      const node = ev.target.closest && ev.target.closest("[data-tilt]");
      if (node && !node.contains(ev.relatedTarget)) resetTilt(node);
    });

    window.addEventListener("blur", () => {
      document.querySelectorAll("[data-tilt].is-tilting").forEach(resetTilt);
    });
  }

  // ---------- Hiasan kubus ----------
  if (typeof cubeMarkup === "function" && typeof el === "function") {
    const hero = document.querySelector(".hero-card");
    if (hero && !hero.querySelector(".hero-cube")) {
      hero.append(el("div", { class: "hero-cube", "aria-hidden": "true" }, cubeMarkup()));
    }

    const art = document.querySelector(".auth-art");
    if (art && !art.querySelector(".auth-cubes")) {
      art.prepend(el("div", { class: "auth-cubes", "aria-hidden": "true" },
        cubeMarkup("cx1"), cubeMarkup("cx2"), cubeMarkup("cx3")));
    }
  }
})();
