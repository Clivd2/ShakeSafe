/* ShakeSafe — the three selectable hero buildings, modelled at much higher detail.
   Each floor is merged into two meshes (vertex-coloured opaque parts + glowing glass)
   so hundreds of extra rounded, bevelled and bevelled-frame primitives stay cheap. */
(function (NS) {
  "use strict";
  const K = NS.CityKit;

  const FH = 0.84;           // storey height in scene units (kept in sync with city.js)
  const BASE_H = 0.18;       // plinth height
  const TRIM = 0xf7f4ea;
  const TRIM_SOFT = 0xe9e5d8;
  const GLASS = 0x7fb2b8;
  const GLASS_RAIL = 0x9ac4c9;
  const DARK = 0x5c6a66;

  function mix(hex, other, t) {
    const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
    const r2 = (other >> 16) & 255, g2 = (other >> 8) & 255, b2 = other & 255;
    return (Math.round(r + (r2 - r) * t) << 16) | (Math.round(g + (g2 - g) * t) << 8) | Math.round(b + (b2 - b) * t);
  }
  const lighten = (hex, t) => mix(hex, 0xffffff, t);
  const darken = (hex, t) => mix(hex, 0x1c2422, t);

  /* Shared materials per hero building (theme-aware). */
  function heroMaterials(p) {
    const steel = p.material === "steel";
    const stone = p.material === "concrete";
    const opaque = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: steel ? 0.52 : stone ? 0.82 : 0.86, metalness: steel ? 0.16 : 0.0
    });
    return {
      opaque,
      glassBase: 0x7fb2b8,
      glassRoughness: 0.16,
      glassMetalness: steel ? 0.28 : 0.12
    };
  }

  /* ---------------- window bay helper ---------------- */
  function addBay(opaque, glass, face, w, d, a, y, ww, wh, trim, sillCol, frameOnly) {
    const out = 0.03;
    if (face === "front" || face === "back") {
      const z = (face === "front" ? 1 : -1) * (d / 2 + out);
      const s = face === "front" ? 1 : 1;
      if (!frameOnly) K.addRoundedBox(opaque, trim, null, a, y, z, ww + 0.09, wh + 0.085, 0.055, 0.04, 0.012, 1);
      // two glass panes divided by a slim mullion
      const pw = (ww - 0.028) / 2;
      const gz = (face === "front" ? 1 : -1) * (d / 2 + out + 0.022);
      if (!frameOnly) {
        K.addBox(glass, GLASS, null, a - (pw + 0.028) / 2, y, gz, pw, wh, 0.03);
        K.addBox(glass, GLASS, null, a + (pw + 0.028) / 2, y, gz, pw, wh, 0.03);
      }
      K.addBox(opaque, trim, null, a, y, gz + s * 0.012, 0.028, wh, 0.038);
      K.addBox(opaque, trim, null, a, y + wh * 0.18, gz + s * 0.011, ww, 0.024, 0.036);
      // sill and glazing head
      K.addRoundedBox(opaque, sillCol, null, a, y - wh / 2 - 0.048, z + s * 0.02, ww + 0.17, 0.04, 0.11, 0.03, 0.01, 1);
      K.addBox(opaque, sillCol, null, a, y + wh / 2 + 0.052, z + s * 0.008, ww + 0.16, 0.045, 0.075);
    } else {
      const x = (face === "right" ? 1 : -1) * (w / 2 + out);
      if (!frameOnly) K.addRoundedBox(opaque, trim, null, x, y, a, 0.055, wh + 0.085, ww + 0.09, 0.04, 0.012, 1);
      const pw = (ww - 0.028) / 2;
      const gx = (face === "right" ? 1 : -1) * (w / 2 + out + 0.022);
      if (!frameOnly) {
        K.addBox(glass, GLASS, null, gx, y, a - (pw + 0.028) / 2, 0.03, wh, pw);
        K.addBox(glass, GLASS, null, gx, y, a + (pw + 0.028) / 2, 0.03, wh, pw);
      }
      K.addBox(opaque, trim, null, gx + (face === "right" ? 0.012 : -0.012), y, a, 0.038, wh, 0.028);
      K.addBox(opaque, trim, null, gx + (face === "right" ? 0.011 : -0.011), y + wh * 0.18, a, 0.036, 0.024, ww);
      K.addRoundedBox(opaque, sillCol, null, x + (face === "right" ? 0.02 : -0.02), y - wh / 2 - 0.048, a, 0.11, 0.04, ww + 0.17, 0.03, 0.01, 1);
      K.addBox(opaque, sillCol, null, x + (face === "right" ? 0.008 : -0.008), y + wh / 2 + 0.052, a, 0.075, 0.045, ww + 0.16);
    }
  }

  /* ---------------- one animated storey ---------------- */
  function makeFloor(building, y, profile, index) {
    const group = new THREE.Group();
    group.position.y = y;
    building.add(group);
    const w = profile.width, d = profile.depth;
    const tint = profile.tint || 0xd8ded6;
    const accent = profile.accent || 0x8fc7a5;
    const mats = building.userData.materials || (building.userData.materials = heroMaterials(profile));
    const fTint = lighten(tint, 0.18 + (index % 2) * 0.05);
    const fTrim = TRIM, fSill = TRIM_SOFT, fLight = lighten(tint, 0.38), fDark = darken(tint, 0.16);
    const opaque = K.createBatch(true);
    const glass = K.createBatch(false);

    // Chamfered / rounded main volume with an inset shadow line at the top and base.
    K.addRoundedBox(opaque, tint, null, 0, 0.39, 0, w, 0.7, d, 0.17, 0.028, 2);
    K.addRoundedBox(opaque, fTrim, null, 0, 0.045, 0, w + 0.15, 0.085, d + 0.15, 0.21, 0.022, 2);
    K.addRoundedBox(opaque, fTrim, null, 0, 0.737, 0, w + 0.06, 0.05, d + 0.06, 0.18, 0.014, 1);
    K.addBox(opaque, fDark, null, 0, 0.708, 0, w - 0.05, 0.024, d - 0.05);
    K.addRoundedBox(opaque, accent, null, 0, 0.118, 0, w + 0.05, 0.044, d + 0.05, 0.18, 0.012, 1);
    K.addBox(opaque, fTrim, null, 0, 0.152, 0, w + 0.028, 0.022, d + 0.028);

    // Rounded corner columns for real depth at each corner.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      K.addCyl(opaque, fLight, null, sx * (w / 2 - 0.015), 0.42, sz * (d / 2 - 0.015), 0.064, 0.61, 12);
      K.addRoundedBox(opaque, fTrim, null, sx * (w / 2 - 0.015), 0.135, sz * (d / 2 - 0.015), 0.165, 0.07, 0.165, 0.055, 0.012, 1);
      K.addRoundedBox(opaque, fTrim, null, sx * (w / 2 - 0.015), 0.705, sz * (d / 2 - 0.015), 0.165, 0.06, 0.165, 0.055, 0.012, 1);
    }

    // Window bays: front/back get 3–4, the returns get 2–3.
    const frontN = Math.max(3, Math.round((w - 0.42) / 0.56));
    const sideN = Math.max(2, Math.round((d - 0.38) / 0.6));
    const frontSpan = (w - 0.58) / frontN, sideSpan = (d - 0.52) / sideN;
    const fw = Math.min(0.4, frontSpan * 0.66), sw = Math.min(0.33, sideSpan * 0.64);
    const wy = 0.435, wh = 0.3;
    for (let i = 0; i < frontN; i++) {
      const a = (i - (frontN - 1) / 2) * frontSpan;
      addBay(opaque, glass, "front", w, d, a, wy, fw, wh, fTrim, fSill);
      addBay(opaque, glass, "back", w, d, a, wy, fw, wh, fTrim, fSill);
    }
    for (let i = 0; i < sideN; i++) {
      const a = (i - (sideN - 1) / 2) * sideSpan;
      addBay(opaque, glass, "right", w, d, a, wy, sw, wh, fTrim, fSill);
      addBay(opaque, glass, "left", w, d, a, wy, sw, wh, fTrim, fSill);
      // Slim shade fins between side bays.
      if (i < sideN - 1) {
        const fa = a + sideSpan / 2;
        for (const sx of [-1, 1]) K.addBox(opaque, fTrim, null, sx * (w / 2 + 0.032), 0.43, fa, 0.045, 0.52, 0.075);
      }
    }

    // Front balcony: rounded slab, glass balustrade, top rail, posts and flower box.
    const bw = w * 0.58, bz = d / 2;
    K.addRoundedBox(opaque, fLight, null, 0, 0.162, bz + 0.145, bw, 0.054, 0.27, 0.09, 0.014, 2);
    K.addBox(opaque, fDark, null, 0, 0.186, bz + 0.272, bw - 0.06, 0.018, 0.022);
    K.addBox(opaque, GLASS_RAIL, null, 0, 0.272, bz + 0.262, bw - 0.08, 0.17, 0.026);
    K.addRoundedBox(opaque, fTrim, null, 0, 0.365, bz + 0.262, bw, 0.036, 0.06, 0.02, 0.01, 1);
    for (const sx of [-1, 1]) {
      K.addBox(opaque, fTrim, null, sx * (bw / 2 - 0.025), 0.275, bz + 0.256, 0.05, 0.21, 0.07);
      K.addCyl(opaque, fLight, null, sx * (bw / 2 - 0.04), 0.25, bz + 0.2, 0.03, 0.16, 10);
    }
    if (index % 3 === 1) {
      // Flower box with tiny blossoms
      K.addRoundedBox(opaque, accent, null, 0, 0.235, bz + 0.335, bw * 0.46, 0.085, 0.095, 0.035, 0.012, 1);
      for (let k = -2; k <= 2; k++) {
        K.addSphere(opaque, k % 2 ? 0x8fae8a : 0xe9b97c, null, k * bw * 0.075, 0.3, bz + 0.335, 0.055, 0.05, 0.06);
      }
    }

    // Vent louvre + a slim light strip unique to each hero tower.
    K.addBox(opaque, fDark, null, -w * 0.29, 0.63, d / 2 + 0.012, 0.2, 0.07, 0.03);
    K.addBox(opaque, fDark, null, w * 0.29, 0.63, d / 2 + 0.012, 0.2, 0.07, 0.03);
    K.addBox(opaque, accent, null, 0, 0.665, d / 2 + 0.015, w * 0.3, 0.022, 0.035);

    // Commit merged opaque mesh.
    const opaqueMesh = K.commitBatch(opaque, mats.opaque, group, "floor-opaque-" + index, { castShadow: true, receiveShadow: true });

    // Glass mesh (its own material so the city loop can pulse window glow per floor).
    const glassMat = K.registerThemeMaterial(new THREE.MeshStandardMaterial({
      color: mats.glassBase, roughness: mats.glassRoughness, metalness: mats.glassMetalness,
      emissive: new THREE.Color(0x244f48), emissiveIntensity: 0.12
    }), mats.glassBase);
    glassMat.userData.isHeroGlass = true;
    const glassMesh = K.commitBatch(glass, glassMat, group, "floor-glass-" + index, { castShadow: false, receiveShadow: false });
    if (glassMesh) glassMesh.material = glassMat;

    group.userData.animatedWindows = glassMesh ? [glassMesh] : [];
    group.userData.opaqueMesh = opaqueMesh;
    return group;
  }

  /* ---------------- detailed plinth + entrance ---------------- */
  function createBase(group, p, mats) {
    const batch = K.createBatch(true);
    const w = p.width, d = p.depth;
    const tint = p.tint || 0xd8ded6, accent = p.accent || 0x8fc7a5;
    const stone = 0xb7bcb3, stoneLight = lighten(tint, 0.3);
    K.addRoundedBox(batch, stone, null, 0, 0.085, 0, w + 0.82, 0.17, d + 0.82, 0.3, 0.03, 2);
    K.addRoundedBox(batch, stoneLight, null, 0, 0.155, 0, w + 0.46, 0.06, d + 0.46, 0.24, 0.02, 2);
    K.addRoundedBox(batch, 0xcdd0c6, null, 0, 0.172, 0, w + 0.08, 0.03, d + 0.08, 0.2, 0.012, 1);
    // Entrance stairs on the street front.
    K.addRoundedBox(batch, stone, null, 0, 0.068, d / 2 + 0.62, w * 0.4, 0.136, 0.6, 0.09, 0.02, 2);
    K.addRoundedBox(batch, stoneLight, null, 0, 0.125, d / 2 + 0.48, w * 0.34, 0.07, 0.44, 0.08, 0.016, 2);
    // Corner planters with clipped shrubs and flowers.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = sx * (w / 2 + 0.26), pz = sz * (d / 2 + 0.26);
      K.addRoundedBox(batch, 0xc2beb1, null, px, 0.275, pz, 0.42, 0.22, 0.42, 0.08, 0.018, 2);
      K.addSphere(batch, sx * sz > 0 ? 0x84a786 : 0x93b38d, null, px, 0.44, pz, 0.2, 0.17, 0.2);
      K.addSphere(batch, 0xe9b97c, null, px + sx * 0.06, 0.52, pz - sz * 0.05, 0.055, 0.05, 0.055);
    }
    K.commitBatch(batch, mats.opaque, group, "hero-base", { castShadow: true, receiveShadow: true });
  }

  /* ---------------- bespoke rooftop per hero building ---------------- */
  function createRoof(group, p, key, mats) {
    const roof = new THREE.Group();
    roof.name = "roof-" + key;
    group.add(roof);
    const batch = K.createBatch(true);
    const w = p.width, d = p.depth;
    const tint = p.tint || 0xd8ded6, accent = p.accent || 0x8fc7a5;
    const trim = TRIM, deck = 0x8f969a, roofCol = 0x858c88;
    // Deck + parapet ring
    K.addRoundedBox(batch, trim, null, 0, 0.02, 0, w + 0.16, 0.115, d + 0.16, 0.24, 0.025, 2);
    K.addRoundedBox(batch, roofCol, null, 0, 0.085, 0, w - 0.26, 0.045, d - 0.26, 0.12, 0.012, 1);
    K.addRoundedBox(batch, trim, null, 0, 0.115, d / 2 - 0.035, w + 0.13, 0.1, 0.1, 0.04, 0.012, 1);
    K.addRoundedBox(batch, trim, null, 0, 0.115, -d / 2 + 0.035, w + 0.13, 0.1, 0.1, 0.04, 0.012, 1);
    K.addRoundedBox(batch, trim, null, w / 2 - 0.035, 0.115, 0, 0.1, 0.1, d - 0.02, 0.04, 0.012, 1);
    K.addRoundedBox(batch, trim, null, -w / 2 + 0.035, 0.115, 0, 0.1, 0.1, d - 0.02, 0.04, 0.012, 1);
    // Mechanical services common to all roofs
    const acCol = 0xc3c7c2;
    K.addRoundedBox(batch, acCol, null, w * 0.26, 0.2, d * 0.2, 0.46, 0.22, 0.36, 0.05, 0.015, 2);
    K.addCyl(batch, 0x6f787b, null, w * 0.26, 0.315, d * 0.2, 0.11, 0.025, 14);
    K.addCyl(batch, 0x6f787b, null, w * 0.26 + 0.14, 0.315, d * 0.2 - 0.08, 0.07, 0.025, 12);
    K.addCyl(batch, 0xb9bfc2, null, -w * 0.34, 0.32, d * 0.24, 0.04, 0.5, 10);
    K.addCyl(batch, 0xb9bfc2, null, -w * 0.34 + 0.12, 0.27, d * 0.24, 0.035, 0.4, 10);
    K.addCyl(batch, 0x7d878a, null, -w * 0.34, 0.59, d * 0.24, 0.075, 0.035, 12);

    if (key === "terrace") {
      // Lift bulkhead + water tank on legs + tall antenna mast and crossbars.
      K.addRoundedBox(batch, lighten(tint, 0.24), null, -w * 0.14, 0.3, -d * 0.16, w * 0.4, 0.4, d * 0.32, 0.08, 0.02, 2);
      K.addBox(batch, accent, null, -w * 0.14, 0.36, -d * 0.16 + d * 0.16 + 0.005, 0.22, 0.28, 0.03);
      K.addBox(batch, trim, null, -w * 0.14, 0.505, -d * 0.16, w * 0.44, 0.035, d * 0.36);
      const tx = w * 0.16, tz = -d * 0.2;
      for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) {
        K.addBox(batch, 0x6f6b62, null, tx + lx, 0.27, tz + lz, 0.05, 0.34, 0.05);
      }
      K.addCyl(batch, 0x9b7a5e, null, tx, 0.68, tz, 0.27, 0.52, 18);
      for (const hy of [0.52, 0.86]) K.addCyl(batch, 0x7c7f7e, null, tx, hy, tz, 0.285, 0.035, 18);
      K.addCone(batch, 0x70777a, null, tx, 1.02, tz, 0.32, 0.24, 18);
      K.addSphere(batch, 0x71797c, null, tx, 1.15, tz, 0.05, 0.04, 0.05);
      // Mast
      const mx = w * 0.02, mz = -d * 0.28;
      K.addCyl(batch, 0xcfd5d8, null, mx, 0.68, mz, 0.035, 1.15, 10);
      K.addBox(batch, 0xcfd5d8, null, mx, 0.98, mz, 0.42, 0.035, 0.035);
      K.addBox(batch, 0xcfd5d8, null, mx, 0.8, mz, 0.3, 0.035, 0.035);
      K.addBox(batch, 0xcfd5d8, null, mx, 1.12, mz, 0.22, 0.03, 0.03);
      // Satellite dish
      K.addCyl(batch, 0xb9bfc2, null, -w * 0.32, 0.2, -d * 0.3, 0.035, 0.22, 8);
      K.addSphere(batch, 0xe8eae6, null, -w * 0.3, 0.34, -d * 0.28, 0.24, 0.07, 0.19);
    } else if (key === "garden") {
      // Green roof deck, timber pergola, skylight dome, chimney and planters.
      K.addRoundedBox(batch, 0x93b18d, null, 0.02, 0.118, 0.02, w - 0.44, 0.05, d - 0.44, 0.12, 0.012, 1);
      for (let i = 0; i < 4; i++) {
        const sx = (i % 2 ? 1 : -1) * w * 0.24, sz = (i < 2 ? 1 : -1) * d * 0.2;
        K.addSphere(batch, i % 2 ? 0x7fa184 : 0xe9b97c, null, sx, 0.27, sz, 0.16, 0.15, 0.16);
      }
      // Skylight dome over a trim curb
      K.addCyl(batch, trim, null, w * 0.08, 0.19, -d * 0.12, 0.33, 0.12, 20);
      K.addSphere(batch, 0x8cbcc6, null, w * 0.08, 0.26, -d * 0.12, 0.29, 0.22, 0.29);
      K.addBox(batch, trim, null, w * 0.08, 0.29, -d * 0.12, 0.04, 0.24, 0.6);
      // Pergola
      const px = -w * 0.24, pz = 0.02;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.addBox(batch, 0xa58a6b, null, px + sx * 0.36, 0.37, pz + sz * 0.34, 0.055, 0.54, 0.055);
      K.addBox(batch, 0xa58a6b, null, px, 0.65, pz - 0.34, 0.86, 0.05, 0.07);
      K.addBox(batch, 0xa58a6b, null, px, 0.65, pz + 0.34, 0.86, 0.05, 0.07);
      for (let i = -3; i <= 3; i++) K.addBox(batch, 0xb79a78, null, px + i * 0.13, 0.685, pz, 0.05, 0.045, 0.86);
      // Brick chimney + flue
      K.addBox(batch, 0xb58f7e, null, w * 0.34, 0.37, -d * 0.28, 0.26, 0.62, 0.26);
      K.addBox(batch, trim, null, w * 0.34, 0.69, -d * 0.28, 0.34, 0.06, 0.34);
      K.addCyl(batch, 0x8b8f8e, null, w * 0.34, 0.77, -d * 0.28, 0.07, 0.14, 12);
    } else {
      // Parkline: pergola lounge, solar array, roof garden border and chimney stack.
      const px = -w * 0.18, pz = 0.06;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.addBox(batch, 0xa58a6b, null, px + sx * 0.5, 0.37, pz + sz * 0.3, 0.06, 0.54, 0.06);
      K.addBox(batch, 0xa58a6b, null, px, 0.65, pz - 0.3, 1.14, 0.055, 0.08);
      K.addBox(batch, 0xa58a6b, null, px, 0.65, pz + 0.3, 1.14, 0.055, 0.08);
      for (let i = -4; i <= 4; i++) K.addBox(batch, i % 2 ? 0xb79a78 : 0xa58a6b, null, px + i * 0.125, 0.69, pz, 0.055, 0.045, 0.78);
      // Lounge bench under the pergola
      K.addRoundedBox(batch, 0x9c8064, null, px, 0.19, pz, 0.7, 0.09, 0.3, 0.04, 0.012, 1);
      // Solar array: tilted photovoltaic panels in frames
      for (let i = 0; i < 3; i++) {
        const sx = w * 0.14 + i * 0.34, sz = -d * 0.12;
        K.addRoundedBox(batch, 0x35566e, null, sx, 0.285, sz, 0.3, 0.035, 0.56, 0.02, 0.008, 1);
        K.addBox(batch, 0xdfe3e4, null, sx, 0.255, sz, 0.33, 0.04, 0.6, 0, 0, 0);
        K.addBox(batch, 0x7e9c92, null, sx, 0.266, sz, 0.2, 0.045, 0.5);
        for (const lx of [-0.1, 0.1]) K.addBox(batch, 0xb9bfc2, null, sx, 0.19, sz + lx, 0.035, 0.12, 0.035);
      }
      // Roof planters with shrubs
      for (const sz of [d * 0.26, -d * 0.28]) {
        K.addRoundedBox(batch, 0xc5c1b4, null, w * 0.28, 0.22, sz, 0.5, 0.16, 0.22, 0.05, 0.015, 2);
        K.addSphere(batch, 0x86a988, null, w * 0.28, 0.34, sz, 0.15, 0.12, 0.12);
        K.addSphere(batch, 0xe7b574, null, w * 0.28 + 0.2, 0.3, sz, 0.06, 0.06, 0.06);
      }
      // Chimney stack
      K.addBox(batch, 0xa98174, null, w * 0.36, 0.29, -d * 0.34, 0.2, 0.44, 0.2);
      K.addBox(batch, trim, null, w * 0.36, 0.52, -d * 0.34, 0.26, 0.05, 0.26);
    }
    void deck; void roofCol;
    K.commitBatch(batch, mats.opaque, roof, "hero-roof-" + key, { castShadow: true, receiveShadow: true });
    return roof;
  }

  function createBuilding(key, p, parent) {
    const group = new THREE.Group();
    group.position.set(p.x, 0, p.z);
    parent.add(group);
    const mats = heroMaterials(p);
    group.userData.materials = mats;
    const floors = [];
    const data = { key, profile: p, group, floors, selectable: true, baseX: p.x, baseZ: p.z };
    createBase(group, p, mats);
    const roof = createRoof(group, p, key, mats);
    data.roof = roof;
    // Small rooftop beacon whose material is theme-aware and pulses gently.
    const beaconMat = K.registerThemeMaterial(new THREE.MeshBasicMaterial({ color: 0xf0ebd8, toneMapped: false }), 0xf0ebd8);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 9), beaconMat);
    beacon.castShadow = false; beacon.receiveShadow = false; beacon.name = "roof-beacon";
    group.add(beacon);
    data.roofMarker = beacon;
    const count = p.floors || 5;
    for (let i = 0; i < count; i++) floors.push(makeFloor(group, BASE_H + i * FH, p, i));
    roof.position.y = BASE_H + count * FH;
    beacon.position.set(0, BASE_H + count * FH + 0.17, -p.depth * 0.28);
    group.userData.buildingKey = key;
    group.traverse((o) => { if (o.isMesh) o.userData.buildingKey = key; });
    return data;
  }

  NS.CityHeroes = { createBuilding, makeFloor, FH, BASE_H, heroMaterials };
})(window.ShakeSafe = window.ShakeSafe || {});
