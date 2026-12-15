/* ShakeSafe — architectural generators for the merged background skyline. */
(function (NS) {
  "use strict";
  const K = NS.CityKit;

  const GLASS_DAY = [0x7caab6, 0x8bb6bd, 0x6e9dac, 0x9cc0c6, 0x88b2bb, 0x74a3b0];
  const GLASS_NIGHT_LIT = [0xd7ebff, 0xb8dcff, 0xa3d1ff, 0xe6f4ff, 0xc7e4ff];
  const GLASS_NIGHT_DARK = [0x142945, 0x1a3152, 0x10223b, 0x1d3658];
  const TRIM_COLOURS = [0xf3f0e6, 0xece8dc, 0xdcd8cb, 0xd2cdbf, 0xfaf7ee, 0xc8c4b8];
  const ROOF_COLOURS = [0x7c838a, 0x8e6f64, 0x6f7b80, 0x9a7a66, 0x76827c, 0x8a8f8c];

  const _v = new THREE.Vector3();
  const _n = new THREE.Vector3();
  const _n3 = new THREE.Matrix3();

  /* A window/glow batch holds explicit day and night vertex colours. */
  function createGlowBatch() { return { pos: [], nor: [], day: [], night: [] }; }

  function addGlowBox(g, base, x, y, z, w, h, d, dayHex, nightHex, ry) {
    const m = K.makeMatrix(base, x, y, z, w, h, d, ry || 0, 0, 0);
    const geo = K.unitBox();
    const pos = geo.attributes.position.array, nor = geo.attributes.normal.array;
    _n3.getNormalMatrix(m);
    const dc = K.dayColor(dayHex), nc = K.dayColor(nightHex);
    for (let i = 0, n = pos.length; i < n; i += 3) {
      _v.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(m);
      g.pos.push(_v.x, _v.y, _v.z);
      _n.set(nor[i], nor[i + 1], nor[i + 2]).applyMatrix3(_n3).normalize();
      g.nor.push(_n.x, _n.y, _n.z);
      g.day.push(dc.r, dc.g, dc.b);
      g.night.push(nc.r, nc.g, nc.b);
    }
  }

  function glowColour(ctx, litChance, forceLit) {
    const lit = forceLit || ctx.rng() < litChance;
    const day = K.dayColor(ctx.rng.pick(GLASS_DAY));
    const night = lit ? K.dayColor(ctx.rng.pick(GLASS_NIGHT_LIT)) : K.dayColor(ctx.rng.pick(GLASS_NIGHT_DARK));
    return { day, night, lit };
  }

  /**
   * Window row on a given facade. face: front(+z) back(-z) left(-x) right(+x).
   * The boxes sit a few centimetres proud of the wall so they read without z-fighting.
   */
  function windowRow(ctx, y, face, count, winW, winH, opts) {
    const o = opts || {};
    const base = ctx.base, batch = ctx.batch, g = ctx.glow;
    const w = ctx.w, d = ctx.d, spacing = o.spacing || (winW * 1.32);
    const litChance = o.litChance === undefined ? ctx.litBias : o.litChance;
    const sillCol = o.sillCol || ctx.trim;
    for (let i = 0; i < count; i++) {
      const a = (i - (count - 1) / 2) * spacing + (o.offsetA || 0);
      const gy = y + (o.dy || 0);
      let x, z, bw, bd;
      if (face === "front" || face === "back") {
        x = a; z = (face === "front" ? 1 : -1) * (d / 2 + 0.035); bw = winW; bd = 0.07;
      } else {
        x = (face === "right" ? 1 : -1) * (w / 2 + 0.035); z = a; bw = 0.07; bd = winW;
      }
      const c = glowColour(ctx, litChance, o.forceLit);
      addGlowBox(g, base, x, gy, z, bw, winH, bd, c.day, c.night);
      // Sill / lintel detail
      if (o.sill !== false) {
        const sy = gy - winH / 2 - 0.035;
        if (face === "front" || face === "back") {
          K.addBox(batch, sillCol, base, x, sy, z * 0.985, winW + 0.12, 0.055, 0.11);
          if (o.lintel) K.addBox(batch, sillCol, base, x, gy + winH / 2 + 0.04, z * 0.98, winW + 0.16, 0.06, 0.12);
        } else {
          K.addBox(batch, sillCol, base, x * 0.985, sy, z, 0.11, 0.055, winW + 0.12);
          if (o.lintel) K.addBox(batch, sillCol, base, x * 0.98, gy + winH / 2 + 0.04, z, 0.12, 0.06, winW + 0.16);
        }
      }
      if (o.mullion) {
        const mc = o.mullionCol || ctx.trim;
        if (face === "front" || face === "back") K.addBox(batch, mc, base, x, gy, z * 1.02, 0.045, winH + 0.02, 0.05);
        else K.addBox(batch, mc, base, x * 1.02, gy, z, 0.05, winH + 0.02, 0.045);
      }
    }
  }

  function roundedParapet(batch, base, y, w, d, trim, roof, thick) {
    const t = thick || 0.12;
    K.addBox(batch, trim, base, 0, y + 0.06, d / 2 - 0.06, w + 0.12, 0.14, t);
    K.addBox(batch, trim, base, 0, y + 0.06, -d / 2 + 0.06, w + 0.12, 0.14, t);
    K.addBox(batch, trim, base, w / 2 - 0.06, y + 0.06, 0, t, 0.14, d - 0.12);
    K.addBox(batch, trim, base, -w / 2 + 0.06, y + 0.06, 0, t, 0.14, d - 0.12);
  }

  function roofClutter(ctx, y, w, d, opts) {
    const o = opts || {}, rng = ctx.rng, base = ctx.base, batch = ctx.batch;
    const mx = (rng() - 0.5) * w * 0.34, mz = (rng() - 0.5) * d * 0.34;
    // Mechanical / lift penthouse
    K.addRoundedBox(batch, rng.chance(0.5) ? ctx.trim : 0xb9bbb5, base, mx, y + 0.24, mz, w * 0.26, 0.48, d * 0.24, 0.06, 0.015, 1);
    K.addBox(batch, 0x9fa5a0, base, mx, y + 0.49, mz, w * 0.2, 0.04, d * 0.18);
    // Solar panels (tilted blue slabs)
    if (o.solar || rng.chance(0.35)) {
      const n = rng.int(2, 3), sx = -w * 0.28 + rng() * w * 0.1;
      for (let i = 0; i < n; i++) {
        const px = sx + i * (w * 0.16), pz = (rng() - 0.5) * d * 0.32;
        K.addBox(batch, 0x3d6b8c, base, px, y + 0.16, pz, w * 0.13, 0.035, d * 0.3, 0, 0.32, 0);
        K.addBox(batch, 0xd8dce0, base, px, y + 0.035, pz, w * 0.14, 0.06, d * 0.32);
      }
    }
    // Rooftop planter / green roof patch
    if (o.green || rng.chance(0.3)) {
      const gx = (rng() - 0.5) * w * 0.3, gz = (rng() < 0.5 ? -1 : 1) * d * 0.26;
      K.addBox(batch, 0x9db392, base, gx, y + 0.07, gz, w * 0.34, 0.12, d * 0.16);
      for (let i = 0; i < 3; i++) K.addSphere(batch, i % 2 ? 0x7c9b7f : 0x8fae8a, base, gx - w * 0.1 + i * w * 0.1, y + 0.24, gz + (rng() - 0.5) * 0.1, 0.16, 0.14, 0.16);
    }
    // Water tank on stilts (classic rooftop silhouette)
    if (o.tank || rng.chance(0.24)) {
      const tx = (rng() - 0.5) * w * 0.36, tz = -d * 0.22 + rng() * d * 0.1;
      const wood = rng.pick([0x9b7a5e, 0x8d6e55, 0xa58868]);
      for (let i = 0; i < 4; i++) K.addBox(batch, 0x6e6a61, base, tx + (i < 2 ? -0.15 : 0.15), y + 0.2, tz + (i % 2 ? -0.15 : 0.15), 0.045, 0.4, 0.045);
      K.addCyl(batch, wood, base, tx, y + 0.68, tz, 0.3, 0.56, 12);
      K.addCyl(batch, 0x7b7f80, base, tx, y + 0.72, tz, 0.315, 0.05, 12);
      K.addCyl(batch, 0x7b7f80, base, tx, y + 0.94, tz, 0.315, 0.05, 12);
      K.addCone(batch, 0x6f7578, base, tx, y + 1.07, tz, 0.35, 0.24, 12);
    }
    // Antenna with a rooftop beacon (goes into the glow batch)
    if (o.antenna || rng.chance(0.4)) {
      const ax = (rng() - 0.5) * w * 0.5, az = (rng() - 0.5) * d * 0.5;
      const ah = rng.range(0.9, 1.9);
      K.addCyl(batch, 0xd8dde0, base, ax, y + ah / 2, az, 0.035, ah, 6);
      K.addBox(batch, 0xc9ced1, base, ax, y + ah * 0.72, az, 0.34, 0.035, 0.035);
      K.addBox(batch, 0xc9ced1, base, ax, y + ah * 0.56, az, 0.24, 0.035, 0.035);
      addGlowBox(ctx.glow, base, ax, y + ah + 0.05, az, 0.11, 0.11, 0.11, 0xdfe7ec, 0xe4f3ff, 0.6);
    }
    // Satellite dish
    if (rng.chance(0.28)) {
      const dx = (rng() - 0.5) * w * 0.44, dz = (rng() - 0.5) * d * 0.44;
      K.addCyl(batch, 0xc4c8c9, base, dx, y + 0.14, dz, 0.035, 0.28, 6);
      K.addSphere(batch, 0xe7e9e6, base, dx + 0.06, y + 0.3, dz, 0.22, 0.07, 0.18);
    }
  }

  /* ---------------- styles ---------------- */

  // Mid-rise apartment block with banded floors, balconies and a busy roof.
  function styleApartment(ctx) {
    const { batch, base, w, d, floors, fh, H, rng, trim, roof, accent, wall } = ctx;
    K.addBox(batch, ctx.baseCol, base, 0, 0.09, 0, w + 0.34, 0.18, d + 0.34);
    K.addBox(batch, ctx.baseCol, base, 0, 0.18, 0, w + 0.12, 0.1, d + 0.12);
    K.addBox(batch, wall, base, 0, 0.23 + (H - 0.23) / 2, 0, w, H - 0.23, d);
    // Corner pilasters + central bay
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      K.addBox(batch, trim, base, sx * (w / 2 - 0.09), 0.23 + (H - 0.23) / 2, sz * (d / 2 + 0.02), 0.2, H - 0.28, 0.1);
    }
    const frontCols = Math.max(2, Math.round(w / 0.95));
    const sideCols = Math.max(1, Math.round(d / 1.15));
    const winW = Math.min(0.5, (w / frontCols) * 0.58);
    const winH = 0.4;
    for (let f = 0; f < floors; f++) {
      const y0 = 0.23 + f * fh;
      const cy = y0 + fh * 0.56;
      // Slab edge band
      K.addBox(batch, trim, base, 0, y0 + fh - 0.045, 0, w + 0.1, 0.075, d + 0.1);
      K.addBox(batch, ctx.band, base, 0, y0 + 0.1, 0, w + 0.035, 0.09, d + 0.035);
      if (f === 0) {
        // Street level: shopfront glass, door and awning
        windowRow(ctx, y0 + 0.44, "front", frontCols, winW * 1.1, 0.42, { spacing: w / (frontCols + 0.4), litChance: 0.88, forceLit: true, sill: true });
        K.addBox(batch, 0x6f5d4c, base, -w / 2 + 0.42, y0 + 0.4, d / 2 + 0.05, 0.42, 0.56, 0.08);
        K.addBox(batch, trim, base, -w / 2 + 0.42, y0 + 0.7, d / 2 + 0.07, 0.54, 0.07, 0.12);
        // Awning stripes
        K.addBox(batch, accent, base, 0, y0 + fh - 0.14, d / 2 + 0.26, w * 0.72, 0.055, 0.44, 0, 0.24, 0);
        K.addBox(batch, trim, base, 0, y0 + fh - 0.2, d / 2 + 0.44, w * 0.72, 0.12, 0.035);
        windowRow(ctx, y0 + 0.42, "back", frontCols, winW * 0.9, 0.36, { spacing: w / (frontCols + 0.4), litChance: 0.5 });
        windowRow(ctx, y0 + 0.42, "right", sideCols, 0.36, 0.36, { spacing: d / (sideCols + 0.4), litChance: 0.45 });
        windowRow(ctx, y0 + 0.42, "left", sideCols, 0.36, 0.36, { spacing: d / (sideCols + 0.4), litChance: 0.45 });
      } else {
        windowRow(ctx, cy, "front", frontCols, winW, winH, { spacing: w / (frontCols + 0.35), lintel: true });
        windowRow(ctx, cy, "back", frontCols, winW * 0.92, winH, { spacing: w / (frontCols + 0.35) });
        windowRow(ctx, cy, "right", sideCols, winW * 0.86, winH, { spacing: d / (sideCols + 0.35) });
        windowRow(ctx, cy, "left", sideCols, winW * 0.86, winH, { spacing: d / (sideCols + 0.35) });
        // Balconies on alternate floors, alternating sides for a lively facade
        if (rng.chance(0.62)) {
          const bw = w * rng.range(0.4, 0.62), bx = (rng() - 0.5) * (w - bw) * 0.8;
          const bz = rng.chance(0.7) ? d / 2 : -d / 2;
          K.addBox(batch, trim, base, bx, y0 + 0.08, bz + Math.sign(bz) * 0.2, bw, 0.06, 0.4);
          K.addBox(batch, 0x8fb9c2, base, bx, y0 + 0.25, bz + Math.sign(bz) * 0.38, bw, 0.26, 0.035);
          K.addBox(batch, trim, base, bx - bw / 2, y0 + 0.25, bz + Math.sign(bz) * 0.3, 0.04, 0.3, 0.24);
          K.addBox(batch, trim, base, bx + bw / 2, y0 + 0.25, bz + Math.sign(bz) * 0.3, 0.04, 0.3, 0.24);
        }
      }
    }
    // Heavy cornice + roof
    K.addBox(batch, trim, base, 0, H + 0.02, 0, w + 0.22, 0.12, d + 0.22);
    K.addBox(batch, roof, base, 0, H + 0.08, 0, w - 0.24, 0.05, d - 0.24);
    roundedParapet(batch, base, H + 0.08, w, d, trim, roof, 0.13);
    roofClutter(ctx, H + 0.1, w, d, {});
  }

  // Setback glass tower with podium, spandrels, crown and spire.
  function styleTower(ctx) {
    const { batch, base, w, d, floors, fh, H, rng, trim, roof, accent, wall } = ctx;
    const podFloors = Math.min(2, floors);
    const pH = 0.2 + podFloors * fh;
    const pw = w + 0.9, pd = d + 0.9;
    K.addBox(batch, ctx.baseCol, base, 0, 0.1, 0, pw + 0.3, 0.2, pd + 0.3);
    K.addRoundedBox(batch, ctx.band, base, 0, pH / 2, 0, pw, pH, pd, 0.12, 0.02, 2);
    // Podium shopfronts
    for (let f = 0; f < podFloors; f++) {
      const py = 0.24 + f * fh + fh * 0.55;
      windowRow(ctx, py, "front", Math.max(3, Math.round(pw / 0.8)), 0.56, 0.44, { spacing: pw / (Math.round(pw / 0.8) + 0.3), forceLit: f === 0, litChance: 0.82, sill: false });
      windowRow(ctx, py, "back", Math.max(3, Math.round(pw / 0.9)), 0.5, 0.4, { spacing: pw / (Math.round(pw / 0.9) + 0.3), litChance: 0.55, sill: false });
      windowRow(ctx, py, "right", Math.max(2, Math.round(pd / 0.9)), 0.5, 0.4, { spacing: pd / (Math.round(pd / 0.9) + 0.3), litChance: 0.55, sill: false });
      windowRow(ctx, py, "left", Math.max(2, Math.round(pd / 0.9)), 0.5, 0.4, { spacing: pd / (Math.round(pd / 0.9) + 0.3), litChance: 0.55, sill: false });
    }
    // Entrance canopy
    K.addRoundedBox(batch, accent, base, 0, 0.72, pd / 2 + 0.42, 1.5, 0.1, 0.86, 0.06, 0.02, 2);
    K.addBox(batch, 0xf1f0ea, base, 0, 0.62, pd / 2 + 0.06, 1.2, 0.52, 0.06);
    // Podium roof terrace band
    K.addBox(batch, trim, base, 0, pH + 0.05, 0, pw + 0.1, 0.1, pd + 0.1);
    const tiers = floors > 8 ? [1, 0.8, 0.6] : [1, 0.74];
    const remain = floors - podFloors;
    const counts = tiers.length === 3 ? [Math.ceil(remain * 0.55), Math.ceil(remain * 0.28), 0] : [Math.ceil(remain * 0.62), 0];
    counts[counts.length - 1] = remain - counts.slice(0, -1).reduce((a, b) => a + b, 0);
    let y = pH + 0.1;
    for (let t = 0; t < tiers.length; t++) {
      const nf = counts[t];
      if (nf <= 0) continue;
      const tw = w * tiers[t], td = d * tiers[t];
      const th = nf * fh;
      // Shaft: wall body plus stack of glass insets (ribbon windows on four sides)
      K.addRoundedBox(batch, ctx.glassBody || wall, base, 0, y + th / 2, 0, tw, th, td, 0.07, 0.025, 2);
      const cols = Math.max(2, Math.round(tw / 0.72));
      for (let f = 0; f < nf; f++) {
        const fy = y + f * fh + fh * 0.52;
        // Spandrel band
        K.addBox(batch, trim, base, 0, y + f * fh + 0.055, 0, tw + 0.11, 0.11, td + 0.11);
        windowRow(ctx, fy, "front", cols, (tw / cols) * 0.66, fh * 0.62, { spacing: tw / cols, sill: false, mullion: true, mullionCol: trim });
        windowRow(ctx, fy, "back", cols, (tw / cols) * 0.66, fh * 0.62, { spacing: tw / cols, sill: false, mullion: true, mullionCol: trim });
        const scols = Math.max(2, Math.round(td / 0.72));
        windowRow(ctx, fy, "right", scols, (td / scols) * 0.66, fh * 0.62, { spacing: td / scols, sill: false, mullion: true, mullionCol: trim });
        windowRow(ctx, fy, "left", scols, (td / scols) * 0.66, fh * 0.62, { spacing: td / scols, sill: false, mullion: true, mullionCol: trim });
      }
      // Corner fins
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        K.addBox(batch, trim, base, sx * (tw / 2 - 0.03), y + th / 2, sz * (td / 2 - 0.03), 0.12, th, 0.12);
      }
      y += th;
      // Setback terrace cornice
      K.addBox(batch, trim, base, 0, y + 0.04, 0, tw + 0.18, 0.1, td + 0.18);
      if (t < tiers.length - 1) {
        // Planter strips on the terrace ring
        K.addBox(batch, 0x8eab8b, base, 0, y + 0.13, td / 2 - 0.14, tw * 0.7, 0.1, 0.16);
        K.addBox(batch, 0x8eab8b, base, 0, y + 0.13, -td / 2 + 0.14, tw * 0.7, 0.1, 0.16);
      }
    }
    // Crown
    const topW = w * tiers[tiers.length - 1], topD = d * tiers[tiers.length - 1];
    K.addRoundedBox(batch, trim, base, 0, y + 0.14, 0, topW * 1.06, 0.2, topD * 1.06, 0.08, 0.02, 2);
    K.addBox(batch, roof, base, 0, y + 0.26, 0, topW * 0.7, 0.1, topD * 0.7);
    // Spire with beacon
    const sh = rng.range(1.0, 2.2) + floors * 0.045;
    K.addCyl(batch, 0xd6dbde, base, 0, y + 0.3 + sh / 2, 0, 0.055, sh, 8);
    K.addCone(batch, trim, base, 0, y + 0.34 + sh * 0.18, 0, 0.16, 0.34, 8);
    addGlowBox(ctx.glow, base, 0, y + 0.34 + sh + 0.05, 0, 0.13, 0.13, 0.13, 0xdfe7ec, 0xeaf6ff, 0.6);
  }

  // Wide office slab: ribbon windows, vertical fins, roof plant and solar array.
  function styleOffice(ctx) {
    const { batch, base, w, d, floors, fh, H, rng, trim, roof, accent, wall } = ctx;
    K.addBox(batch, ctx.baseCol, base, 0, 0.09, 0, w + 0.5, 0.18, d + 0.5);
    K.addBox(batch, ctx.baseCol, base, 0, 0.18, 0, w + 0.18, 0.08, d + 0.18);
    K.addRoundedBox(batch, ctx.glassBody || wall, base, 0, 0.22 + (H - 0.22) / 2, 0, w, H - 0.22, d, 0.09, 0.03, 2);
    const bays = Math.max(4, Math.round(w / 1.15));
    const sbays = Math.max(2, Math.round(d / 1.2));
    for (let f = 0; f < floors; f++) {
      const y0 = 0.22 + f * fh;
      const cy = y0 + fh * 0.54;
      // Spandrel strip between floors
      K.addBox(batch, trim, base, 0, y0 + 0.13, 0, w + 0.08, 0.22, d + 0.08);
      const isLobby = f === 0;
      windowRow(ctx, cy, "front", bays, (w / bays) * 0.8, fh * 0.58, { spacing: w / bays, sill: false, forceLit: isLobby, mullion: true, mullionCol: trim });
      windowRow(ctx, cy, "back", bays, (w / bays) * 0.8, fh * 0.58, { spacing: w / bays, sill: false, mullion: true, mullionCol: trim });
      windowRow(ctx, cy, "right", sbays, (d / sbays) * 0.8, fh * 0.58, { spacing: d / sbays, sill: false, mullion: true, mullionCol: trim });
      windowRow(ctx, cy, "left", sbays, (d / sbays) * 0.8, fh * 0.58, { spacing: d / sbays, sill: false, mullion: true, mullionCol: trim });
    }
    // Vertical shading fins
    const finCount = Math.max(4, Math.round(w / 1.9));
    for (let i = 0; i <= finCount; i++) {
      const fx = -w / 2 + (i * w) / finCount;
      K.addBox(batch, trim, base, fx, 0.22 + (H - 0.22) / 2, d / 2 + 0.09, 0.1, H - 0.26, 0.2);
      K.addBox(batch, trim, base, fx, 0.22 + (H - 0.22) / 2, -d / 2 - 0.09, 0.1, H - 0.26, 0.2);
    }
    // Entrance canopy + feature frame
    K.addBox(batch, accent, base, 0, 0.98, d / 2 + 0.55, Math.min(2.6, w * 0.46), 0.1, 1.1);
    K.addCyl(batch, trim, base, -Math.min(1.1, w * 0.2), 0.49, d / 2 + 0.95, 0.055, 0.98, 10);
    K.addCyl(batch, trim, base, Math.min(1.1, w * 0.2), 0.49, d / 2 + 0.95, 0.055, 0.98, 10);
    // Roof
    K.addBox(batch, trim, base, 0, H + 0.04, 0, w + 0.18, 0.12, d + 0.18);
    K.addBox(batch, roof, base, 0, H + 0.1, 0, w - 0.3, 0.05, d - 0.3);
    roundedParapet(batch, base, H + 0.1, w, d, trim, roof, 0.13);
    roofClutter(ctx, H + 0.13, w, d, { solar: true, green: rng.chance(0.4) });
  }

  // Narrow pitched-roof townhouse / brownstone with stoop, dormer and chimney.
  function styleTownhouse(ctx) {
    const { batch, base, w, d, floors, fh, H, rng, trim, roof, accent, wall } = ctx;
    K.addBox(batch, ctx.baseCol, base, 0, 0.08, 0, w + 0.24, 0.16, d + 0.24);
    K.addBox(batch, wall, base, 0, 0.16 + (H - 0.16) / 2, 0, w, H - 0.16, d);
    // Corner quoins
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      K.addBox(batch, trim, base, sx * (w / 2 - 0.06), 0.2 + (H - 0.16) / 2, sz * (d / 2 + 0.015), 0.13, H - 0.24, 0.11);
    }
    const cols = w > 2.5 ? 2 : 2;
    for (let f = 0; f < floors; f++) {
      const y0 = 0.16 + f * fh;
      const cy = y0 + fh * 0.55;
      K.addBox(batch, ctx.band, base, 0, y0 + 0.06, 0, w + 0.06, 0.1, d + 0.06);
      if (f === 0) {
        K.addBox(batch, 0x6d5b4b, base, w * 0.2, y0 + 0.44, d / 2 + 0.04, 0.34, 0.54, 0.07);
        K.addBox(batch, trim, base, w * 0.2, y0 + 0.74, d / 2 + 0.075, 0.46, 0.07, 0.13);
        windowRow(ctx, y0 + 0.46, "front", 1, 0.42, 0.4, { spacing: 0, offsetA: -w * 0.22, litChance: 0.78, lintel: true });
        windowRow(ctx, y0 + 0.46, "back", cols, 0.36, 0.34, { spacing: w * 0.42, litChance: 0.4 });
      } else {
        windowRow(ctx, cy, "front", cols, Math.min(0.42, w * 0.24), 0.4, { spacing: w * 0.42, lintel: true });
        windowRow(ctx, cy, "back", cols, Math.min(0.38, w * 0.22), 0.36, { spacing: w * 0.42 });
      }
      windowRow(ctx, cy, "right", 1, 0.32, 0.36, { spacing: 0, litChance: 0.4 });
      windowRow(ctx, cy, "left", 1, 0.32, 0.36, { spacing: 0, litChance: 0.4 });
      // Tiny Juliet balcony on upper floors
      if (f > 0 && rng.chance(0.45)) {
        K.addBox(batch, trim, base, 0, y0 + 0.1, d / 2 + 0.17, w * 0.62, 0.055, 0.3);
        K.addBox(batch, 0x7f8b90, base, 0, y0 + 0.27, d / 2 + 0.3, w * 0.62, 0.3, 0.035);
      }
    }
    // Stoop steps
    K.addBox(batch, ctx.baseCol, base, w * 0.2, 0.26, d / 2 + 0.28, 0.62, 0.1, 0.34);
    K.addBox(batch, ctx.baseCol, base, w * 0.2, 0.17, d / 2 + 0.5, 0.72, 0.1, 0.3);
    // Cornice
    K.addBox(batch, trim, base, 0, H + 0.02, 0, w + 0.24, 0.11, d + 0.24);
    K.addBox(batch, trim, base, 0, H + 0.1, 0, w + 0.12, 0.08, d + 0.12);
    // Gable roof (ridge runs along z)
    const roofH = rng.range(0.62, 0.9);
    K.addPrim(batch, K.unitGable(), roof, base, 0, H + 0.13, 0, w + 0.36, roofH, d + 0.36, 0, 0, 0);
    K.addBox(batch, trim, base, 0, H + 0.13 + roofH + 0.015, 0, 0.1, 0.06, d + 0.4);
    // Front gable window
    addGlowBox(ctx.glow, base, 0, H + 0.13 + roofH * 0.34, d / 2 + 0.1, 0.3, 0.3, 0.06,
      K.dayColor(rng.pick(GLASS_DAY)), K.dayColor(rng.chance(0.55) ? rng.pick(GLASS_NIGHT_LIT) : rng.pick(GLASS_NIGHT_DARK)));
    // Dormer
    if (w > 2.1) {
      const dx = -w * 0.22;
      K.addBox(batch, wall, base, dx, H + 0.13 + roofH * 0.5, d * 0.2, 0.52, 0.42, 0.6);
      K.addPrim(batch, K.unitGable(), roof, base, dx, H + 0.13 + roofH * 0.5 + 0.2, d * 0.2, 0.64, 0.24, 0.7, 0, 0, 0);
      addGlowBox(ctx.glow, base, dx, H + 0.13 + roofH * 0.5, d * 0.2 + 0.31, 0.26, 0.26, 0.05,
        K.dayColor(rng.pick(GLASS_DAY)), K.dayColor(rng.chance(0.6) ? rng.pick(GLASS_NIGHT_LIT) : rng.pick(GLASS_NIGHT_DARK)));
    }
    // Chimney
    K.addBox(batch, 0xa8877a, base, w * 0.26, H + 0.13 + roofH * 0.72, -d * 0.18, 0.26, 0.8, 0.26);
    K.addBox(batch, trim, base, w * 0.26, H + 0.13 + roofH * 0.72 + 0.42, -d * 0.18, 0.34, 0.08, 0.34);
  }

  NS.CityArchitecture = {
    GLASS_DAY, GLASS_NIGHT_LIT, GLASS_NIGHT_DARK, TRIM_COLOURS, ROOF_COLOURS,
    createGlowBatch, addGlowBox, windowRow, roundedParapet, roofClutter,
    styleApartment, styleTower, styleOffice, styleTownhouse
  };
})(window.ShakeSafe = window.ShakeSafe || {});
