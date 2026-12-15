/* ShakeSafe — interactive "wet concrete" background.
   A cached concrete texture (aggregate, pores, cracks, control joints, stains)
   sits behind the page. A low-resolution wetness map follows the pointer:
   moving over the page darkens and glosses the slab like fresh damp concrete,
   slow ambient patches bloom and dry, and clicks send out spreading ripples. */
(function () {
  "use strict";

  const REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const DAY = {
    base: "#cdc6b8",
    light: "#ded7c8",
    dark: "#a89f8f",
    aggregate: ["#918977", "#e0d9c9", "#7f7767", "#c6bfae", "#a99f8d"],
    joint: "rgba(120,111,96,0.30)",
    crack: "rgba(96,88,74,0.30)",
    stain: "rgba(92,82,66,0.055)",
    pore: "rgba(84,76,62,0.16)",
    wet: [56, 51, 42],
    sheen: [255, 250, 236],
    vignette: "rgba(43,38,31,0.18)",
    alpha: 0.72
  };
  const NIGHT = {
    base: "#141b25",
    light: "#223040",
    dark: "#090e15",
    aggregate: ["#2a3949", "#0c1219", "#354655", "#1b2632", "#101821"],
    joint: "rgba(90,120,150,0.22)",
    crack: "rgba(110,150,190,0.22)",
    stain: "rgba(3,8,14,0.16)",
    pore: "rgba(110,145,180,0.12)",
    wet: [3, 8, 15],
    sheen: [104, 160, 224],
    vignette: "rgba(0,0,0,0.55)",
    alpha: 0.92
  };

  let palette = DAY;
  let host = null, canvas = null, ctx = null;
  let staticTex = null;
  let wetCtx = null, wetCanvas = null, wetScale = 0.32;
  let W = 1, H = 1, dpr = 1;
  let running = false, rafId = 0, lastFrame = 0, lastDraw = 0;
  let activeUntil = 0, now = 0;
  const pointer = { x: -999, y: -999, tx: -999, ty: -999, seen: false, lastMove: 0 };
  const sheen = { x: -999, y: -999, a: 0 };
  const ripples = [];
  let nextAmbient = 0;
  let night = false;
  let seed = 20260401;

  function mulberry32(a) {
    a >>>= 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(rgb, a) { return "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + a + ")"; }
  function mixHex(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
    return "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")";
  }

  /* ---------------- static concrete texture ---------------- */

  function makeStatic() {
    const rng = mulberry32(seed);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.floor(W * dpr));
    c.height = Math.max(1, Math.floor(H * dpr));
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = palette.base;
    g.fillRect(0, 0, W, H);

    // Large-scale mottling: soft light and dark patches, like uneven curing.
    const blobs = Math.round(16 + (W * H) / 90000);
    for (let i = 0; i < blobs; i++) {
      const x = rng() * W, y = rng() * H, r = 70 + rng() * Math.min(420, W * 0.42);
      const light = rng() < 0.5;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, light ? rgba(hexToRgb(palette.light), 0.10 + rng() * 0.08) : rgba(hexToRgb(palette.dark), 0.07 + rng() * 0.07));
      grad.addColorStop(0.65, light ? rgba(hexToRgb(palette.light), 0.035) : rgba(hexToRgb(palette.dark), 0.03));
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Fine grain: one-pixel speckle at low opacity.
    const grains = Math.round(W * H * 0.035);
    for (let i = 0; i < grains; i++) {
      const v = rng();
      g.fillStyle = v < 0.5 ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.045)";
      g.fillRect(rng() * W, rng() * H, 1, 1);
    }

    // Aggregate stones showing through the surface.
    const stones = Math.round(180 + (W * H) / 1700);
    for (let i = 0; i < stones; i++) {
      const x = rng() * W, y = rng() * H;
      const r = 0.5 + Math.pow(rng(), 2.2) * 3.4;
      g.fillStyle = rgba(hexToRgb(palette.aggregate[Math.floor(rng() * palette.aggregate.length)]), 0.18 + rng() * 0.3);
      g.beginPath();
      g.ellipse(x, y, r, r * (0.6 + rng() * 0.7), rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
      if (rng() < 0.4) {
        g.fillStyle = "rgba(255,255,255,0.14)";
        g.beginPath();
        g.ellipse(x - r * 0.3, y - r * 0.3, r * 0.5, r * 0.3, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Air pores and pinholes.
    const pores = Math.round(W * H * 0.0016);
    for (let i = 0; i < pores; i++) {
      const x = rng() * W, y = rng() * H, r = 0.4 + rng() * 1.1;
      g.fillStyle = palette.pore;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }

    // Hairline shrinkage cracks: drifting random walks with occasional branches.
    function crack(x, y, angle, steps, width, depth) {
      g.strokeStyle = palette.crack;
      g.lineWidth = width;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(x, y);
      let px = x, py = y, a = angle;
      for (let s = 0; s < steps; s++) {
        a += (rng() - 0.5) * 0.55;
        const len = 2 + rng() * 7;
        px += Math.cos(a) * len;
        py += Math.sin(a) * len;
        g.lineTo(px, py);
        if (rng() < 0.035 && depth < 2) crack(px, py, a + (rng() < 0.5 ? 1 : -1) * (0.5 + rng() * 0.6), Math.max(4, steps * 0.4), width * 0.7, depth + 1);
      }
      g.stroke();
    }
    const cracks = Math.round(5 + (W * H) / 260000);
    for (let i = 0; i < cracks; i++) {
      crack(rng() * W, rng() * H, rng() * Math.PI * 2, 34 + Math.floor(rng() * 60), 0.55 + rng() * 0.7, 0);
    }

    // Saw-cut control joints, with tick marks.
    g.strokeStyle = palette.joint;
    g.lineWidth = 1.3;
    const spacing = Math.max(260, Math.min(420, W / 3));
    for (let x = spacing * 0.6; x < W; x += spacing) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (rng() - 0.5) * 2, H); g.stroke();
      for (let y = 40; y < H; y += 90) { g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.stroke(); }
    }
    for (let y = spacing * 0.8; y < H; y += spacing) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (rng() - 0.5) * 2); g.stroke();
    }

    // Damp stains / discolouration.
    const stains = Math.round(5 + (W * H) / 320000);
    for (let i = 0; i < stains; i++) {
      const x = rng() * W, y = rng() * H, r = 40 + rng() * 150;
      g.fillStyle = palette.stain;
      for (let k = 0; k < 7; k++) {
        g.beginPath();
        g.ellipse(x + (rng() - 0.5) * r, y + (rng() - 0.5) * r * 0.7, r * (0.3 + rng() * 0.5), r * (0.18 + rng() * 0.4), rng() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Edge vignette so the slab recedes at the viewport border.
    const vig = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.75);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, palette.vignette);
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);

    staticTex = c;
  }

  function makeWetLayer() {
    wetCanvas = document.createElement("canvas");
    wetCanvas.width = Math.max(64, Math.floor(W * wetScale));
    wetCanvas.height = Math.max(64, Math.floor(H * wetScale));
    wetCtx = wetCanvas.getContext("2d");
    wetCtx.clearRect(0, 0, wetCanvas.width, wetCanvas.height);
  }

  /* ---------------- wetness ---------------- */

  function stamp(x, y, radius, alpha) {
    if (!wetCtx) return;
    const cx = x * wetScale, cy = y * wetScale, r = radius * wetScale;
    const grad = wetCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const col = palette.wet;
    grad.addColorStop(0, "rgba(" + col[0] + "," + col[1] + "," + col[2] + "," + alpha + ")");
    grad.addColorStop(0.55, "rgba(" + col[0] + "," + col[1] + "," + col[2] + "," + alpha * 0.55 + ")");
    grad.addColorStop(1, "rgba(" + col[0] + "," + col[1] + "," + col[2] + ",0)");
    wetCtx.fillStyle = grad;
    wetCtx.beginPath();
    wetCtx.arc(cx, cy, r, 0, Math.PI * 2);
    wetCtx.fill();
  }

  function fadeWet(dt) {
    if (!wetCtx) return;
    const k = 1 - Math.exp(-dt / 6.5);
    wetCtx.globalCompositeOperation = "destination-out";
    wetCtx.fillStyle = "rgba(0,0,0," + k.toFixed(4) + ")";
    wetCtx.fillRect(0, 0, wetCanvas.width, wetCanvas.height);
    wetCtx.globalCompositeOperation = "source-over";
  }

  function addRipple(x, y) {
    if (REDUCED) return;
    ripples.push({ x, y, t: 0, life: 1.7 });
    if (ripples.length > 6) ripples.shift();
  }

  /* ---------------- frame ---------------- */

  function draw(ts) {
    rafId = 0;
    if (!ctx) return;
    const dt = Math.min(0.06, lastFrame ? (ts - lastFrame) / 1000 : 0.016);
    lastFrame = ts;
    now = ts / 1000;

    // 30 fps cap: the concrete is a slow, ambient layer.
    if (ts - lastDraw < 31) { schedule(); return; }
    lastDraw = ts;

    // Ease the pointer trail and the specular sheen toward the real pointer.
    if (pointer.seen) {
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 8);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 8);
      sheen.x += (pointer.tx - sheen.x) * Math.min(1, dt * 5);
      sheen.y += (pointer.ty - sheen.y) * Math.min(1, dt * 5);
      const idle = (ts - pointer.lastMove) / 1000;
      sheen.a = Math.max(0, Math.min(1, 1 - idle / 2.4));
      if (idle < 0.45) stamp(pointer.x, pointer.y, 88, 0.06);
    }
    fadeWet(dt);

    // Occasional ambient damp patch that blooms then slowly dries.
    if (!REDUCED && ts > nextAmbient) {
      nextAmbient = ts + 3500 + Math.random() * 5000;
      stamp(Math.random() * W, Math.random() * H, 90 + Math.random() * 130, 0.10);
      activeUntil = Math.max(activeUntil, now + 7);
    }

    // Base slab.
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = palette.alpha;
    ctx.drawImage(staticTex, 0, 0, W, H);
    ctx.globalAlpha = 1;

    // Wet darkening.
    if (wetCanvas) {
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(wetCanvas, 0, 0, W, H);
    }

    // Specular sheen following the pointer.
    if (sheen.a > 0.01) {
      const sx = sheen.x, sy = sheen.y;
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 190);
      glow.addColorStop(0, rgba(palette.sheen, 0.16 * sheen.a));
      glow.addColorStop(0.4, rgba(palette.sheen, 0.06 * sheen.a));
      glow.addColorStop(1, rgba(palette.sheen, 0));
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 190, sy - 190, 380, 380);
      const core = ctx.createRadialGradient(sx - 12, sy - 16, 0, sx - 12, sy - 16, 54);
      core.addColorStop(0, rgba(palette.sheen, 0.30 * sheen.a));
      core.addColorStop(1, rgba(palette.sheen, 0));
      ctx.fillStyle = core;
      ctx.fillRect(sx - 70, sy - 70, 140, 140);
      ctx.globalCompositeOperation = "source-over";
    }

    // Click ripples.
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.t += dt;
      const p = Math.min(1, r.t / r.life);
      if (p >= 1) { ripples.splice(i, 1); continue; }
      const ease = 1 - Math.pow(1 - p, 3);
      const radius = 10 + ease * 120;
      const alpha = (1 - p) * (1 - p) * 0.30;
      ctx.strokeStyle = rgba(palette.sheen, alpha);
      ctx.lineWidth = 1.6 * (1 - p) + 0.4;
      ctx.beginPath(); ctx.arc(r.x, r.y, radius, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = rgba(palette.wet, alpha * 0.8);
      ctx.beginPath(); ctx.arc(r.x, r.y, radius * 0.72, 0, Math.PI * 2); ctx.stroke();
    }

    const busy = ripples.length > 0 || now < activeUntil || (pointer.seen && ts - pointer.lastMove < 2600);
    if (busy) {
      schedule();
    } else {
      running = false;
    }
  }

  function schedule() {
    if (rafId || !running) return;
    rafId = requestAnimationFrame(draw);
  }

  function wake() {
    activeUntil = Math.max(activeUntil, now + 4);
    if (!running) { running = true; lastFrame = 0; }
    schedule();
  }

  /* ---------------- sizing & theme ---------------- */

  function resize() {
    if (!canvas) return;
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed = 20260401;
    makeStatic();
    makeWetLayer();
    if (REDUCED) {
      ctx.globalAlpha = palette.alpha;
      ctx.drawImage(staticTex, 0, 0, W, H);
      ctx.globalAlpha = 1;
    } else {
      wake();
    }
  }

  function readNight() {
    return document.body.classList.contains("theme-night");
  }

  function applyPalette() {
    night = readNight();
    palette = night ? NIGHT : DAY;
    if (!canvas) return;
    makeStatic();
    if (wetCtx) wetCtx.clearRect(0, 0, wetCanvas.width, wetCanvas.height);
    if (REDUCED) {
      ctx.globalAlpha = palette.alpha;
      ctx.drawImage(staticTex, 0, 0, W, H);
      ctx.globalAlpha = 1;
    } else {
      wake();
    }
  }

  function init() {
    host = document.querySelector(".bg-shapes");
    if (!host) return;
    host.innerHTML = "";
    canvas = document.createElement("canvas");
    canvas.className = "concrete-canvas";
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);
    ctx = canvas.getContext("2d");
    resize();

    window.addEventListener("resize", () => {
      window.clearTimeout(init.resizeTimer);
      init.resizeTimer = window.setTimeout(resize, 140);
    }, { passive: true });

    window.addEventListener("pointermove", (e) => {
      pointer.tx = e.clientX; pointer.ty = e.clientY;
      if (!pointer.seen) { pointer.x = pointer.tx; pointer.y = pointer.ty; pointer.seen = true; sheen.x = pointer.tx; sheen.y = pointer.ty; }
      pointer.lastMove = performance.now();
      wake();
    }, { passive: true });
    window.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      addRipple(e.clientX, e.clientY);
      wake();
    }, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { running = false; if (rafId) cancelAnimationFrame(rafId); rafId = 0; }
      else wake();
    });

    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(() => {
        if (readNight() !== night) applyPalette();
      }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }
    nextAmbient = performance.now() + 1800;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
