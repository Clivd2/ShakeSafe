/* ShakeSafe — ground plane, street grid, sidewalks, crosswalks, central plaza and pocket park. */
(function (NS) {
  "use strict";
  const K = NS.CityKit;
  const L = NS.CityLayout;

  const C = {
    earth: 0xb7c6b0,
    lawn: 0xa3bb98,
    parkLawn: 0x98b88d,
    road: 0x768083,
    roadSide: 0x6d777a,
    sidewalk: 0xd9d4c7,
    curb: 0xbdb8ab,
    plaza: 0xdfdcd1,
    plazaAlt: 0xcfccc0,
    line: 0xf1ecdf,
    yellow: 0xe3c56e,
    path: 0xe6e1d3,
    stone: 0xc7c2b5,
    plazaGreen: 0x9ab68f
  };

  function build(parent) {
    const group = new THREE.Group();
    group.name = "ground";
    parent.add(group);

    // Continuous earth base underneath everything.
    const baseGeo = new THREE.PlaneGeometry(L.HALF * 2 + 14, L.HALF * 2 + 14);
    const baseMat = K.registerThemeMaterial(new THREE.MeshStandardMaterial({ color: C.earth, roughness: 1 }), C.earth);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.rotation.x = -Math.PI / 2;
    baseMesh.position.y = -0.03;
    baseMesh.receiveShadow = true;
    baseMesh.name = "earth";
    group.add(baseMesh);

    const batch = K.createBatch(true);
    const B = (hex, x, y, z, w, h, d, ry, rx, rz) => K.addBox(batch, hex, null, x, y, z, w, h, d, ry || 0, rx || 0, rz || 0);

    /* ---------------- carriageways ---------------- */
    const segs = L.roadSegments();
    for (const s of segs) {
      const len = s.vertical ? s.z2 - s.z1 : s.x2 - s.x1;
      const y = s.vertical ? 0.024 : 0.021;
      if (s.vertical) B(C.road, s.x1, y, (s.z1 + s.z2) / 2, s.half * 2, 0.046, len);
      else B(C.road, (s.x1 + s.x2) / 2, y, s.z1, len, 0.046, s.half * 2);
    }

    /* ---------------- sidewalks: strips broken at every junction ---------------- */
    // Vertical roads: their sidewalks run along z and are split at each horizontal road.
    for (let i = 0; i < L.ROAD_X.length; i++) {
      const rx = L.ROAD_X[i], half = L.ROAD_W[i];
      const cuts = L.ROAD_Z.map((rz, j) => [rz - L.ROAD_W[j] - 0.45, rz + L.ROAD_W[j] + 0.45]);
      let z = -L.HALF;
      for (const [a, b] of cuts.concat([[L.HALF, L.HALF]])) {
        if (a > z + 0.2) {
          for (const side of [-1, 1]) {
            const sx = rx + side * (half + 0.5);
            B(C.sidewalk, sx, 0.055, (z + a) / 2, 1.05, 0.11, a - z);
            B(C.curb, rx + side * (half + 0.06), 0.05, (z + a) / 2, 0.16, 0.12, a - z);
          }
        }
        z = Math.max(z, b);
      }
    }
    // Horizontal roads: split at each vertical road.
    for (let j = 0; j < L.ROAD_Z.length; j++) {
      const rz = L.ROAD_Z[j], half = L.ROAD_W[j];
      const cuts = L.ROAD_X.map((rx, i) => [rx - L.ROAD_W[i] - 0.45, rx + L.ROAD_W[i] + 0.45]);
      let x = -L.HALF;
      for (const [a, b] of cuts.concat([[L.HALF, L.HALF]])) {
        if (a > x + 0.2) {
          for (const side of [-1, 1]) {
            const sz = rz + side * (half + 0.5);
            B(C.sidewalk, (x + a) / 2, 0.052, sz, a - x, 0.105, 1.05);
            B(C.curb, (x + a) / 2, 0.048, rz + side * (half + 0.06), a - x, 0.115, 0.16);
          }
        }
        x = Math.max(x, b);
      }
    }

    /* ---------------- lane markings + crosswalks ---------------- */
    const dashStep = 2.5, dashLen = 1.25;
    for (let i = 0; i < L.ROAD_X.length; i++) {
      const rx = L.ROAD_X[i];
      const roadHalf = L.ROAD_W[i];
      if (roadHalf < 2.6) continue;
      for (let z = -L.HALF + 1.5; z < L.HALF - 1; z += dashStep) {
        let blocked = false;
        for (let j = 0; j < L.ROAD_Z.length; j++) if (Math.abs(z - L.ROAD_Z[j]) < L.ROAD_W[j] + 3.4) { blocked = true; break; }
        if (blocked) continue;
        B(C.line, rx, 0.048, z, 0.1, 0.012, dashLen);
      }
    }
    for (let j = 0; j < L.ROAD_Z.length; j++) {
      const rz = L.ROAD_Z[j];
      const roadHalf = L.ROAD_W[j];
      if (roadHalf < 2.6) continue;
      for (let x = -L.HALF + 1.5; x < L.HALF - 1; x += dashStep) {
        let blocked = false;
        for (let i = 0; i < L.ROAD_X.length; i++) if (Math.abs(x - L.ROAD_X[i]) < L.ROAD_W[i] + 3.4) { blocked = true; break; }
        if (blocked) continue;
        B(C.line, x, 0.047, rz, dashLen, 0.012, 0.1);
      }
    }
    // Crosswalks at every junction.
    for (let i = 0; i < L.ROAD_X.length; i++) {
      for (let j = 0; j < L.ROAD_Z.length; j++) {
        const rx = L.ROAD_X[i], rz = L.ROAD_Z[j], hv = L.ROAD_W[i], hh = L.ROAD_W[j];
        const y = 0.051;
        // Crossing the vertical road (bars repeat across the road width)
        for (const dir of [-1, 1]) {
          const cz = rz + dir * (hh + 0.95);
          for (let x = rx - hv + 0.5; x <= rx + hv - 0.45; x += 0.58) B(C.line, x, y, cz, 0.3, 0.012, 1.25);
          // Stop lines on each approach
          B(C.line, rx, y, rz + dir * (hh + 1.95), hv * 2 - 0.3, 0.012, 0.24);
        }
        // Crossing the horizontal road
        for (const dir of [-1, 1]) {
          const cx = rx + dir * (hv + 0.95);
          for (let z = rz - hh + 0.5; z <= rz + hh - 0.45; z += 0.58) B(C.line, cx, y, z, 1.25, 0.012, 0.3);
          B(C.line, rx + dir * (hv + 1.95), y, rz, 0.24, 0.012, hh * 2 - 0.3);
        }
        // Junction centre patch
        B(C.roadSide, rx, 0.049, rz, hv * 2 - 0.1, 0.012, hh * 2 - 0.1);
        B(C.yellow, rx, 0.057, rz, 0.12, 0.012, 0.7);
        B(C.yellow, rx, 0.057, rz, 0.7, 0.012, 0.12);
      }
    }

    /* ---------------- central hero plaza ---------------- */
    const H = L.HERO;
    const pcx = (H.x0 + H.x1) / 2, pcz = (H.z0 + H.z1) / 2;
    const pw = H.x1 - H.x0, pd = H.z1 - H.z0;
    B(C.plaza, pcx, 0.024, pcz, pw, 0.048, pd);
    // Stepped border around the plaza
    B(C.plazaAlt, pcx, 0.03, H.z0 + 0.35, pw - 0.4, 0.06, 0.7);
    B(C.plazaAlt, pcx, 0.03, H.z1 - 0.35, pw - 0.4, 0.06, 0.7);
    B(C.plazaAlt, H.x0 + 0.35, 0.03, pcz, 0.7, 0.06, pd - 1.4);
    B(C.plazaAlt, H.x1 - 0.35, 0.03, pcz, 0.7, 0.06, pd - 1.4);
    // Paving grid: two long walkways and cross joints.
    B(C.path, pcx, 0.052, 6.05, pw - 1.8, 0.012, 1.15);
    B(C.path, pcx, 0.052, -6.05, pw - 1.8, 0.012, 1.15);
    for (let x = -13.5; x <= 13.51; x += 2.7) B(C.plazaAlt, x, 0.05, pcz, 0.09, 0.01, pd - 1.6);
    for (const z of [-2.5, 2.6]) B(C.plazaAlt, pcx, 0.05, z, pw - 1.6, 0.01, 0.09);
    // Lawn panels between and behind the three hero buildings.
    for (const lx of [-3.4, 3.45]) {
      K.addRoundedBox(batch, C.plazaGreen, null, lx, 0.07, 0.25, 2.25, 0.08, 7.1, 0.3, 0.02, 2);
      K.addRoundedBox(batch, C.lawn, null, lx, 0.085, 0.25, 1.85, 0.06, 6.6, 0.25, 0.015, 2);
    }
    for (const lx of [-10.9, 10.9]) {
      K.addRoundedBox(batch, C.plazaGreen, null, lx, 0.07, 0.15, 4.9, 0.08, 5.2, 0.4, 0.02, 2);
      K.addRoundedBox(batch, C.lawn, null, lx, 0.085, 0.15, 4.4, 0.06, 4.7, 0.35, 0.015, 2);
    }
    // Circular central feature in front of the hero row.
    const ringGeo = K.unitTorus(10, 40);
    for (const r of [0.95, 1.15]) {
      K.addPrim(batch, ringGeo, C.stone, null, 0, 0.065, 5.35, r, r * 0.25, r, 0, Math.PI / 2, 0);
    }
    K.addPrim(batch, ringGeo, 0x8fb7c4, null, 0, 0.075, 5.35, 0.62, 0.2, 0.62, 0, Math.PI / 2, 0);

    /* ---------------- pocket park ---------------- */
    const P = L.PARK;
    const parkW = P.x1 - P.x0, parkD = P.z1 - P.z0;
    K.addRoundedBox(batch, 0xc9c4b5, null, (P.x0 + P.x1) / 2, 0.04, (P.z0 + P.z1) / 2, parkW + 0.5, 0.08, parkD + 0.5, 0.35, 0.02, 2);
    K.addRoundedBox(batch, C.parkLawn, null, (P.x0 + P.x1) / 2, 0.07, (P.z0 + P.z1) / 2, parkW - 0.5, 0.06, parkD - 0.5, 0.3, 0.015, 2);
    // Winding footpaths around the pond (four rounded arms).
    B(C.path, P.cx, 0.11, P.z0 + 2.2, 3.0, 0.06, 4.4);
    B(C.path, P.cx, 0.11, P.z1 - 2.2, 3.0, 0.06, 4.4);
    B(C.path, P.x0 + 2.2, 0.11, P.cz, 4.4, 0.06, 2.6);
    B(C.path, P.x1 - 2.2, 0.11, P.cz, 4.4, 0.06, 2.6);
    // An elliptical promenade ring around the pond.
    const promGeo = K.cache("prom", () => {
      const g = new THREE.RingGeometry(0.62, 0.8, 56, 1).toNonIndexed();
      g.rotateX(-Math.PI / 2);
      return g;
    });
    // The promenade is stretched into an ellipse that surrounds the pond.
    K.addPrim(batch, promGeo, C.path, null, L.POND.x, 0.108, L.POND.z, L.POND.rx * 1.62, 1, L.POND.rz * 1.62, 0, 0, 0);
    // Clipped hedges in the park corners
    for (const [hx, hz] of [[P.x0 + 1.3, P.z0 + 1.3], [P.x1 - 1.3, P.z0 + 1.3], [P.x0 + 1.3, P.z1 - 1.3], [P.x1 - 1.3, P.z1 - 1.3]]) {
      K.addRoundedBox(batch, 0x7fa184, null, hx, 0.2, hz, 1.6, 0.34, 0.44, 0.16, 0.02, 2);
    }

    /* ---------------- extra green strips along secondary streets ---------------- */
    const strips = [
      [-32, 24.5, 13.5, 1.3], [-31.5, -25, 12.5, 1.2], [31.8, -24.5, 14.0, 1.3],
      [-31.5, 50.5, 15.0, 1.4], [31.8, 50.5, 15.0, 1.4], [50.5, 24.5, 9.0, 1.2], [-50.5, 24.5, 9.0, 1.2]
    ];
    for (const [sx, sz, sw, sd] of strips) {
      K.addRoundedBox(batch, C.plazaGreen, null, sx, 0.055, sz, sw, 0.07, sd, 0.3, 0.02, 2);
      K.addRoundedBox(batch, C.lawn, null, sx, 0.075, sz, sw - 0.5, 0.055, sd - 0.4, 0.25, 0.015, 2);
    }

    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.0 });
    const mesh = K.commitBatch(batch, mat, group, "ground-batches", { castShadow: false, receiveShadow: true });

    /* ---------------- pond water (separate, softly animated) ---------------- */
    const waterGeo = K.cache("pond", () => {
      const g = new THREE.CircleGeometry(1, 56).toNonIndexed();
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const waterMat = K.registerThemeMaterial(new THREE.MeshStandardMaterial({
      color: 0x79b4c6, roughness: 0.12, metalness: 0.08, transparent: true, opacity: 0.92
    }), 0x79b4c6);
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.scale.set(L.POND.rx, 1, L.POND.rz);
    water.position.set(L.POND.x, 0.11, L.POND.z);
    water.receiveShadow = true;
    water.name = "pond-water";
    group.add(water);
    // Stone rim ring (elliptical)
    const rimGeo = K.cache("rim", () => {
      const g = new THREE.RingGeometry(1.0, 1.14, 56, 1).toNonIndexed();
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const rimMat = new THREE.MeshStandardMaterial({ color: C.stone, roughness: 0.9 });
    K.registerThemeMaterial(rimMat, C.stone);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.scale.set(L.POND.rx, 1, L.POND.rz);
    rim.position.set(L.POND.x, 0.115, L.POND.z);
    rim.receiveShadow = true;
    group.add(rim);
    // Lily pads: small flat discs drifting on the pond
    const padMat = K.registerThemeMaterial(new THREE.MeshStandardMaterial({ color: 0x86a986, roughness: 0.8 }), 0x86a986);
    const pads = [];
    const padSeeds = [[-1.6, -0.9, 0.42], [0.6, 1.15, 0.34], [1.9, -0.7, 0.3], [-0.3, -1.35, 0.26], [2.5, 0.7, 0.22], [-2.3, 0.5, 0.3]];
    for (const [dx, dz, r] of padSeeds) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.025, 16), padMat);
      pad.position.set(L.POND.x + dx, 0.135, L.POND.z + dz);
      pad.receiveShadow = true;
      pad.userData.basePos = pad.position.clone();
      pad.userData.phase = dx * 2.3 + dz;
      group.add(pad);
      pads.push(pad);
    }

    return { group, mesh, water, pads, triangles: (batch.pos.length / 9) | 0 };
  }

  NS.CityGround = { build, COLOURS: C };
})(window.ShakeSafe = window.ShakeSafe || {});
