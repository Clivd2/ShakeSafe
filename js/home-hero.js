/* ShakeSafe — animated home landing background.
   A swaying wireframe skyline, expanding ground ripples, a live seismograph
   trace and drifting dust, drawn on a canvas above the wet-concrete layer.
   Pointer parallax, click impulses, theme-aware colours, reduced-motion safe. */
(function () {
  "use strict";

  const canvas = document.getElementById("homeHeroCanvas");
  if (!canvas) return;
  const section = document.getElementById("home");
  const ctx = canvas.getContext("2d");
  const reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const DAY = { line: "#8b8172", accent: "#b45324", data: "#2a6f7f", ground: "#a89f8f", dust: "#8c7f6e" };
  const NIGHT = { line: "#3f6b96", accent: "#79c0ff", data: "#38d6ff", ground: "#2a4a6a", dust: "#5c88b3" };

  let W = 0, H = 0, dpr = 1, baseY = 0;
  let running = false, rafId = 0, lastTs = 0;
  let night = false, palette = DAY;
  let buildings = [], particles = [], ripples = [], lastRipple = -10;
  let impulse = 0;
  const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, inside: false };

  const hexRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const rgba = (hex, a) => {
    const c = hexRgb(hex);
    return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
  };

  let seed = 77123;
  function rnd() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function buildScene() {
    seed = 77123;
    baseY = H * 0.9;
    buildings = [];
    const count = Math.max(5, Math.min(9, Math.round(W / 210)));
    const gap = W / count;
    for (let i = 0; i < count; i++) {
      const centre = i === Math.floor(count / 2);
      const h = H * (0.12 + rnd() * 0.26) * (centre ? 1.3 : 1);
      const floors = Math.max(4, Math.round(h / (H * 0.032)));
      buildings.push({
        x: gap * (i + 0.5) + (rnd() - 0.5) * gap * 0.18,
        w: gap * (0.34 + rnd() * 0.2),
        h,
        floors,
        phase: rnd() * Math.PI * 2,
        freq: 0.5 + rnd() * 0.55,
        tone: rnd(),
        centre
      });
    }
    particles = [];
    const n = Math.round(26 + (W * H) / 60000);
    for (let i = 0; i < n; i++) {
      particles.push({
        x: rnd() * W,
        y: rnd() * H,
        r: 0.4 + rnd() * 1.5,
        speed: 0.08 + rnd() * 0.25,
        phase: rnd() * Math.PI * 2
      });
    }
    ripples = [];
  }

  function resize() {
    if (!section) return;
    W = Math.max(1, section.clientWidth);
    H = Math.max(1, section.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildScene();
    if (!running) draw(0);
  }

  function readNight() {
    return document.body.classList.contains("theme-night");
  }

  function applyTheme() {
    night = readNight();
    palette = night ? NIGHT : DAY;
    if (!running) draw(lastTs);
  }

  function drawBuilding(b, time) {
    const env = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.13 + b.phase));
    const amp = (H * 0.012 + impulse * H * 0.024) * env * (0.7 + b.tone * 0.6);
    const fh = b.h / b.floors;
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(palette.line, b.centre ? 0.5 : 0.34);
    let prevL = b.x - b.w / 2;
    let prevR = b.x + b.w / 2;
    let prevY = baseY;
    for (let i = 1; i <= b.floors; i++) {
      const frac = i / b.floors;
      const sway = Math.sin(time * b.freq + b.phase + i * 0.2) * amp * Math.pow(frac, 1.65);
      const y = baseY - i * fh;
      const l = b.x - b.w / 2 * (1 - frac * 0.18) + sway;
      const r = b.x + b.w / 2 * (1 - frac * 0.18) + sway;
      ctx.beginPath();
      ctx.moveTo(l, y);
      ctx.lineTo(r, y);
      ctx.stroke();
      // side edges connect this floor to the previous one (the lean)
      ctx.beginPath();
      ctx.moveTo(prevL, prevY);
      ctx.lineTo(l, y);
      ctx.moveTo(prevR, prevY);
      ctx.lineTo(r, y);
      ctx.stroke();
      if (b.centre && i % 3 === 0) {
        ctx.strokeStyle = rgba(palette.data, 0.2);
        ctx.beginPath();
        ctx.moveTo(b.x + sway, y);
        ctx.lineTo(b.x + sway, y - fh);
        ctx.stroke();
        ctx.strokeStyle = rgba(palette.line, 0.5);
      }
      prevL = l; prevR = r; prevY = y;
    }
    if (b.centre) {
      const swayTop = Math.sin(time * b.freq + b.phase + b.floors * 0.2) * amp;
      ctx.strokeStyle = rgba(palette.accent, 0.5);
      ctx.beginPath();
      ctx.moveTo(b.x + swayTop, prevY);
      ctx.lineTo(b.x + swayTop, prevY - H * 0.035);
      ctx.stroke();
      ctx.fillStyle = rgba(palette.accent, 0.8);
      ctx.beginPath();
      ctx.arc(b.x + swayTop, prevY - H * 0.035, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTrace(time, y0, alpha, ampMul) {
    const segs = Math.max(60, Math.floor(W / 6));
    const amp = (H * 0.012 + impulse * H * 0.032) * ampMul;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const x = (i / segs) * W;
      const edge = Math.sin((i / segs) * Math.PI);
      const y = y0
        + Math.sin(x * 0.021 + time * 2.2) * amp
        + Math.sin(x * 0.049 - time * 3.4) * amp * 0.45 * edge
        + Math.sin(x * 0.008 + time * 1.1) * amp * 0.8;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(palette.accent, alpha);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  function draw(ts) {
    rafId = 0;
    if (!ctx) return;
    lastTs = ts;
    const time = ts / 1000;
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;
    impulse *= 0.985;

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate((pointer.x - 0.5) * 16, (pointer.y - 0.5) * 9);

    // Expanding seismic ripples along the ground.
    if (!reduced && time - lastRipple > 2.4) {
      lastRipple = time;
      ripples.push({ x: W * 0.5 + (Math.random() - 0.5) * W * 0.3, t0: time });
    }
    ripples = ripples.filter((r) => time - r.t0 < 4.4);
    for (const r of ripples) {
      const age = time - r.t0;
      const p = age / 4.4;
      const rx = 36 + p * Math.max(W, H) * 0.6;
      const ry = rx * 0.24;
      ctx.beginPath();
      ctx.ellipse(r.x, baseY, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(palette.data, (1 - p) * (1 - p) * 0.3);
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Ground line + perspective ticks.
    ctx.strokeStyle = rgba(palette.ground, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    ctx.lineTo(W, baseY);
    ctx.stroke();
    for (let i = 1; i <= 4; i++) {
      const p = i / 5;
      ctx.strokeStyle = rgba(palette.ground, 0.14);
      ctx.beginPath();
      ctx.moveTo(0, baseY + p * H * 0.06);
      ctx.lineTo(W, baseY + p * H * 0.06);
      ctx.stroke();
    }

    // Skyline.
    for (const b of buildings) drawBuilding(b, time);

    // Seismograph traces.
    drawTrace(time, H * 0.18, 0.55, 1);
    drawTrace(time, H * 0.24, 0.18, 0.6);

    // Drifting dust.
    for (const d of particles) {
      const dy = (time * d.speed + d.phase) % (H * 0.7);
      const y = H * 0.7 - dy;
      const x = d.x + Math.sin(time * 0.4 + d.phase) * 10;
      ctx.fillStyle = rgba(palette.dust, 0.28);
      ctx.beginPath();
      ctx.arc(x, y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    if (running) rafId = requestAnimationFrame(draw);
  }

  function start() {
    if (running || reduced) return;
    running = true;
    lastTs = 0;
    rafId = requestAnimationFrame((ts) => { lastTs = ts; draw(ts); });
  }
  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  if (section && typeof IntersectionObserver !== "undefined") {
    new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) start();
        else stop();
      }
    }, { threshold: 0.05 }).observe(section);
  } else {
    start();
  }

  window.addEventListener("pointermove", (e) => {
    if (!section) return;
    const r = section.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom) return;
    pointer.tx = Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width)));
    pointer.ty = Math.min(1, Math.max(0, (e.clientY - r.top) / Math.max(1, r.height)));
  }, { passive: true });
  if (section) {
    section.addEventListener("pointerdown", (e) => {
      impulse = Math.min(1.6, impulse + 1);
      const r = section.getBoundingClientRect();
      ripples.push({ x: e.clientX - r.left, t0: performance.now() / 1000 });
    }, { passive: true });
  }

  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => resize()).observe(section || canvas);
  else window.addEventListener("resize", resize);
  window.addEventListener("shakesafe:theme", applyTheme);
  if (typeof MutationObserver !== "undefined") {
    new MutationObserver(() => {
      if (readNight() !== night) applyTheme();
    }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  }

  night = readNight();
  palette = night ? NIGHT : DAY;
  resize();
  if (reduced) draw(0);
})();
