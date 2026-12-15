/* ShakeSafe — fills the city blocks with a dense, merged, theme-aware skyline. */
(function (NS) {
  "use strict";
  const K = NS.CityKit;
  const L = NS.CityLayout;
  const A = NS.CityArchitecture;

  const WALL_TINTS = [0xd9d3c4, 0xe4dfd0, 0xccd2c9, 0xbac5b4, 0xc9ac95, 0xbb8d78, 0x9fabb0, 0xece9df, 0xadbec7, 0xd6b8a9, 0xc7c0ae, 0xdcd5c8, 0xd2c7ba, 0xe8e2d3, 0xbcc4bb, 0xcfd8d6];
  const BRICK_TINTS = [0xc69882, 0xb98672, 0xd2b19b, 0xc4a28d, 0xd9c6b2, 0xb9a08e, 0xcf9a86, 0xa98574];
  const BAND_TINTS = [0xc9c3b4, 0xbfb9aa, 0xd6d0c2, 0xb7b3a6, 0xa9a79c, 0xdcd3c0];
  const ACCENTS = [0x7fa98f, 0xd9a066, 0x86b6c4, 0xc98d7a, 0x9d8fbf, 0xe0be72, 0x6fa6a0, 0xd48b7a];
  const BASE_COLS = [0xbfc2b7, 0xb4b8ad, 0xc8c9bd, 0xc2bdb2, 0xaeb3ab];
  const GLASS_BODIES = [0x6f8d96, 0x7c99a2, 0x8aa3a8, 0x9db3b4, 0x678892, 0x88a2ab, 0x94a9ae];

  const STYLE_FLOOR_H = 0.84;

  function chooseSpec(rng, id, x, z) {
    const r = Math.hypot(x, z);
    let floors, style, w, d;
    if (r < 30) {
      floors = rng.int(2, 5);
      style = rng.chance(0.42) ? "townhouse" : rng.chance(0.78) ? "apartment" : "office";
    } else if (r < 45) {
      floors = rng.int(4, 9);
      const p = rng();
      style = p < 0.44 ? "apartment" : p < 0.68 ? "office" : p < 0.88 ? "tower" : "townhouse";
    } else {
      floors = rng.int(7, 15);
      if (rng.chance(0.16)) floors += rng.int(3, 7);
      const p = rng();
      style = p < 0.3 ? "apartment" : p < 0.56 ? "office" : p < 0.93 ? "tower" : "townhouse";
    }
    if (style === "townhouse") {
      floors = Math.min(floors, 4);
      w = rng.range(1.9, 2.75);
      d = rng.range(2.7, 3.7);
    } else if (style === "tower") {
      floors = Math.max(6, floors);
      w = rng.range(2.5, 3.5);
      d = rng.range(2.5, 3.5);
    } else if (style === "office") {
      w = rng.range(4.1, 6.1);
      d = rng.range(2.8, 3.9);
    } else {
      w = rng.range(2.9, 4.4);
      d = rng.range(2.7, 3.8);
    }
    const brick = style === "townhouse";
    const spec = {
      id, x, z, style, floors, w, d,
      fh: style === "townhouse" ? 0.86 : STYLE_FLOOR_H,
      rot: (rng() < 0.5 ? 0 : Math.PI / 2) + rng.range(-0.16, 0.16)
    };
    spec.height = 0.2 + floors * spec.fh + (style === "townhouse" ? 0.85 : style === "tower" ? 1.8 : 0.75);
    spec.radius = 0.5 * Math.hypot(w + 0.7, d + 0.7) + 0.15;
    spec.wall = brick ? rng.pick(BRICK_TINTS) : rng.pick(WALL_TINTS);
    spec.band = rng.pick(BAND_TINTS);
    spec.trim = rng.pick(A.TRIM_COLOURS);
    spec.roof = rng.pick(A.ROOF_COLOURS);
    spec.accent = rng.pick(ACCENTS);
    spec.baseCol = rng.pick(BASE_COLS);
    spec.glassBody = rng.pick(GLASS_BODIES);
    spec.litBias = style === "townhouse" ? rng.range(0.35, 0.65) : rng.range(0.28, 0.58);
    return spec;
  }

  /**
   * Seeded generation of building lots: rejects carriageways, the central
   * hero block, the park, and overlaps with already placed buildings.
   */
  function generateSpecs(rng, target) {
    const specs = [];
    const want = target || 92;
    for (let attempt = 0; attempt < 14000 && specs.length < want; attempt++) {
      const x = rng.range(-L.HALF + 2.4, L.HALF - 2.4);
      const z = rng.range(-L.HALF + 2.4, L.HALF - 2.4);
      const probe = chooseSpec(rng, specs.length, x, z);
      // Keep the hero block, park and the edges of the world free.
      if (L.inHero(x, z, 1.1 + probe.radius)) continue;
      if (L.inPark(x, z, 0.55 + probe.radius)) continue;
      if (L.onRoad(x, z, 0.45 + probe.radius)) continue;
      // Buildings right next to the hero block's bounding roads stay modest.
      const r = Math.hypot(x, z);
      if (r < 27 && probe.height > 6.4) continue;
      let ok = true;
      for (const s of specs) {
        const gap = s.style === "townhouse" && probe.style === "townhouse" ? 0.12 : 0.55;
        const dx = x - s.x, dz = z - s.z;
        const need = s.radius + probe.radius + gap;
        if (dx * dx + dz * dz < need * need) { ok = false; break; }
      }
      if (!ok) continue;
      specs.push(probe);
    }
    return specs;
  }

  function commitGlow(g, parent, name) {
    if (!g.pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(g.pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(g.nor, 3));
    const day = new Float32Array(g.day);
    const night = new Float32Array(g.night);
    geo.setAttribute("color", new THREE.BufferAttribute(day.slice(), 3));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name || "bg-windows";
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    K.registerDualVertexTheme(mesh, day, night);
    if (parent) parent.add(mesh);
    return mesh;
  }

  function build(parent, opts) {
    const o = opts || {};
    const rng = L.makeRng(o.seed || 20260714);
    const specs = generateSpecs(rng, o.count || 92);
    const batch = K.createBatch(true);
    const glow = A.createGlowBatch();
    const STYLES = { apartment: A.styleApartment, tower: A.styleTower, office: A.styleOffice, townhouse: A.styleTownhouse };
    for (const spec of specs) {
      const base = K.makeMatrix(null, spec.x, 0, spec.z, 1, 1, 1, spec.rot, 0, 0);
      const H = 0.2 + spec.floors * spec.fh;
      const ctx = {
        batch, glow, base, rng,
        w: spec.w, d: spec.d, floors: spec.floors, fh: spec.fh, H,
        trim: spec.trim, roof: spec.roof, accent: spec.accent, wall: spec.wall,
        band: spec.band, baseCol: spec.baseCol, glassBody: spec.glassBody,
        litBias: spec.litBias, id: spec.id
      };
      STYLES[spec.style](ctx);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.02 });
    const mesh = K.commitBatch(batch, mat, parent, "bg-skyline", { castShadow: true, receiveShadow: true });
    const glowMesh = commitGlow(glow, parent, "bg-windows");
    let tris = (batch.pos.length / 9) | 0;
    if (glowMesh) tris += (glow.pos.length / 9) | 0;
    return { specs, mesh, glowMesh, count: specs.length, triangles: tris, batch };
  }

  NS.CitySkyline = { build, generateSpecs, commitGlow };
})(window.ShakeSafe = window.ShakeSafe || {});
