/* ShakeSafe — street props, moving traffic, drifting clouds, night stars and moon. */
(function (NS) {
  "use strict";
  const K = NS.CityKit;
  const L = NS.CityLayout;

  const BODY_COLOURS = [0xd98c7a, 0x7fa9c4, 0xf0e7d5, 0x8fae8a, 0xe4b56f, 0xb4a8c9, 0x8e9aa4, 0xd7d2c5, 0x6f93a8, 0xc97f6f, 0x9fbfb0];
  const GLASS = 0x38556b;
  const TYRE = 0x2c3034;
  const POLE = 0x4f5b61;
  const LENS = 0xf3e8c6;

  function build(scene, parent, opts) {
    const o = opts || {};
    const rng = L.makeRng(o.seed || 551903);
    const specs = o.specs || [];
    const trees = o.trees || [];
    const group = new THREE.Group();
    group.name = "street-props";
    parent.add(group);

    /* ============================================================
       Street lamps (instanced bases, poles, arms and glowing lenses)
       ============================================================ */
    const lamps = [];
    function addLamp(x, z, ry, baseY) {
      for (const s of specs) {
        const dx = x - s.x, dz = z - s.z, need = s.radius * 0.86 + 0.28;
        if (dx * dx + dz * dz < need * need) return;
      }
      for (const t of trees) {
        const dx = x - t.x, dz = z - t.z;
        if (dx * dx + dz * dz < 0.34 * 0.34) return;
      }
      lamps.push({ x, z, ry, baseY: baseY === undefined ? 0.06 : baseY });
    }
    // Plaza lamps line the two main promenades.
    [[-11.9, 5.4, Math.PI], [-2.35, 5.4, Math.PI], [2.35, 5.4, Math.PI], [11.9, 5.4, Math.PI],
     [-11.9, -5.45, 0], [-2.35, -5.45, 0], [2.35, -5.45, 0], [11.9, -5.45, 0]].forEach(([x, z, ry]) => addLamp(x, z, ry, 0.07));
    // Park path lamps around the pond promenade.
    const P = L.PARK;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.35;
      addLamp(L.POND.x + Math.cos(a) * L.POND.rx * 1.5, L.POND.z + Math.sin(a) * L.POND.rz * 1.5, a + Math.PI / 2, 0.11);
    }
    addLamp(P.cx - 1.9, P.z0 + 3.2, 0.4, 0.11); addLamp(P.cx + 1.9, P.z0 + 3.2, -0.4, 0.11);
    addLamp(P.cx - 1.9, P.z1 - 3.2, 0.4, 0.11); addLamp(P.cx + 1.9, P.z1 - 3.2, -0.4, 0.11);
    // Avenue lamps on alternating intersection corners.
    for (let i = 0; i < L.ROAD_X.length; i++) {
      for (let j = 0; j < L.ROAD_Z.length; j++) {
        const rx = L.ROAD_X[i], rz = L.ROAD_Z[j], hv = L.ROAD_W[i], hh = L.ROAD_W[j];
        const corners = [[1, 1], [-1, -1], [1, -1], [-1, 1]];
        for (let c = 0; c < 2; c++) {
          const [sx, sz] = corners[(c + ((i + j) % 2) * 2) % 4];
          const x = rx + sx * (hv + 1.15), z = rz + sz * (hh + 1.15);
          // Aim the lamp arm toward the carriageway.
          const ry = Math.atan2(-sx, -sz);
          addLamp(x, z, ry, 0.105);
        }
      }
    }

    function makeInstanced(entries, geo, name, material, opts2) {
      const m = new THREE.InstancedMesh(geo, material, entries.length);
      m.name = name;
      m.frustumCulled = false;
      const cfg = opts2 || {};
      m.castShadow = cfg.castShadow !== false;
      m.receiveShadow = !!cfg.receiveShadow;
      if (cfg.dynamic) m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const hexes = new Uint32Array(entries.length);
      for (let i = 0; i < entries.length; i++) {
        m.setMatrixAt(i, entries[i].matrix);
        hexes[i] = entries[i].hex;
        m.setColorAt(i, K.dayColor(entries[i].hex));
      }
      m.instanceMatrix.needsUpdate = true;
      K.registerInstanceTheme(m, hexes);
      group.add(m);
      return m;
    }

    const whiteStd = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.25 });
    const metalStd = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.4 });

    const baseEntries = [], poleEntries = [], armEntries = [], headEntries = [], lensEntries = [];
    const lampBaseGeo = new THREE.CylinderGeometry(0.7, 1, 1, 12, 1);
    const poleGeo = new THREE.CylinderGeometry(0.62, 1, 1, 12, 2);
    const armGeo = K.cache("lamparm", () => new THREE.BoxGeometry(1, 1, 1));
    const headGeo = K.cache("lamphead", () => new THREE.CylinderGeometry(0.55, 1, 1, 12, 1));
    const lensGeo = new THREE.SphereGeometry(1, 12, 8);
    for (const l of lamps) {
      const base = K.makeMatrix(null, l.x, l.baseY, l.z, 1, 1, 1, l.ry, 0, 0);
      baseEntries.push({ matrix: K.makeMatrix(base, 0, 0.09, 0, 0.17, 0.18, 0.17), hex: POLE });
      poleEntries.push({ matrix: K.makeMatrix(base, 0, 1.18, 0, 0.055, 2.25, 0.055), hex: POLE });
      // Curved-style arm: a horizontal bar reaching forward from the top of the pole.
      armEntries.push({ matrix: K.makeMatrix(base, 0, 2.31, 0.28, 0.075, 0.075, 0.62), hex: POLE });
      armEntries.push({ matrix: K.makeMatrix(base, 0, 2.22, 0.05, 0.09, 0.2, 0.09), hex: POLE });
      // Hanging lantern head + underside lens
      headEntries.push({ matrix: K.makeMatrix(base, 0, 2.24, 0.54, 0.2, 0.17, 0.2), hex: 0x3f4b52 });
      lensEntries.push({ matrix: K.makeMatrix(base, 0, 2.145, 0.54, 0.15, 0.085, 0.15), hex: LENS });
    }
    makeInstanced(baseEntries, lampBaseGeo, "lamp-bases", whiteStd());
    makeInstanced(poleEntries, poleGeo, "lamp-poles", metalStd());
    makeInstanced(armEntries, armGeo, "lamp-arms", metalStd());
    makeInstanced(headEntries, headGeo, "lamp-heads", metalStd());
    const lensMat = new THREE.MeshBasicMaterial({ toneMapped: false });
    makeInstanced(lensEntries, lensGeo, "lamp-lenses", lensMat, { castShadow: false });

    // Additive soft glow halos around lamps at night (instanced billboards would
    // need a shader; instead a few translucent spheres read as soft halos).
    const haloMat = new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const haloEntries = lamps.map((l) => {
      const base = K.makeMatrix(null, l.x, l.baseY, l.z, 1, 1, 1, l.ry, 0, 0);
      return { matrix: K.makeMatrix(base, 0, 2.1, 0.54, 0.42, 0.3, 0.42), hex: 0x9fd0ff };
    });
    const haloMesh = makeInstanced(haloEntries, new THREE.SphereGeometry(1, 10, 8), "lamp-halos", haloMat, { castShadow: false });
    haloMesh.renderOrder = 3;

    /* ============================================================
       Benches: seats, backs and legs merged in a small static batch
       ============================================================ */
    const benchBatch = K.createBatch(true);
    const benches = [];
    const addBench = (x, z, ry, baseY) => benches.push({ x, z, ry, baseY: baseY || 0.09 });
    // Park benches beside the pond promenade and along the plaza walkways.
    [
      [28.9, 18.8, 0.35, 0.11], [34.9, 18.7, -0.35, 0.11], [25.1, 21.0, Math.PI / 2, 0.11], [25.1, 27.8, Math.PI / 2, 0.11],
      [38.7, 21.0, -Math.PI / 2, 0.11], [38.7, 27.8, -Math.PI / 2, 0.11], [28.9, 30.0, Math.PI - 0.35, 0.11], [34.9, 30.0, Math.PI + 0.35, 0.11],
      [-4.9, 5.35, Math.PI, 0.09], [4.9, 5.35, Math.PI, 0.09], [10.4, -5.45, 0, 0.09], [-10.4, -5.45, 0, 0.09], [0.2, 5.5, Math.PI, 0.09]
    ].forEach(([x, z, ry, baseY]) => addBench(x, z, ry, baseY));
    for (const b of benches) {
      const base = K.makeMatrix(null, b.x, b.baseY, b.z, 1, 1, 1, b.ry, 0, 0);
      K.addRoundedBox(benchBatch, 0xa88968, base, 0, 0.3, 0, 0.96, 0.07, 0.34, 0.05, 0.015, 1);
      K.addRoundedBox(benchBatch, 0x9b7d5f, base, 0, 0.57, -0.15, 0.96, 0.32, 0.07, 0.04, 0.012, 1);
      for (const sx of [-0.36, 0.36]) {
        K.addBox(benchBatch, 0x4c565b, base, sx, 0.15, 0, 0.06, 0.3, 0.32);
        K.addBox(benchBatch, 0x4c565b, base, sx, 0.46, -0.15, 0.055, 0.36, 0.06);
      }
    }
    const benchMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
    K.commitBatch(benchBatch, benchMat, group, "benches", { castShadow: true, receiveShadow: true });

    /* ============================================================
       Traffic: body, cabin and wheels instanced per moving car
       ============================================================ */
    const carCount = o.cars || 36;
    const laneChoices = [];
    for (let i = 1; i < L.ROAD_X.length - 2; i++) { laneChoices.push({ axis: "z", road: L.ROAD_X[i], half: L.ROAD_W[i] }); }
    for (let j = 0; j < L.ROAD_Z.length; j++) { laneChoices.push({ axis: "x", road: L.ROAD_Z[j], half: L.ROAD_W[j] }); }
    const cars = [];
    for (let i = 0; i < carCount; i++) {
      const lane = laneChoices[i % laneChoices.length];
      const dir = i % 2 === 0 ? 1 : -1;
      const lateral = dir * lane.half * 0.46; // right-hand traffic
      const along = L.HALF * 2 * ((i * 0.6180339) % 1) - L.HALF;
      cars.push({
        lane, dir, along, lateral,
        speed: 3.2 + rng() * 2.2, cruise: 3.0 + rng() * 2.6,
        x: lane.axis === "z" ? lane.road + lateral : along,
        z: lane.axis === "z" ? along : lane.road + lateral,
        heading: lane.axis === "z" ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2),
        len: 0.95, hex: rng.pick(BODY_COLOURS), key: lane.axis + lane.road + "_" + dir
      });
    }
    const n = cars.length;
    const carGeo = K.roundedBoxGeo(0.42, 0.2, 0.95, 0.11, 0.025, 2);
    const cabinGeo = K.roundedBoxGeo(0.35, 0.17, 0.46, 0.085, 0.02, 2);
    const wheelGeo = K.cache("wheel", () => new THREE.CylinderGeometry(1, 1, 1, 12, 1).rotateZ(Math.PI / 2));
    const carBodyEntries = [], carCabinEntries = [], wheelEntries = [];
    for (let i = 0; i < n; i++) {
      const c = cars[i];
      carBodyEntries.push({ matrix: K.makeMatrix(null, c.x, 0.16, c.z, 1, 1, 1, c.heading), hex: c.hex });
      carCabinEntries.push({ matrix: K.makeMatrix(null, c.x, 0.3, c.z, 1, 1, 1, c.heading), hex: GLASS });
      for (const [wx, wz] of [[-0.2, 0.3], [0.2, 0.3], [-0.2, -0.3], [0.2, -0.3]]) {
        wheelEntries.push({ matrix: K.makeMatrix(null, c.x, 0.085, c.z, 1, 1, 1, c.heading), hex: TYRE, local: [wx, wz] });
      }
    }
    const carBodyMesh = makeInstanced(carBodyEntries, carGeo, "car-bodies", new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.25 }), { dynamic: true });
    const carCabinMesh = makeInstanced(carCabinEntries, cabinGeo, "car-cabins", new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0.2 }), { dynamic: true, castShadow: false });
    const wheelMesh = makeInstanced(wheelEntries, wheelGeo, "car-wheels", new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 }), { dynamic: true, castShadow: false });
    // Car headlight and tail-light sparkle at night (tiny glow spheres).
    const lightGeo = new THREE.SphereGeometry(1, 8, 6);
    const carHeadEntries = [], carTailEntries = [];
    for (let i = 0; i < n; i++) {
      for (const sx of [-0.13, 0.13]) {
        carHeadEntries.push({ matrix: K.makeMatrix(null, 0, 0.17, 0.48, 1, 1, 1), hex: 0xfff1c9, car: i, off: [sx, 0.17, 0.48] });
        carTailEntries.push({ matrix: K.makeMatrix(null, 0, 0.17, -0.48, 1, 1, 1), hex: 0xe98c80, car: i, off: [sx, 0.17, -0.48] });
      }
    }
    const headMesh = makeInstanced(carHeadEntries, lightGeo, "car-headlights", new THREE.MeshBasicMaterial({ toneMapped: false }), { dynamic: true, castShadow: false });
    const tailMesh = makeInstanced(carTailEntries, lightGeo, "car-taillights", new THREE.MeshBasicMaterial({ toneMapped: false }), { dynamic: true, castShadow: false });
    void lensMat;

    const carTmpA = new THREE.Matrix4(), carTmpB = new THREE.Matrix4(), carTmpC = new THREE.Matrix4();
    function updateCars(dt) {
      // Group cars by lane so each driver sees the car ahead.
      const lanes = {};
      for (let i = 0; i < n; i++) (lanes[cars[i].key] || (lanes[cars[i].key] = [])).push(cars[i]);
      for (const key in lanes) {
        const list = lanes[key];
        list.sort((a, b) => (a.along * a.dir) - (b.along * b.dir));
        for (let i = 0; i < list.length; i++) {
          const c = list[i], ahead = list[(i + 1) % list.length];
          let gap = (ahead.along - c.along) * c.dir;
          if (gap <= 0) gap += L.HALF * 2;
          // Idling distance keeps bumpers apart and makes traffic feel alive.
          const safe = 2.2;
          const target = gap < safe ? Math.max(0, c.cruise * ((gap - 1.1) / (safe - 1.1))) : c.cruise;
          c.speed += Math.max(-4 * dt, Math.min(1.6 * dt, target - c.speed));
          c.speed = Math.max(0, Math.min(c.cruise, c.speed));
          c.along += c.dir * c.speed * dt;
          if (c.along > L.HALF + 3) c.along = -L.HALF - 3;
          if (c.along < -L.HALF - 3) c.along = L.HALF + 3;
        }
      }
      for (let i = 0; i < n; i++) {
        const c = cars[i];
        const x = c.lane.axis === "z" ? c.lane.road + c.lateral : c.along;
        const z = c.lane.axis === "z" ? c.along : c.lane.road + c.lateral;
        carTmpPose(i, x, z, c.heading);
      }
      carBodyMesh.instanceMatrix.needsUpdate = true;
      carCabinMesh.instanceMatrix.needsUpdate = true;
      wheelMesh.instanceMatrix.needsUpdate = true;
      headMesh.instanceMatrix.needsUpdate = true;
      tailMesh.instanceMatrix.needsUpdate = true;
    }
    function carTmpPose(i, x, z, heading) {
      carTmpA.makeRotationY(heading);
      carTmpA.setPosition(x, 0, z);
      carTmpB.makeTranslation(0, 0.16, 0);
      carTmpC.multiplyMatrices(carTmpA, carTmpB);
      carBodyMesh.setMatrixAt(i, carTmpC);
      carTmpB.makeTranslation(0, 0.3, -0.06);
      carTmpC.multiplyMatrices(carTmpA, carTmpB);
      carCabinMesh.setMatrixAt(i, carTmpC);
      for (let k = 0; k < 4; k++) {
        carTmpB.makeTranslation(k < 2 ? -0.2 : 0.2, 0.085, k % 2 === 0 ? 0.3 : -0.3);
        carTmpC.multiplyMatrices(carTmpA, carTmpB);
        carTmpB.makeScale(0.055, 0.085, 0.085);
        carTmpC.multiply(carTmpB);
        wheelMesh.setMatrixAt(i * 4 + k, carTmpC);
      }
      for (let k = 0; k < 2; k++) {
        carTmpB.makeTranslation(k ? 0.13 : -0.13, 0.17, 0.47);
        carTmpC.multiplyMatrices(carTmpA, carTmpB);
        carTmpB.makeScale(0.06, 0.04, 0.035);
        carTmpC.multiply(carTmpB);
        headMesh.setMatrixAt(i * 2 + k, carTmpC);
        carTmpB.makeTranslation(k ? 0.13 : -0.13, 0.17, -0.47);
        carTmpC.multiplyMatrices(carTmpA, carTmpB);
        carTmpB.makeScale(0.055, 0.04, 0.03);
        carTmpC.multiply(carTmpB);
        tailMesh.setMatrixAt(i * 2 + k, carTmpC);
      }
    }
    // Place every car once before the first frame.
    for (let i = 0; i < n; i++) {
      const c = cars[i];
      carTmpPose(i, c.lane.axis === "z" ? c.lane.road + c.lateral : c.along, c.lane.axis === "z" ? c.along : c.lane.road + c.lateral, c.heading);
    }

    /* ============================================================
       Clouds, stars and moon
       ============================================================ */
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, transparent: true, opacity: 0.94, flatShading: false });
    K.registerThemeMaterial(cloudMat, 0xffffff);
    const puffGeo = new THREE.SphereGeometry(1, 18, 12);
    const cloudDefs = [
      [-34, 17, -24, 2.8, 0.32], [-4, 21, -38, 2.2, 0.2], [26, 18.5, -30, 3.1, 0.28], [44, 22, 4, 2.5, 0.24],
      [-48, 20, 14, 2.4, 0.22], [10, 24, -8, 1.5, 0.17], [-18, 19, 24, 1.8, 0.19], [34, 25, 30, 2.0, 0.22]
    ];
    const clouds = [];
    const cloudPuffs = [[0, 0, 0, 1], [0.95, -0.12, 0.08, 0.76], [-0.9, -0.16, -0.04, 0.68], [0.3, 0.34, -0.06, 0.72], [-0.34, 0.2, 0.14, 0.62], [1.62, -0.24, 0, 0.46], [-1.56, -0.26, 0.05, 0.42]];
    const cloudGroup = new THREE.Group(); cloudGroup.name = "clouds"; scene.add(cloudGroup);
    for (const [cx, cy, cz, sc, speed] of cloudDefs) {
      const cloud = new THREE.Group();
      cloud.position.set(cx, cy, cz);
      for (const [px, py, pz, pr] of cloudPuffs) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set(px * 0.9, py, pz);
        puff.scale.set(pr, pr * 0.64, pr * 0.84);
        puff.castShadow = false; puff.receiveShadow = false;
        cloud.add(puff);
      }
      cloud.scale.setScalar(sc);
      cloudGroup.add(cloud);
      clouds.push({ group: cloud, speed, startX: cx });
    }

    // Star field: points on the upper hemisphere, visible in night mode only.
    const starGeo = new THREE.BufferGeometry();
    const starPos = [];
    for (let i = 0; i < 650; i++) {
      const az = rng() * Math.PI * 2, el = Math.asin(rng() * 0.94 + 0.03), rad = 150 + rng() * 40;
      starPos.push(Math.cos(az) * Math.cos(el) * rad, Math.sin(el) * rad + 4, Math.sin(az) * Math.cos(el) * rad);
    }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xdcecff, size: 0.62, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false, fog: false, toneMapped: false });
    const stars = new THREE.Points(starGeo, starMat);
    stars.name = "stars"; stars.visible = false; stars.frustumCulled = false;
    scene.add(stars);

    // Moon: bright pale-blue disc opposite the sun, visible at night.
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, fog: false, toneMapped: false, transparent: true, opacity: 0.92 });
    const moon = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 16), moonMat);
    moon.position.set(-62, 62, -98); moon.visible = false; moon.name = "moon";
    scene.add(moon);
    const moonHaloMat = new THREE.MeshBasicMaterial({ color: 0x6ea8e8, transparent: true, opacity: 0.16, fog: false, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending });
    const moonHalo = new THREE.Mesh(new THREE.SphereGeometry(7.6, 20, 14), moonHaloMat);
    moonHalo.position.copy(moon.position); moonHalo.visible = false;
    scene.add(moonHalo);

    K.onTheme((night) => {
      stars.visible = night;
      moon.visible = night;
      moonHalo.visible = night;
      haloMat.opacity = night ? 0.2 : 0.0;
      headMesh.visible = night;
      tailMesh.visible = night;
      if (cloudMat) cloudMat.opacity = night ? 0.55 : 0.94;
      // Clouds pick up the night sky tint through the normal material theme remap.
    });

    let lastTime = -1;
    function update(time, dt) {
      const step = dt === undefined ? 0.016 : Math.min(0.05, dt);
      if (time - lastTime > 0.2 || lastTime < 0) { lastTime = time; }
      // Drift clouds across the sky, wrapping smoothly at the edges.
      for (const c of clouds) {
        c.group.position.x += c.speed * step;
        if (c.group.position.x > 54) c.group.position.x = -54;
        c.group.position.y += Math.sin(time * 0.22 + c.startX) * 0.0016;
      }
      // Stars twinkle by slowly breathing their shared opacity.
      if (stars.visible) starMat.opacity = 0.78 + 0.14 * Math.sin(time * 1.4);
      updateCars(step);
    }
    update(0, 0);

    return {
      group, lamps, benches, cars, clouds, stars, moon, moonHalo, cloudGroup,
      counts: { lamps: lamps.length, benches: benches.length, cars: cars.length, clouds: clouds.length, stars: 650 },
      update
    };
  }

  NS.CityProps = { build };
})(window.ShakeSafe = window.ShakeSafe || {});
