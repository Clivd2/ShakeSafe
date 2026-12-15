/* ShakeSafe — interactive procedural city. Hero structures are driven by the live MDOF simulation;
   the wider neighborhood (skyline, park, traffic) is batched/instanced for a dense, detailed scene. */
(function (NS) {
  "use strict";

  const K = NS.CityKit, L = NS.CityLayout;
  const H = NS.CityHeroes;

  const FH = H.FH, BASE_H = H.BASE_H;
  const SELECTABLE = {
    parkline: { name: "Parkline Residence", floors: 6, material: "concrete", mass: 180e3, stiffness: 45e6, damping: 0.05, x: -7, z: 1, width: 3.1, depth: 2.7, tint: 0xd8ded6, accent: 0x8fc7a5 },
    terrace: { name: "Terrace Tower", floors: 8, material: "steel", mass: 155e3, stiffness: 90e6, damping: 0.025, x: 0, z: -3.2, width: 2.65, depth: 2.55, tint: 0xcbd8d1, accent: 0x8fc8d5 },
    garden: { name: "Garden Court", floors: 4, material: "wood", mass: 95e3, stiffness: 15e6, damping: 0.07, x: 7, z: 1.6, width: 3.3, depth: 2.8, tint: 0xd9d3c6, accent: 0xe6b978 }
  };
  const DAY_SKY = 0xe6f0e7, NIGHT_SKY = 0x07111f;

  let scene, camera, renderer, raycaster, pointer, cityRoot, groundInfo, skyline, vegetation, props, haloGroup;
  let hemiLight, sunLight, nightMode = false, ready = false;
  let selected = "parkline";
  const structures = {};
  let yaw = 0.62, pitch = 0.58, radius = 24;
  const target = new THREE.Vector3(0, 2.6, 0.2);
  let drag = false, moved = false, lastX = 0, lastY = 0, lastFrame = 0, colorTime = 0;
  let selectionHalo, selectionHaloInner;

  /* ---------------- selection highlight ---------------- */
  function applySelectionEmissive() {
    Object.entries(structures).forEach(([id, item]) => {
      const glow = id === selected;
      item.group.traverse((o) => {
        if (!o.isMesh || !o.material || !o.material.emissive) return;
        const isGlass = o.material.userData && o.material.userData.isHeroGlass;
        if (isGlass) return; // glass glow is animated separately
        o.material.emissive.setHex(glow ? (nightMode ? 0x1d4f8f : 0x173c28) : 0x000000);
        o.material.emissiveIntensity = glow ? (nightMode ? 0.34 : 0.2) : 0;
      });
    });
  }

  /* ---------------- theme (day / night) ---------------- */
  function applyTheme(night) {
    nightMode = !!night;
    if (!scene) return;
    K.applyTheme(nightMode);
    const sky = nightMode ? NIGHT_SKY : DAY_SKY;
    scene.background = new THREE.Color(sky);
    if (scene.fog) {
      scene.fog.color.setHex(sky);
      scene.fog.near = nightMode ? 44 : 52;
      scene.fog.far = nightMode ? 142 : 160;
    }
    if (hemiLight) {
      hemiLight.color.setHex(nightMode ? 0x9cc6ff : 0xffffff);
      hemiLight.groundColor.setHex(nightMode ? 0x0b1a2e : 0x8b9c83);
      hemiLight.intensity = nightMode ? 1.45 : 1.9;
    }
    if (sunLight) {
      sunLight.color.setHex(nightMode ? 0xa6d4ff : 0xfff2d8);
      sunLight.intensity = nightMode ? 1.65 : 2.9;
    }
    if (renderer) renderer.toneMappingExposure = nightMode ? 1.1 : 1.1;
    applySelectionEmissive();
  }

  /* ---------------- selection & camera focus ---------------- */
  function focus(key) {
    const s = structures[key];
    if (!s) return;
    selected = key;
    target.set(s.baseX, Math.max(2.6, s.floors.length * 0.42), s.baseZ);
    if (selectionHalo) {
      const r = Math.max(s.profile.width, s.profile.depth) * 0.66 + 0.34;
      selectionHalo.userData.radius = r;
      selectionHalo.position.x = s.baseX; selectionHalo.position.z = s.baseZ;
      selectionHaloInner.position.x = s.baseX; selectionHaloInner.position.z = s.baseZ;
    }
    const name = document.getElementById("citySelectedName");
    const meta = document.getElementById("citySelectedMeta");
    if (name) name.textContent = SELECTABLE[key].name;
    if (meta) {
      const matLabel = s.profile.material.charAt(0).toUpperCase() + s.profile.material.slice(1);
      meta.textContent = String(s.profile.floors).padStart(2, "0") + " floors · " + matLabel + " frame";
    }
    applySelectionEmissive();
    const app = window.__shakesafe;
    if (app && app.state) {
      const p = SELECTABLE[key], c = app.state.config;
      c.floors = s.profile.floors; c.material = p.material; c.massPerFloor = p.mass;
      c.storeyStiffness = p.stiffness; c.dampingRatio = p.damping;
      app.state.running = false;
      app.rebuild();
    }
  }

  function buildHalo() {
    haloGroup = new THREE.Group();
    haloGroup.name = "selection-halo";
    scene.add(haloGroup);
    const mk = (ri, ro, hex, op) => {
      const g = new THREE.RingGeometry(ri, ro, 72);
      g.rotateX(-Math.PI / 2);
      const m = K.registerThemeMaterial(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: op, side: THREE.DoubleSide, toneMapped: false }), hex);
      return new THREE.Mesh(g, m);
    };
    selectionHalo = mk(0.95, 1.0, 0x74bd90, 0.62);
    selectionHalo.position.y = 0.085;
    selectionHaloInner = mk(1.05, 1.075, 0xe6ba70, 0.4);
    selectionHaloInner.position.y = 0.088;
    haloGroup.add(selectionHalo, selectionHaloInner);
  }

  /* ---------------- simulation -> hero storeys ---------------- */
  function syncStructure() {
    const app = window.__shakesafe, state = app && app.state, sim = state && state.mainSim;
    if (!state || !sim) return;
    const s = structures[selected];
    if (!s) return;
    const requestedFloors = state.mainModel ? state.mainModel.floors : s.floors.length;
    while (s.floors.length < requestedFloors) {
      const floor = H.makeFloor(s.group, BASE_H + s.floors.length * FH, s.profile, s.floors.length);
      s.group.traverse((o) => { if (o.isMesh) o.userData.buildingKey = s.key; });
      s.floors.push(floor);
    }
    while (s.floors.length > requestedFloors) {
      const removed = s.floors.pop();
      s.group.remove(removed);
      removed.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    s.profile.floors = requestedFloors;
    const roofY = BASE_H + requestedFloors * FH;
    s.roof.position.y = roofY;
    s.roofMarker.position.y = roofY + 0.17;
    for (let i = 0; i < s.floors.length; i++) {
      const displacement = i < requestedFloors ? (Number(sim.y[i]) || 0) : 0;
      s.floors[i].position.x = Math.max(-0.46, Math.min(0.46, displacement * 5.5));
    }
    const roofX = requestedFloors ? Math.max(-0.46, Math.min(0.46, (Number(sim.y[requestedFloors - 1]) || 0) * 5.5)) : 0;
    s.roof.position.x = roofX;
    s.roofMarker.position.x = roofX;
    // Gentle ground motion cue in the terrain layer.
    const intensity = Math.min(1, Math.abs(sim.currentAg || 0) / 9.81);
    groundInfo.group.position.x = Math.sin((sim.t || 0) * 18) * intensity * 0.032;
    groundInfo.group.position.z = Math.cos((sim.t || 0) * 14) * intensity * 0.022;
  }

  /* ---------------- picking ---------------- */
  function pick(event) {
    if (moved) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(cityRoot.children, true);
    for (const hit of hits) {
      let obj = hit.object;
      while (obj && !obj.userData.buildingKey) obj = obj.parent;
      if (obj && SELECTABLE[obj.userData.buildingKey]) { focus(obj.userData.buildingKey); return; }
    }
  }

  /* ---------------- resize & camera ---------------- */
  function resize() {
    const host = document.getElementById("cityScene");
    if (!host || !renderer) return;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  function positionCamera() {
    camera.position.set(
      target.x + radius * Math.sin(yaw) * Math.cos(pitch),
      target.y + radius * Math.sin(pitch),
      target.z + radius * Math.cos(yaw) * Math.cos(pitch)
    );
    camera.lookAt(target);
  }
  function resetView() {
    yaw = 0.62; pitch = 0.58; radius = 24;
    const s = structures[selected];
    target.set(s ? s.baseX : 0, s ? Math.max(2.6, s.floors.length * 0.42) : 2.6, s ? s.baseZ : 0.2);
  }

  /* ---------------- per-frame ambient life ---------------- */
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000);
    lastFrame = now;
    colorTime += dt;

    syncStructure();
    if (vegetation) vegetation.update(colorTime);
    if (props) props.update(colorTime, dt);

    // Water shimmer: lily pads bob gently and the pond surface breathes slightly.
    if (groundInfo) {
      if (groundInfo.water) groundInfo.water.material.opacity = 0.88 + 0.05 * Math.sin(colorTime * 0.9);
      for (const pad of groundInfo.pads) {
        const bp = pad.userData.basePos;
        pad.position.y = 0.135 + Math.sin(colorTime * 1.25 + pad.userData.phase) * 0.008;
      }
    }

    // Hero window glow + roof beacons.
    Object.values(structures).forEach((building, bi) => {
      const pulse = 0.5 + 0.5 * Math.sin(colorTime * 1.9 + bi * 1.3);
      if (building.roofMarker) {
        const sc = 1 + 0.18 * pulse;
        building.roofMarker.scale.setScalar(sc);
      }
      building.floors.forEach((floor, fi) => {
        if (floor.userData.outlineMaterial) {
          floor.userData.outlineMaterial.opacity = 0.22 + 0.12 * (0.5 + 0.5 * Math.sin(colorTime * 1.25 + fi));
        }
        const windows = floor.userData.animatedWindows || [];
        windows.forEach((wm, wi) => {
          const wave = 0.5 + 0.5 * Math.sin(colorTime * 1.45 + bi * 1.4 + fi * 0.62 + wi * 0.8);
          if (nightMode) {
            wm.material.emissiveIntensity = 0.24 + wave * 0.52;
            if (wm.material.emissive) wm.material.emissive.setHex(wave > 0.66 ? 0x4db2ff : 0x1f66a8);
          } else {
            wm.material.emissiveIntensity = 0.07 + wave * 0.17;
            if (wm.material.emissive) wm.material.emissive.setHex(wave > 0.8 ? 0x41695a : 0x244f48);
          }
        });
      });
    });

    if (selectionHalo) {
      const pulse = 0.5 + 0.5 * Math.sin(colorTime * 2.1);
      const r = selectionHalo.userData.radius || 2.2;
      selectionHalo.scale.setScalar(r * (1 + pulse * 0.055));
      selectionHalo.material.opacity = 0.38 + pulse * 0.3;
      selectionHaloInner.scale.setScalar(r * (1.11 + (1 - pulse) * 0.045));
      selectionHaloInner.material.opacity = 0.18 + pulse * 0.24;
    }

    positionCamera();
    renderer.render(scene, camera);
  }

  /* ---------------- build everything ---------------- */
  function buildCity() {
    cityRoot = new THREE.Group();
    cityRoot.name = "city-root";
    scene.add(cityRoot);

    groundInfo = NS.CityGround.build(scene);
    skyline = NS.CitySkyline.build(cityRoot, { seed: 20260714, count: 92 });
    // Hero buildings are the only pickable structures.
    for (const key of Object.keys(SELECTABLE)) {
      const data = H.createBuilding(key, SELECTABLE[key], cityRoot);
      structures[key] = data;
    }
    vegetation = NS.CityVegetation.build(cityRoot, { seed: 910247, specs: skyline.specs });
    props = NS.CityProps.build(scene, cityRoot, { seed: 551903, specs: skyline.specs, trees: vegetation.placed, cars: 36 });
    buildHalo();
  }

  function getInfo() {
    const gl = renderer ? renderer.info : null;
    return {
      ready,
      night: nightMode,
      selected,
      buildings: {
        selectable: Object.keys(structures).length,
        background: skyline ? skyline.count : 0,
        total: (skyline ? skyline.count : 0) + Object.keys(structures).length
      },
      trees: vegetation ? vegetation.trees : 0,
      conifers: vegetation ? vegetation.conifers : 0,
      shrubs: vegetation ? vegetation.bushes : 0,
      flowers: vegetation ? vegetation.flowers : 0,
      lamps: props ? props.counts.lamps : 0,
      benches: props ? props.counts.benches : 0,
      cars: props ? props.counts.cars : 0,
      clouds: props ? props.counts.clouds : 0,
      trianglesEstimate: (skyline ? skyline.triangles : 0) + (groundInfo ? groundInfo.triangles : 0) + (vegetation ? vegetation.triangles : 0),
      render: gl ? { calls: gl.render.calls, triangles: gl.render.triangles, geometries: gl.memory.geometries, textures: gl.memory.textures } : null
    };
  }

  function init() {
    const host = document.getElementById("cityScene");
    if (!host || !window.THREE) {
      const msg = document.getElementById("cityLoading");
      if (msg) msg.textContent = "3D renderer unavailable. Check your internet connection.";
      return;
    }
    try {
      nightMode = document.body.classList.contains("theme-night");
      scene = new THREE.Scene();
      scene.background = new THREE.Color(nightMode ? NIGHT_SKY : DAY_SKY);
      scene.fog = new THREE.Fog(nightMode ? NIGHT_SKY : DAY_SKY, 46, 150);
      camera = new THREE.PerspectiveCamera(36, 1, 0.1, 300);
      raycaster = new THREE.Raycaster();
      pointer = new THREE.Vector2();
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      host.appendChild(renderer.domElement);

      hemiLight = new THREE.HemisphereLight(0xffffff, 0x8b9c83, 1.9);
      scene.add(hemiLight);
      sunLight = new THREE.DirectionalLight(0xfff2d8, 2.9);
      sunLight.position.set(-26, 44, 24);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.left = -40; sunLight.shadow.camera.right = 40;
      sunLight.shadow.camera.top = 40; sunLight.shadow.camera.bottom = -40;
      sunLight.shadow.camera.near = 5; sunLight.shadow.camera.far = 120;
      sunLight.shadow.bias = -0.0006;
      sunLight.shadow.normalBias = 0.03;
      scene.add(sunLight);
      scene.add(sunLight.target);

      buildCity();
      applyTheme(nightMode);
      focus(selected);
      resetView();
      positionCamera();
      resize();
      ready = true;
      const loading = document.getElementById("cityLoading");
      if (loading) loading.classList.add("is-hidden");
      renderer.domElement.style.touchAction = "none";

      // Pointer orbit + picking
      renderer.domElement.addEventListener("pointerdown", (e) => {
        drag = true; moved = false; lastX = e.clientX; lastY = e.clientY;
        try { renderer.domElement.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      });
      renderer.domElement.addEventListener("pointermove", (e) => {
        if (!drag) return;
        const dx = e.clientX - lastX, dy = e.clientY - lastY;
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        yaw -= dx * 0.006;
        pitch = Math.max(0.12, Math.min(1.18, pitch + dy * 0.004));
        lastX = e.clientX; lastY = e.clientY;
      });
      const endDrag = (e) => {
        if (!drag) return;
        if (!moved) pick(e);
        drag = false;
        try { renderer.domElement.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      };
      renderer.domElement.addEventListener("pointerup", endDrag);
      renderer.domElement.addEventListener("pointercancel", () => { drag = false; });
      renderer.domElement.addEventListener("wheel", (e) => {
        e.preventDefault();
        radius = Math.max(11, Math.min(52, radius + e.deltaY * 0.018));
      }, { passive: false });
      window.addEventListener("resize", resize);
      if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => resize()).observe(host);
      if (typeof MutationObserver !== "undefined") {
        new MutationObserver(() => {
          const next = document.body.classList.contains("theme-night");
          if (next !== nightMode) applyTheme(next);
        }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
      }
      document.getElementById("cityResetView")?.addEventListener("click", resetView);
      document.getElementById("cityFocusSelected")?.addEventListener("click", () => focus(selected));

      // Small debugging / test surface.
      const api = { getInfo, focus, applyTheme, resetView, structures, skyline, vegetation, props, ground: groundInfo };
      NS.City = api;
      if (window.__shakesafe) window.__shakesafe.city = api;
      window.__shakesafeCity = api;

      requestAnimationFrame(animate);
    } catch (err) {
      console.error("ShakeSafe 3D city failed:", err);
      const loading = document.getElementById("cityLoading");
      if (loading) loading.textContent = "Could not initialize the 3D scene: " + err.message;
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(window.ShakeSafe = window.ShakeSafe || {});
