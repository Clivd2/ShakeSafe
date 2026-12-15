/* ============================================================
   ShakeSafe — Canvas rendering
   ============================================================ */

(function (NS) {
  "use strict";

  const CFG = NS.Config;

  function roundedRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, height / 2, width / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Theme-aware palette so the main canvas is legible on both the warm
  // paper (day) surface and the dark (night) surface.
  const PALETTES = {
    day: {
      grid: "rgba(92, 81, 68, 0.08)",
      skyline: "rgba(120, 104, 84, 0.13)",
      skylineWindow: "rgba(180, 83, 36, 0.16)",
      vignette: "rgba(180, 83, 36, 0.05)",
      groundTop: "rgba(214, 200, 178, 0.85)",
      groundMid: "rgba(196, 180, 156, 0.92)",
      groundBottom: "rgba(176, 158, 132, 0.96)",
      groundLine: "rgba(120, 96, 70, 0.6)",
      groundHatch: "rgba(110, 92, 70, 0.24)",
      groundWave: "180, 83, 36",
      groundNote: "rgba(110, 92, 70, 0.72)",
      supportStroke: "rgba(110, 92, 70, 0.45)",
      supportFill: "rgba(110, 92, 70, 0.10)",
      rulerLine: "rgba(92, 81, 68, 0.22)",
      rulerText: "rgba(92, 81, 68, 0.66)",
      ghost: "rgba(92, 81, 68, 0.30)",
      ghostText: "rgba(92, 81, 68, 0.66)",
      column: "rgba(92, 81, 68, 0.62)",
      columnHi: "rgba(255, 252, 244, 0.42)",
      slabShade: "rgba(70, 56, 42, 0.78)",
      slabLabel: "rgba(255, 252, 245, 0.95)",
      roofLabel: "rgba(74, 58, 42, 0.86)",
      clipHint: "rgba(180, 83, 36, 0.85)"
    },
    night: {
      grid: "rgba(125, 211, 252, 0.045)",
      skyline: "rgba(86, 150, 235, 0.11)",
      skylineWindow: "rgba(120, 200, 255, 0.18)",
      vignette: "rgba(95, 135, 196, 0.08)",
      groundTop: "rgba(18, 40, 65, 0.9)",
      groundMid: "rgba(8, 19, 34, 0.95)",
      groundBottom: "rgba(3, 8, 16, 0.98)",
      groundLine: "rgba(72, 196, 222, 0.72)",
      groundHatch: "rgba(86, 132, 168, 0.2)",
      groundWave: "34, 211, 238",
      groundNote: "rgba(104, 137, 170, 0.55)",
      supportStroke: "rgba(125, 211, 252, 0.35)",
      supportFill: "rgba(125, 211, 252, 0.08)",
      rulerLine: "rgba(148, 178, 214, 0.13)",
      rulerText: "rgba(139, 170, 205, 0.72)",
      ghost: "rgba(148, 178, 214, 0.18)",
      ghostText: "rgba(150, 180, 214, 0.66)",
      column: "rgba(87, 136, 173, 0.6)",
      columnHi: "rgba(165, 214, 236, 0.22)",
      slabShade: "rgba(25, 61, 88, 0.85)",
      slabLabel: "rgba(4, 14, 23, 0.82)",
      roofLabel: "rgba(164, 242, 252, 0.88)",
      clipHint: "rgba(245, 165, 36, 0.8)"
    }
  };

  function palette() {
    return document.body.classList.contains("theme-night")
      ? PALETTES.night
      : PALETTES.day;
  }

  const MODE_PALETTES = {
    day: {
      grid: "rgba(92, 81, 68, 0.08)",
      ground: "rgba(120, 96, 70, 0.5)",
      axis: "rgba(92, 81, 68, 0.3)",
      shape: "42, 111, 127",
      outline: "rgba(255, 255, 255, 0.55)",
      text: "rgba(92, 81, 68, 0.74)"
    },
    night: {
      grid: "rgba(125, 211, 252, 0.045)",
      ground: "rgba(72, 196, 222, 0.4)",
      axis: "rgba(148, 178, 214, 0.22)",
      shape: "34, 211, 238",
      outline: "rgba(160, 242, 252, 0.35)",
      text: "rgba(139, 170, 205, 0.78)"
    }
  };

  function modePalette() {
    return document.body.classList.contains("theme-night")
      ? MODE_PALETTES.night
      : MODE_PALETTES.day;
  }

  class Surface {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.resize();
      if (typeof ResizeObserver !== "undefined") {
        this._observer = new ResizeObserver(() => this.resize());
        this._observer.observe(canvas);
      } else {
        window.addEventListener("resize", () => this.resize());
      }
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.width = rect.width;
      this.height = rect.height;
      this.dpr = dpr;
    }
  }

  class BuildingRenderer {
    constructor(canvas) {
      this.surface = new Surface(canvas);
      this.model = null;
      this.sim = null;
      this.expectedDisp = 0;
      this.displayGain = 1;
      this.gainInitialised = false;
      this.clipped = false;
      this.lastNow = 0;
    }

    setModel(model) {
      this.model = model;
      this.gainInitialised = false;
    }

    setSimulation(sim) {
      this.sim = sim;
    }

    // Soft city silhouette behind the test building. Kept subtle so the
    // structural model stays the focus, and re-coloured per theme.
    _drawSkyline(ctx, w, h, time) {
      const p = palette();
      const baseY = h - 52;
      ctx.save();
      const count = 14;
      for (let i = 0; i < count; i++) {
        const bw = w * (0.045 + ((i * 37) % 5) * 0.011);
        const bx = (i / count) * w - w * 0.03 + ((i * 53) % 7) * w * 0.003;
        const bh = Math.min(baseY - 40, h * (0.09 + ((i * 29) % 6) * 0.026));
        const by = baseY - bh;
        ctx.fillStyle = p.skyline;
        ctx.fillRect(bx, by, bw, bh);
        // Sparse window dots give the silhouette a little city texture.
        ctx.fillStyle = p.skylineWindow;
        const cols = Math.max(1, Math.floor(bw / 9));
        const rows = Math.max(1, Math.floor(bh / 11));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if ((i * 7 + r * 5 + c * 3) % 4 !== 0) continue;
            ctx.fillRect(bx + 4 + c * 8, by + 6 + r * 10, 3, 4);
          }
        }
      }
      ctx.restore();
    }

    _drawGrid(ctx, w, h, baseY, topY) {
      const p = palette();
      ctx.save();
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      const step = 34;
      for (let y = baseY; y > topY; y -= step) {
        ctx.beginPath();
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(w, Math.round(y) + 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawGround(ctx, w, h, baseY, time) {
      const sim = this.sim;
      const ag = sim ? sim.currentAg : 0;
      const level = CFG.clamp(Math.abs(ag) / 9.81, 0, 1);

      const p = palette();
      ctx.save();
      const groundGrad = ctx.createLinearGradient(0, baseY, 0, h);
      groundGrad.addColorStop(0, p.groundTop);
      groundGrad.addColorStop(0.18, p.groundMid);
      groundGrad.addColorStop(1, p.groundBottom);
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, baseY, w, h - baseY);

      // Ground line with a soft glow.
      ctx.shadowColor = p.groundLine;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = p.groundLine;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, baseY + 0.5);
      ctx.lineTo(w, baseY + 0.5);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Hatching beneath the ground line; the small horizontal offset
      // responds to instantaneous ground acceleration.
      const phase = ((time || 0) * 2.2) % 1;
      const shift = Math.sin(phase * Math.PI * 2) * level * 5 + ag * 0.6;
      ctx.strokeStyle = p.groundHatch;
      ctx.lineWidth = 1;
      for (let x = -30; x < w + 30; x += 13) {
        const x0 = x + shift;
        ctx.beginPath();
        ctx.moveTo(x0, baseY + 3);
        ctx.lineTo(x0 - 8, baseY + 12);
        ctx.stroke();
      }

      // Emanating wave marks to communicate shaking without moving the base.
      if (level > 0.015) {
        ctx.strokeStyle = "rgba(" + p.groundWave + ", " + (0.08 + level * 0.16).toFixed(3) + ")";
        ctx.lineWidth = 1;
        for (let k = 0; k < 2; k++) {
          const y = baseY + 17 + k * 7;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 5) {
            const yy = y + Math.sin(x * 0.045 + phase * Math.PI * 2 + k * 1.7) * level * 2.4;
            if (x === 0) ctx.moveTo(x, yy);
            else ctx.lineTo(x, yy);
          }
          ctx.stroke();
        }
      }

      // Fixed-base support symbols.
      ctx.strokeStyle = p.supportStroke;
      ctx.fillStyle = p.supportFill;
      ctx.lineWidth = 1;
      for (const cx of [w * 0.24, w * 0.76]) {
        ctx.beginPath();
        ctx.moveTo(cx - 13, baseY - 1);
        ctx.lineTo(cx + 13, baseY - 1);
        ctx.lineTo(cx, baseY + 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = p.groundNote;
      ctx.font = "500 7px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("FIXED BASE · RELATIVE MOTION", 12, baseY + 19);
      ctx.restore();
    }

    _drawHeightRuler(ctx, w, h, baseY, topY, model) {
      const p = palette();
      const storeyPx = (baseY - topY) / model.floors;
      const step = model.floors > 8 ? 2 : 1;
      ctx.save();
      ctx.font = "500 7.5px 'SFMono-Regular', ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";

      // Vertical ruler line.
      ctx.strokeStyle = p.rulerLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(29, baseY);
      ctx.lineTo(29, topY);
      ctx.stroke();

      for (let i = 0; i <= model.floors; i++) {
        if (i !== model.floors && i % step !== 0) continue;
        const y = baseY - i * storeyPx;
        const meters = i * model.storeyHeight;
        ctx.strokeStyle = p.rulerLine;
        ctx.beginPath();
        ctx.moveTo(25, y);
        ctx.lineTo(31, y);
        ctx.stroke();
        if (i > 0) {
          ctx.fillStyle = p.rulerText;
          ctx.fillText(meters.toFixed(1) + " m", 7, y);
        }
      }
      ctx.restore();
    }

    _drawGhost(ctx, layout, model) {
      const p = palette();
      const { centerX, halfWidth, baseY, storeyPx } = layout;
      ctx.save();
      ctx.strokeStyle = p.ghost;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(centerX - halfWidth, baseY);
      ctx.lineTo(centerX - halfWidth, baseY - storeyPx * model.floors);
      ctx.moveTo(centerX + halfWidth, baseY);
      ctx.lineTo(centerX + halfWidth, baseY - storeyPx * model.floors);
      ctx.stroke();

      for (let i = 1; i <= model.floors; i++) {
        const y = baseY - i * storeyPx;
        ctx.beginPath();
        ctx.moveTo(centerX - halfWidth - 2, y);
        ctx.lineTo(centerX + halfWidth + 2, y);
        ctx.stroke();
      }

      ctx.setLineDash([]);
      ctx.fillStyle = p.ghostText;
      ctx.font = "600 7px Inter, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText("ORIGINAL", centerX - halfWidth - 7, baseY - storeyPx * model.floors - 9);
      ctx.restore();
    }

    _drawBuilding(ctx, layout, offsets, model, sim) {
      const p = palette();
      const { centerX, halfWidth, baseY, storeyPx } = layout;
      const floors = model.floors;
      // Thickness of the drawn floor slab (was referenced but never defined,
      // which threw a ReferenceError on the first draw once the skyline bug was fixed).
      const slabH = CFG.clamp(storeyPx * 0.16, 5, 10);

      for (let i = 0; i < floors; i++) {
        const yBottom = baseY - i * storeyPx;
        const yTop = baseY - (i + 1) * storeyPx;
        const xBottom = i === 0 ? centerX : centerX + offsets[i - 1];
        const xTop = centerX + offsets[i];
        const drift = sim
          ? Math.abs(sim.currentDrifts[i])
          : 0;
        const color = CFG.gainColor(CFG.driftToSeverity(drift));

        // Columns (drawn slightly inset so slabs read clearly).
        const columnInset = Math.min(halfWidth * 0.1, 10);
        const leftBottom = xBottom - halfWidth + columnInset;
        const leftTop = xTop - halfWidth + columnInset;
        const rightBottom = xBottom + halfWidth - columnInset;
        const rightTop = xTop + halfWidth - columnInset;
        const columnW = CFG.clamp(storeyPx * 0.055, 2.1, 4.5);

        ctx.save();
        ctx.lineCap = "round";
        ctx.strokeStyle = p.column;
        ctx.lineWidth = columnW;
        ctx.beginPath();
        ctx.moveTo(leftBottom, yBottom);
        ctx.lineTo(leftTop, yTop);
        ctx.moveTo(rightBottom, yBottom);
        ctx.lineTo(rightTop, yTop);
        ctx.stroke();

        // Brighter accent on the face of the frame.
        ctx.strokeStyle = p.columnHi;
        ctx.lineWidth = Math.max(1, columnW * 0.3);
        ctx.beginPath();
        ctx.moveTo(leftBottom + columnW * 0.4, yBottom);
        ctx.lineTo(leftTop + columnW * 0.4, yTop);
        ctx.stroke();
        ctx.restore();

        // Floor slab.
        const slabX = xTop - halfWidth;
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 10 + CFG.clamp(drift / CFG.THRESHOLDS.driftHigh, 0, 1) * 16;
        const slabGrad = ctx.createLinearGradient(slabX, yTop - slabH / 2, slabX, yTop + slabH / 2);
        slabGrad.addColorStop(0, color);
        slabGrad.addColorStop(1, p.slabShade);
        ctx.fillStyle = slabGrad;
        roundedRect(ctx, slabX, yTop - slabH / 2, halfWidth * 2, slabH, 2.5);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Floor number inside the slab.
        if (slabH >= 6) {
          ctx.fillStyle = p.slabLabel;
          ctx.font = "700 " + Math.max(6, Math.min(8, slabH + 0.6)) + "px Inter, sans-serif";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(String(i + 1).padStart(2, "0"), slabX + 6, yTop + 0.5);
        }
        ctx.restore();
      }

      // Roof-level displacement callout.
      if (sim && sim.t > 0.05) {
        const roofOffset = offsets[floors - 1];
        const yRoof = baseY - floors * storeyPx;
        const label = CFG.formatDisp(sim.currentRoof, true);
        ctx.save();
        ctx.font = "500 8px 'SFMono-Regular', ui-monospace, monospace";
        const rightEdge = centerX + roofOffset + halfWidth + 7;
        const labelWidth = ctx.measureText(label).width;
        const onRight = rightEdge + labelWidth < this.surface.width - 10;
        ctx.fillStyle = p.roofLabel;
        ctx.textAlign = onRight ? "left" : "right";
        ctx.textBaseline = "middle";
        ctx.fillText(label, onRight ? rightEdge : centerX + roofOffset - halfWidth - 7, yRoof - 7);
        ctx.restore();
      }

      if (this.selectedWindow) {
        ctx.save();
        const title = "WINDOW OPEN · facade detail";
        ctx.font = "600 8px Inter, sans-serif";
        const labelW = ctx.measureText(title).width + 18;
        ctx.fillStyle = "rgba(255, 252, 242, .92)";
        roundedRect(ctx, centerX - labelW / 2, baseY - floors * storeyPx - 28, labelW, 17, 4);
        ctx.fill();
        ctx.strokeStyle = "rgba(41,77,56,.18)"; ctx.stroke();
        ctx.fillStyle = "#405e47"; ctx.textAlign = "center";
        ctx.fillText(title, centerX, baseY - floors * storeyPx - 17);
        ctx.restore();
      }
    }

    _drawTmd(ctx, layout, offsets, model, sim) {
      if (!model.tmd.enabled) return;
      const { centerX, halfWidth, baseY, storeyPx } = layout;
      const roofX = centerX + offsets[model.roofIndex];
      const roofY = baseY - model.floors * storeyPx;
      const tmdDisp = sim ? sim.y[model.tmd.index] : 0;
      const tmdX = centerX + tmdDisp * layout.sy * this.displayGain;
      const tmdY = roofY - 30;

      ctx.save();
      // Spring / damper link (zig-zag).
      ctx.strokeStyle = "rgba(245, 165, 36, 0.72)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const segments = 6;
      const startY = roofY - 4;
      const endY = tmdY + 9;
      const midX = (roofX + tmdX) / 2;
      ctx.moveTo(roofX, startY);
      for (let i = 1; i <= segments; i++) {
        const t = i / (segments + 1);
        const y = startY + (endY - startY) * t;
        const zig = i % 2 === 0 ? 6 : -6;
        const x = roofX + (midX - roofX) * t + zig;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(tmdX, endY);
      ctx.stroke();

      // Damper mass.
      ctx.shadowColor = "rgba(245, 165, 36, 0.65)";
      ctx.shadowBlur = 12;
      const grad = ctx.createLinearGradient(tmdX - 20, tmdY - 8, tmdX - 20, tmdY + 8);
      grad.addColorStop(0, "#f8c66e");
      grad.addColorStop(1, "#b8741a");
      ctx.fillStyle = grad;
      roundedRect(ctx, tmdX - 21, tmdY - 8, 42, 16, 3);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 220, 154, 0.85)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#2a1806";
      ctx.font = "700 7px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TMD", tmdX, tmdY + 0.5);
      ctx.restore();
    }

    draw(time, expectedDisp) {
      const model = this.model;
      const sim = this.sim;
      if (!model) return;
      const surface = this.surface;
      if (!surface.width) surface.resize();
      const ctx = surface.ctx;
      const w = surface.width;
      const h = surface.height;
      if (!w || !h) return;

      const topPad = 46;
      const bottomPad = 52;
      const tmdExtra = model.tmd.enabled ? 46 : 0;
      const availableH = Math.max(120, h - topPad - bottomPad - tmdExtra);
      const baseY = h - bottomPad;
      const topY = baseY - availableH;
      const sy = availableH / model.height;
      const storeyPx = availableH / model.floors;
      const centerX = w * 0.52;
      const halfWidth = CFG.clamp(w * 0.145, 42, 92);

      // Expected steady-state amplitude controls only the visual gain,
      // never the physics. Smooth the gain to avoid jarring rescaling.
      const expect = Math.max(Number.isFinite(expectedDisp) ? expectedDisp : 0, 1e-6);
      const targetGain = CFG.clamp(
        Math.min(w * 0.12, 70) / (expect * sy),
        1,
        400
      );
      if (!this.gainInitialised) {
        this.displayGain = targetGain;
        this.gainInitialised = true;
      } else {
        this.displayGain += (targetGain - this.displayGain) * 0.06;
      }

      const maxOffset = Math.max(36, Math.min(w * 0.22, 145));
      const offsets = new Array(model.floors);
      this.clipped = false;
      let anyDisp = 0;
      for (let i = 0; i < model.floors; i++) {
        const x = sim ? sim.y[i] : 0;
        anyDisp = Math.max(anyDisp, Math.abs(x));
        let px = x * sy * this.displayGain;
        if (Math.abs(px) > maxOffset) {
          px = Math.sign(px) * maxOffset;
          this.clipped = true;
        }
        offsets[i] = px;
      }

      ctx.clearRect(0, 0, w, h);

      this.sceneTargets = [];
      this._drawSkyline(ctx, w, h, time);

      // Faint vignette / radial light behind the building.
      const p = palette();
      const bg = ctx.createRadialGradient(centerX, baseY - availableH * 0.45, 10, centerX, baseY - availableH * 0.45, availableH * 0.7);
      bg.addColorStop(0, p.vignette);
      bg.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, topY - 20, w, availableH + 40);

      this._drawGrid(ctx, w, h, baseY, topY);
      this._drawHeightRuler(ctx, w, h, baseY, topY, model);
      this._drawGround(ctx, w, h, baseY, time);
      this._drawGhost(ctx, { centerX, halfWidth, baseY, storeyPx }, model);

      const layout = { centerX, halfWidth, baseY, storeyPx, sy, topY };
      this._drawBuilding(ctx, layout, offsets, model, sim);
      this._drawTmd(ctx, layout, offsets, model, sim);

      // Bottom-left clipped / amplitude hint.
      if (this.clipped) {
        ctx.save();
        ctx.fillStyle = p.clipHint;
        ctx.font = "500 7px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("VISUAL OFFSET CLIPPED", centerX, baseY + 33);
        ctx.restore();
      }

      // Store the last visual state for the UI.
      this.lastView = {
        gain: this.displayGain,
        offsets,
        anyDisp,
        clipped: this.clipped,
        sy,
        baseY,
        topY,
        centerX,
        halfWidth
      };
    }
  }

  class ModeRenderer {
    constructor(canvas) {
      this.surface = new Surface(canvas);
      this.model = null;
      this.modeIndex = 0;
    }

    setModel(model) {
      this.model = model;
    }

    setMode(index) {
      this.modeIndex = index;
    }

    draw(time) {
      const model = this.model;
      if (!model) return;
      const surface = this.surface;
      if (!surface.width) surface.resize();
      const ctx = surface.ctx;
      const w = surface.width;
      const h = surface.height;
      if (!w || !h) return;

      const mode = model.modes[this.modeIndex] || model.modes[0];
      if (!mode) return;

      const topPad = 24;
      const bottomPad = 30;
      const tmdExtra = model.tmd.enabled ? 26 : 0;
      const availableH = Math.max(80, h - topPad - bottomPad - tmdExtra);
      const baseY = h - bottomPad;
      const centerX = w * 0.5;
      const halfWidth = CFG.clamp(w * 0.23, 38, 112);
      const storeyPx = availableH / model.floors;

      let maxAbs = 0;
      // Normalise over every DOF, including the damper, so the TMD node
      // always stays inside the plot even when its stroke dominates a mode.
      for (let i = 0; i < model.nDof; i++) {
        maxAbs = Math.max(maxAbs, Math.abs(mode.shape[i]));
      }
      if (maxAbs < 1e-12) maxAbs = 1;

      const pulse = 1 + 0.1 * Math.sin((time || 0) * 1.1);
      const scale = halfWidth * 0.72 / maxAbs;
      const offsets = new Array(model.floors);
      for (let i = 0; i < model.floors; i++) {
        offsets[i] = mode.shape[i] * scale * pulse;
      }

      const mp = modePalette();
      ctx.clearRect(0, 0, w, h);

      // Background floor guides.
      ctx.save();
      ctx.strokeStyle = mp.grid;
      ctx.lineWidth = 1;
      for (let i = 1; i <= model.floors; i++) {
        const y = baseY - i * storeyPx;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(w, Math.round(y) + 0.5);
        ctx.stroke();
      }
      ctx.restore();

      // Ground line.
      ctx.save();
      ctx.strokeStyle = mp.ground;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, baseY + 0.5);
      ctx.lineTo(w, baseY + 0.5);
      ctx.stroke();
      ctx.restore();

      // Original axis.
      ctx.save();
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = mp.axis;
      ctx.beginPath();
      ctx.moveTo(centerX, baseY);
      ctx.lineTo(centerX, baseY - model.floors * storeyPx);
      ctx.stroke();
      ctx.restore();

      // Mode shape line through floor centres.
      ctx.save();
      ctx.strokeStyle = "rgba(" + mp.shape + ", 0.55)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(centerX, baseY);
      for (let i = 0; i < model.floors; i++) {
        ctx.lineTo(centerX + offsets[i], baseY - (i + 1) * storeyPx);
      }
      ctx.stroke();

      // Floor bars.
      const barW = CFG.clamp(halfWidth * 1.05, 30, 74);
      for (let i = 0; i < model.floors; i++) {
        const y = baseY - (i + 1) * storeyPx;
        const x = centerX + offsets[i];
        const magnitude = Math.abs(mode.shape[i]) / maxAbs;
        const alpha = 0.35 + 0.6 * magnitude;
        ctx.fillStyle = "rgba(" + mp.shape + ", " + alpha.toFixed(3) + ")";
        roundedRect(ctx, x - barW / 2, y - 1.6, barW, 3.2, 1.6);
        ctx.fill();
        ctx.strokeStyle = mp.outline;
        ctx.lineWidth = 0.6;
        ctx.stroke();

        if (i % Math.ceil(model.floors / 7) === 0 || i === model.floors - 1) {
          ctx.fillStyle = mp.text;
          ctx.font = "500 6.5px 'SFMono-Regular', ui-monospace, monospace";
          ctx.textAlign = "right";
          ctx.textBaseline = "middle";
          ctx.fillText(String(i + 1), centerX - barW / 2 - 5, y);
        }
      }

      if (model.tmd.enabled && model.tmd.index >= 0) {
        const y = baseY - model.floors * storeyPx - 20;
        const x = centerX + mode.shape[model.tmd.index] * scale * pulse;
        ctx.fillStyle = "rgba(245, 165, 36, 0.9)";
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(245, 165, 36, 0.35)";
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(centerX + offsets[model.roofIndex], baseY - model.floors * storeyPx);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(245, 165, 36, 0.7)";
        ctx.font = "600 6.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("TMD", x + 14, y - 1);
      }
      ctx.restore();

      // Amplitude direction labels.
      ctx.save();
      ctx.fillStyle = mp.text;
      ctx.font = "500 7px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("MODE SHAPE φ", centerX, 13);
      ctx.restore();
    }
  }

  NS.BuildingRenderer = BuildingRenderer;
  NS.ModeRenderer = ModeRenderer;
})(window.ShakeSafe = window.ShakeSafe || {});
