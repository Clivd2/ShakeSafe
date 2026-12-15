/* ShakeSafe — high-poly instanced vegetation: broadleaf trees, conifers, shrubs and flowers. */
(function (NS) {
  "use strict";
  const K = NS.CityKit;
  const L = NS.CityLayout;

  const TRUNKS = [0x8a765d, 0x816b54, 0x947f66, 0x7a6852];
  const GREENS = [0x7fa284, 0x8fae8a, 0x6f967c, 0x9bb891, 0x86a98a, 0xa0bc93, 0x779c80, 0x8bab89];
  const LIGHT_GREENS = [0xa4c195, 0xb0ca9e, 0x99bb90, 0xb7cfa3, 0xa9c59a];
  const PINES = [0x5f8470, 0x6c917c, 0x789b84, 0x64897a, 0x70967f];
  const BUSHES = [0x7fa184, 0x8dab8a, 0x74977c, 0x96b18c];
  const BLOOMS = [0xe7a9a0, 0xe6b978, 0xd99c9c, 0xefd189, 0xc7a5d6, 0xf1c9a8];

  const HERO_RECTS = [
    { x0: -8.75, x1: -5.25, z0: -0.6, z1: 2.6 },
    { x0: -1.5, x1: 1.5, z0: -4.75, z1: -1.7 },
    { x0: 5.15, x1: 8.85, z0: 0.0, z1: 3.25 }
  ];

  function heroOverlap(x, z, m) {
    for (const r of HERO_RECTS) if (x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m) return true;
    return false;
  }

  function parkBlocked(x, z, r) {
    const P = L.PARK, POND = L.POND;
    const dx = (x - POND.x) / (POND.rx + r), dz = (z - POND.z) / (POND.rz + r);
    const rho = Math.sqrt(dx * dx + dz * dz);
    if (rho < 1.0) return true;
    // promenade ring + footpath arms keep-out
    const rhoRing = Math.sqrt(Math.pow((x - POND.x) / (POND.rx * 1.62), 2) + Math.pow((z - POND.z) / (POND.rz * 1.62), 2));
    if (rhoRing > 0.58 && rhoRing < 0.86) return true;
    if (Math.abs(x - P.cx) < 1.65 + r && (z < P.z0 + 4.5 || z > P.z1 - 4.5)) return true;
    if (Math.abs(z - P.cz) < 1.45 + r && (x < P.x0 + 4.5 || x > P.x1 - 4.5)) return true;
    return false;
  }

  function build(parent, opts) {
    const o = opts || {};
    const rng = L.makeRng(o.seed || 910247);
    const specs = o.specs || [];
    const placed = [];

    const trunks = [];      // static instances
    const bushes = [];      // static-ish instances
    const flowers = [];
    const blobs = [];       // swaying broadleaf foliage entries {tree: Matrix4(base), local: Matrix4, phase, amp, hex}
    const cones = [];       // swaying conifer tiers (cone geometry)

    function clearOfBuildings(x, z, r) {
      if (x * x + z * z > (L.HALF - 1.2) * (L.HALF - 1.2)) return false;
      if (L.inPond(x, z, r + 0.4)) return false;
      if (heroOverlap(x, z, r + 0.25)) return false;
      for (const s of specs) {
        const dx = x - s.x, dz = z - s.z, need = s.radius * 0.84 + r + 0.1;
        if (dx * dx + dz * dz < need * need) return false;
      }
      return true;
    }

    function clearOfOthers(x, z, r, gap) {
      for (const p of placed) {
        const dx = x - p.x, dz = z - p.z, need = p.r + r + (gap === undefined ? 0.45 : gap);
        if (dx * dx + dz * dz < need * need) return false;
      }
      return true;
    }

    function addBroadleaf(x, z, scale, baseY) {
      const s = scale || 1, y = baseY === undefined ? 0.05 : baseY;
      const r = 0.46 * s;
      placed.push({ x, z, r, kind: "tree" });
      const trunkH = (0.92 + rng() * 0.22) * s;
      const tr = (0.085 + rng() * 0.025) * s;
      trunks.push({
        matrix: K.makeMatrix(null, x, y + trunkH / 2 - 0.04, z, tr, trunkH + 0.08, tr, rng() * 6.28, 0, 0),
        hex: rng.pick(TRUNKS)
      });
      const tree = K.makeMatrix(null, x, y, z, 1, 1, 1, rng() * 6.28, 0, 0);
      const g1 = rng.pick(GREENS), g2 = rng.pick(LIGHT_GREENS);
      const parts = [
        [0, trunkH + 0.4 * s, 0, 0.56 * s, 0.52 * s, 0.56 * s, g2],
        [0.3 * s, trunkH + 0.25 * s, 0.13 * s, 0.4 * s, 0.36 * s, 0.4 * s, g1],
        [-0.29 * s, trunkH + 0.28 * s, -0.12 * s, 0.42 * s, 0.37 * s, 0.42 * s, g1],
        [0.05 * s, trunkH + 0.67 * s, -0.04 * s, 0.36 * s, 0.34 * s, 0.36 * s, g2],
        [-0.08 * s, trunkH + 0.34 * s, 0.3 * s, 0.32 * s, 0.3 * s, 0.32 * s, g1]
      ];
      const phase = rng() * 6.28;
      for (const [bx, by, bz, sx, sy, sz, hex] of parts) {
        blobs.push({ tree, local: K.makeMatrix(null, bx, by, bz, sx, sy, sz, 0, 0, 0), phase: phase + bx * 2.2, amp: 0.032, hex });
      }
    }

    function addConifer(x, z, scale, baseY) {
      const s = scale || 1, y = baseY === undefined ? 0.05 : baseY;
      const r = 0.36 * s;
      placed.push({ x, z, r, kind: "pine" });
      const trunkH = 0.5 * s;
      trunks.push({ matrix: K.makeMatrix(null, x, y + trunkH / 2, z, 0.075 * s, trunkH, 0.075 * s, rng() * 6.28, 0, 0), hex: rng.pick(TRUNKS) });
      const tree = K.makeMatrix(null, x, y, z, 1, 1, 1, rng() * 6.28, 0, 0);
      const phase = rng() * 6.28, g1 = rng.pick(PINES), g2 = rng.pick(PINES);
      const tiers = [
        [0, trunkH + 0.34 * s, 0.62 * s, 0.72 * s, g2],
        [0, trunkH + 0.82 * s, 0.5 * s, 0.66 * s, g1],
        [0, trunkH + 1.26 * s, 0.36 * s, 0.58 * s, g2],
        [0, trunkH + 1.63 * s, 0.2 * s, 0.42 * s, g1]
      ];
      for (const [bx, by, rad, h, hex] of tiers) {
        cones.push({ tree, local: K.makeMatrix(null, bx, by, 0, rad, h, rad, 0, 0, 0), phase: phase + by, amp: 0.018, hex });
      }
    }

    function addBush(x, z, scale, baseY, bloom) {
      const s = scale || 0.8, y = baseY === undefined ? 0.06 : baseY;
      const hex = rng.pick(BUSHES);
      bushes.push({ matrix: K.makeMatrix(null, x, y + 0.2 * s, z, 0.4 * s, 0.3 * s, 0.4 * s, rng() * 6.28, 0, 0), hex });
      bushes.push({ matrix: K.makeMatrix(null, x + 0.24 * s, y + 0.16 * s, z + 0.1 * s, 0.28 * s, 0.22 * s, 0.28 * s, rng() * 6.28, 0, 0), hex: rng.pick(BUSHES) });
      if (bloom) {
        for (let i = 0; i < 4; i++) {
          flowers.push({
            matrix: K.makeMatrix(null, x + (rng() - 0.5) * 0.65 * s, y + 0.38 * s + rng() * 0.08, z + (rng() - 0.5) * 0.5 * s, 0.075, 0.06, 0.075, 0, 0, 0),
            hex: rng.pick(BLOOMS)
          });
        }
      }
    }

    /* 1 — hand-placed plaza trees between the three hero buildings and the promenade */
    const plazaTrees = [
      [-13.3, 5.7, 1.0], [-10.5, 5.8, 0.9], [-4.9, 5.75, 0.92], [4.4, 5.8, 0.95], [10.4, 5.75, 0.9], [13.3, 5.7, 1.0],
      [-13.3, -5.75, 0.95], [-9.4, -5.8, 0.88], [-4.3, -5.8, 0.92], [4.2, -5.8, 0.9], [9.6, -5.75, 0.88], [13.3, -5.8, 0.98],
      [-3.4, 2.5, 0.82], [-3.4, -0.8, 0.78], [3.45, 2.65, 0.82], [3.45, -0.7, 0.78],
      [-11.2, 1.9, 0.86], [-11.2, -1.8, 0.82], [11.2, 1.8, 0.88], [11.2, -1.7, 0.82],
      [-7.2, 4.75, 0.72], [7.0, 4.9, 0.74], [0, 1.5, 0.7]
    ];
    for (const [x, z, s] of plazaTrees) addBroadleaf(x, z, s, 0.07);

    /* 2 — street trees along every avenue, skipping junctions and buildings */
    function streetTree(x, z) {
      if (!clearOfBuildings(x, z, 0.38)) return;
      if (!clearOfOthers(x, z, 0.42, 0.75)) return;
      addBroadleaf(x, z, 0.72 + rng() * 0.28);
    }
    for (let i = 0; i < L.ROAD_X.length; i++) {
      const rx = L.ROAD_X[i], half = L.ROAD_W[i];
      for (const side of [-1, 1]) {
        const x = rx + side * (half + 1.72);
        for (let z = -L.HALF + 3.2; z < L.HALF - 3; z += 4.9) {
          let nearCross = false;
          for (let j = 0; j < L.ROAD_Z.length; j++) if (Math.abs(z - L.ROAD_Z[j]) < L.ROAD_W[j] + 2.6) { nearCross = true; break; }
          if (nearCross || Math.abs(x) < 16.8 && Math.abs(z) < 8.0) continue;
          if (L.inPark(x, z, 0.5)) continue;
          const jz = z + (rng() - 0.5) * 1.1;
          if (rng.chance(0.82)) streetTree(x, jz);
        }
      }
    }
    for (let j = 0; j < L.ROAD_Z.length; j++) {
      const rz = L.ROAD_Z[j], half = L.ROAD_W[j];
      for (const side of [-1, 1]) {
        const z = rz + side * (half + 1.72);
        for (let x = -L.HALF + 3.2; x < L.HALF - 3; x += 4.9) {
          let nearCross = false;
          for (let i = 0; i < L.ROAD_X.length; i++) if (Math.abs(x - L.ROAD_X[i]) < L.ROAD_W[i] + 2.6) { nearCross = true; break; }
          if (nearCross || Math.abs(x) < 16.8 && Math.abs(z) < 8.0) continue;
          if (L.inPark(x, z, 0.5)) continue;
          const jx = x + (rng() - 0.5) * 1.1;
          if (rng.chance(0.82)) streetTree(jx, z);
        }
      }
    }

    /* 3 — pocket park: dense grove around the pond */
    const P = L.PARK;
    for (let attempt = 0; attempt < 900 && placed.length < 500; attempt++) {
      const x = rng.range(P.x0 + 1.0, P.x1 - 1.0), z = rng.range(P.z0 + 1.0, P.z1 - 1.0);
      const isPine = rng.chance(0.3);
      const s = 0.82 + rng() * 0.42, r = (isPine ? 0.36 : 0.46) * s;
      if (parkBlocked(x, z, r + 0.25)) continue;
      if (!clearOfOthers(x, z, r, 0.55)) continue;
      // Keep the park count bounded
      let inParkCount = 0;
      for (const p of placed) if (L.inPark(p.x, p.z, 0)) inParkCount++;
      if (inParkCount >= 62) break;
      if (isPine) addConifer(x, z, s, 0.09);
      else addBroadleaf(x, z, s, 0.09);
    }

    /* 4 — leftover green pockets between buildings */
    let extra = 0;
    for (let attempt = 0; attempt < 1400 && extra < 34; attempt++) {
      const x = rng.range(-L.HALF + 2.5, L.HALF - 2.5), z = rng.range(-L.HALF + 2.5, L.HALF - 2.5);
      if (L.onRoad(x, z, 1.7)) continue;
      if (L.inHero(x, z, 0.9) || L.inPark(x, z, 0.6)) continue;
      if (!clearOfBuildings(x, z, 0.45)) continue;
      if (!clearOfOthers(x, z, 0.45, 0.9)) continue;
      if (rng.chance(0.22)) addConifer(x, z, 0.8 + rng() * 0.3, 0.06);
      else addBroadleaf(x, z, 0.78 + rng() * 0.3, 0.06);
      extra++;
    }

    /* 5 — foundation shrubs + flowers around hero buildings, plaza and pond */
    const shrubSpots = [
      [-5.6, 4.9], [-8.5, 4.9], [-4.4, 4.95], [5.3, 4.95], [8.7, 4.95], [4.0, 4.9],
      [-5.4, -3.9], [-8.6, -1.2], [-1.8, -5.15], [1.85, -5.15], [5.2, -1.4], [8.9, 3.5],
      [-14.6, 3.2], [-14.6, -3.0], [14.6, 3.2], [14.6, -3.0],
      [-12.9, 0.4], [12.9, 0.5], [-3.35, 4.0], [3.45, -2.9], [-9.8, 3.7], [9.9, 3.8]
    ];
    shrubSpots.forEach(([x, z], i) => addBush(x, z, 0.72 + (i % 3) * 0.1, 0.07, i % 2 === 0));
    // Pond-side shrubs + park entrance planters
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2 + rng() * 0.14;
      const x = L.POND.x + Math.cos(a) * (L.POND.rx * 1.46 + rng() * 0.3);
      const z = L.POND.z + Math.sin(a) * (L.POND.rz * 1.46 + rng() * 0.3);
      if (k % 3 === 0) addBush(x, z, 0.62 + rng() * 0.2, 0.1, true);
      else if (k % 3 === 1 && parkBlocked(x, z, -0.1) === false) addBush(x, z, 0.58 + rng() * 0.22, 0.1, false);
    }
    for (const [px, pz] of [[P.x0 + 0.8, P.cz - 2.2], [P.x0 + 0.8, P.cz + 2.2], [P.x1 - 0.8, P.cz - 2.2], [P.x1 - 0.8, P.cz + 2.2], [P.cx - 2.0, P.z0 + 0.9], [P.cx + 2.0, P.z1 - 0.9]]) {
      addBush(px, pz, 0.9, 0.1, true);
    }

    /* ---------------- instanced meshes ---------------- */
    const foliageGeo = new THREE.SphereGeometry(1, 14, 10);
    const coneGeo = new THREE.ConeGeometry(1, 1, 14, 1);
    const trunkGeo = new THREE.CylinderGeometry(0.72, 1, 1, 10, 1);
    const bushGeo = new THREE.SphereGeometry(1, 10, 8);
    const flowerGeo = new THREE.SphereGeometry(1, 8, 6);

    function instanced(entries, geo, name, sway, shadow) {
      if (!entries.length) return null;
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.0 });
      const mesh = new THREE.InstancedMesh(geo, mat, entries.length);
      mesh.name = name;
      mesh.castShadow = shadow !== false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      const hexes = new Uint32Array(entries.length);
      const init = new THREE.Matrix4();
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (e.matrix) init.copy(e.matrix);
        else init.multiplyMatrices(e.tree, e.local);
        mesh.setMatrixAt(i, init);
        hexes[i] = e.hex;
        mesh.setColorAt(i, K.dayColor(e.hex));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (sway) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      K.registerInstanceTheme(mesh, hexes);
      parent.add(mesh);
      return mesh;
    }

    const trunkMesh = instanced(trunks, trunkGeo, "tree-trunks", false, true);
    const leafMesh = instanced(blobs, foliageGeo, "tree-foliage", true, true);
    const coneMesh = instanced(cones, coneGeo, "conifer-tiers", true, true);
    const bushMesh = instanced(bushes, bushGeo, "shrubs", false, false);
    const flowerMesh = instanced(flowers, flowerGeo, "flowers", false, false);

    /* ---------------- per-frame wind sway (instance matrices) ---------------- */
    const tmpA = new THREE.Matrix4(), tmpB = new THREE.Matrix4(), tmpC = new THREE.Matrix4();
    const euler = new THREE.Euler();
    let lastSway = -1;
    function swayMesh(mesh, list, time, gust) {
      if (!mesh) return;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const a = Math.sin(time * 1.15 + b.phase) * b.amp * gust;
        const a2 = Math.cos(time * 0.83 + b.phase * 1.3) * b.amp * 0.6 * gust;
        euler.set(a2, 0, a, "YXZ");
        tmpA.makeRotationFromEuler(euler);
        tmpB.multiplyMatrices(tmpA, b.local);
        tmpC.multiplyMatrices(b.tree, tmpB);
        mesh.setMatrixAt(i, tmpC);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    function update(time) {
      if (!leafMesh && !coneMesh) return;
      if (time - lastSway < 0.033 && lastSway >= 0) return;
      lastSway = time;
      const gust = 1 + 0.25 * Math.sin(time * 0.37);
      swayMesh(leafMesh, blobs, time, gust);
      swayMesh(coneMesh, cones, time, gust * 0.8);
    }

    let tris = 0;
    if (trunkMesh) tris += (trunkGeo.index.count / 3) * trunks.length;
    if (leafMesh) tris += (foliageGeo.index.count / 3) * blobs.length;
    if (coneMesh) tris += (coneGeo.index.count / 3) * cones.length;
    if (bushMesh) tris += (bushGeo.index.count / 3) * bushes.length;
    if (flowerMesh) tris += (flowerGeo.index.count / 3) * flowers.length;
    update(0);

    return {
      placed, blobs, cones, trunks, bushes, flowers,
      meshes: { trunks: trunkMesh, foliage: leafMesh, conifers: coneMesh, bushes: bushMesh, flowers: flowerMesh },
      trees: placed.filter((p) => p.kind === "tree").length,
      conifers: placed.filter((p) => p.kind === "pine").length,
      bushes: bushes.length, flowers: flowers.length,
      triangles: tris | 0, update
    };
  }

  NS.CityVegetation = { build };
})(window.ShakeSafe = window.ShakeSafe || {});
