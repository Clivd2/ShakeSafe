/* ShakeSafe — shared toolkit for the procedural 3D city (theme-aware batching, primitives, colours). */
(function (NS) {
  "use strict";

  let nightMode = false;
  const nightCache = new Map();
  const dayCache = new Map();
  const themeMaterials = [];
  const vertexThemes = [];
  const dualThemes = [];
  const instanceThemes = [];
  const themeHooks = [];

  const sinL = (l) => (l <= 0.04045 ? l / 12.92 : Math.pow((l + 0.055) / 1.055, 2.4));

  // Monotone dark-blue -> sky-blue remap used in night mode. The original
  // colour is reduced to its lightness, which drives a blue hue ramp: dark
  // surfaces stay deep navy, light surfaces become pale sky blue.
  function nightColor(hex) {
    const key = hex >>> 0;
    let out = nightCache.get(key);
    if (out) return out;
    const base = new THREE.Color(key);
    const hsl = { h: 0, s: 0, l: 0 };
    base.getHSL(hsl);
    const l = Math.min(1, Math.max(0, hsl.l));
    out = new THREE.Color().setHSL(0.60 - l * 0.035, Math.min(0.76, 0.40 + l * 0.30), 0.085 + l * 0.47);
    nightCache.set(key, out);
    return out;
  }

  function dayColor(hex) {
    const key = hex >>> 0;
    let out = dayCache.get(key);
    if (!out) {
      out = new THREE.Color(key);
      dayCache.set(key, out);
    }
    return out;
  }

  function registerThemeMaterial(material, dayHex) {
    material.userData.dayColor = dayHex;
    if (nightMode) material.color.copy(nightColor(dayHex));
    else material.color.setHex(dayHex);
    themeMaterials.push(material);
    return material;
  }

  function applyMaterialTheme() {
    for (const m of themeMaterials) {
      if (!m || !m.userData) continue;
      const d = m.userData.dayColor;
      if (d === undefined) continue;
      if (nightMode) m.color.copy(nightColor(d));
      else m.color.setHex(d);
    }
  }

  function applyVertexEntry(entry) {
    const attr = entry.mesh.geometry.getAttribute("color");
    const day = entry.dayColors;
    const hexes = entry.hexes;
    const arr = attr.array;
    if (nightMode) {
      for (let i = 0, n = hexes.length; i < n; i++) {
        const c = nightColor(hexes[i]);
        const k = i * 3;
        arr[k] = c.r; arr[k + 1] = c.g; arr[k + 2] = c.b;
      }
    } else {
      arr.set(day);
    }
    attr.needsUpdate = true;
  }

  function registerVertexTheme(mesh, dayColors, hexes) {
    const entry = { mesh, dayColors, hexes };
    vertexThemes.push(entry);
    applyVertexEntry(entry);
    return entry;
  }

  function applyVertexTheme() {
    for (const entry of vertexThemes) applyVertexEntry(entry);
  }

  function applyInstanceEntry(entry) {
    const mesh = entry.mesh;
    const count = entry.hexes.length;
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < count; i++) {
      const c = nightMode ? nightColor(entry.hexes[i]) : dayColor(entry.hexes[i]);
      mesh.setColorAt(i, nightMode ? c : c);
      void white;
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // Explicit day/night colour arrays (used for night-lit windows, where the
  // night colour is not simply a lightness remap of the day colour).
  function registerDualVertexTheme(mesh, dayColors, nightColors) {
    const entry = { mesh, dayColors, nightColors };
    dualThemes.push(entry);
    applyDualEntry(entry);
    return entry;
  }

  function applyDualEntry(entry) {
    const attr = entry.mesh.geometry.getAttribute("color");
    if (!attr) return;
    attr.array.set(nightMode ? entry.nightColors : entry.dayColors);
    attr.needsUpdate = true;
  }

  function applyDualTheme() {
    for (const entry of dualThemes) applyDualEntry(entry);
  }

  // Swaying foliage uses instanced meshes: per-instance colour is stored in
  // instanceColor. A single material is shared across instances.
  function registerInstanceTheme(mesh, hexes) {
    const entry = { mesh, hexes };
    instanceThemes.push(entry);
    applyInstanceEntry(entry);
    return entry;
  }

  function applyInstanceTheme() {
    for (const entry of instanceThemes) applyInstanceEntry(entry);
  }

  function onTheme(fn) { themeHooks.push(fn); }

  function setNight(night) { nightMode = !!night; }
  function isNight() { return nightMode; }

  function applyTheme(night) {
    nightMode = !!night;
    applyMaterialTheme();
    applyVertexTheme();
    applyDualTheme();
    applyInstanceTheme();
    for (const fn of themeHooks) fn(nightMode);
  }

  /* ---------------- geometry cache and primitives ---------------- */

  const geoCache = new Map();
  function cache(key, make) {
    let g = geoCache.get(key);
    if (!g) { g = make(); geoCache.set(key, g); }
    return g;
  }

  function unitBox() { return cache("box", () => new THREE.BoxGeometry(1, 1, 1).toNonIndexed()); }
  function unitSphere(w = 16, h = 12) {
    return cache("sph" + w + "x" + h, () => new THREE.SphereGeometry(1, w, h).toNonIndexed());
  }
  function unitCyl(radial = 14) {
    return cache("cyl" + radial, () => new THREE.CylinderGeometry(1, 1, 1, radial, 1).toNonIndexed());
  }
  function unitCone(radial = 14) {
    return cache("cone" + radial, () => new THREE.ConeGeometry(1, 1, radial, 1).toNonIndexed());
  }
  function unitPyramid() {
    return cache("pyr", () => {
      const g = new THREE.ConeGeometry(1, 1, 4, 1).toNonIndexed();
      g.rotateY(Math.PI / 4);
      return g;
    });
  }
  function unitTorus(radial = 8, tubular = 24) {
    return cache("tor" + radial + "x" + tubular, () => new THREE.TorusGeometry(1, 0.09, radial, tubular).toNonIndexed());
  }

  // Unit gable roof: width 1 (x), height 1 (y), depth 1 (z), ridge along z.
  function unitGable() {
    return cache("gable", () => {
      const p = [
        -0.5, 0, -0.5, 0.5, 0, -0.5, 0, 1, -0.5,
        0.5, 0, 0.5, -0.5, 0, 0.5, 0, 1, 0.5,
        -0.5, 0, 0.5, -0.5, 0, -0.5, 0, 1, -0.5,
        -0.5, 0, 0.5, 0, 1, -0.5, 0, 1, 0.5,
        0.5, 0, -0.5, 0.5, 0, 0.5, 0, 1, 0.5,
        0.5, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5
      ];
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      g.computeVertexNormals();
      return g;
    });
  }

  // Rounded, bevelled box (extruded rounded rectangle) centered at the origin.
  // Adds real rounded edges / more polygons compared with a plain BoxGeometry.
  function roundedBoxGeo(w, h, d, radius, bevel, curveSegments) {
    const r = Math.min(radius === undefined ? 0.12 : radius, w * 0.48, d * 0.48);
    const b = bevel === undefined ? 0.02 : bevel;
    const cs = curveSegments === undefined ? 2 : curveSegments;
    const key = "rb:" + [w, h, d, r, b, cs].map((v) => Number(v).toFixed(3)).join(",");
    return cache(key, () => {
      const shape = new THREE.Shape();
      const hw = w / 2, hd = d / 2;
      shape.moveTo(-hw + r, -hd);
      shape.lineTo(hw - r, -hd);
      shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
      shape.lineTo(hw, hd - r);
      shape.quadraticCurveTo(hw, hd, hw - r, hd);
      shape.lineTo(-hw + r, hd);
      shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
      shape.lineTo(-hw, -hd + r);
      shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
      const depth = Math.max(0.001, h - b * 2);
      const g = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: b > 0,
        bevelThickness: b,
        bevelSize: b,
        bevelSegments: cs === 1 ? 1 : 2,
        curveSegments: cs + 1,
        steps: 1
      });
      g.rotateX(-Math.PI / 2);
      g.center();
      g.computeVertexNormals();
      const non = g.index ? g.toNonIndexed() : g;
      return non;
    });
  }

  /* ---------------- matrix + batching helpers ---------------- */

  const _v = new THREE.Vector3();
  const _n = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3();
  const _n3 = new THREE.Matrix3();

  function makeMatrix(base, x, y, z, sx, sy, sz, ry, rx, rz) {
    _v.set(x || 0, y || 0, z || 0);
    _e.set(rx || 0, ry || 0, rz || 0, "YXZ");
    _q.setFromEuler(_e);
    _s.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
    const m = new THREE.Matrix4().compose(_v, _q, _s);
    return base ? new THREE.Matrix4().multiplyMatrices(base, m) : m;
  }

  function createBatch(colored) {
    return { pos: [], nor: [], col: [], hex: [], colored: colored !== false };
  }

  /**
   * Append a (non-indexed) geometry transformed by matrix and tinted with dayHex.
   * batch may be {pos:[],nor:[],col:[],hex:[],colored:true} (vertex-coloured) or
   * {pos:[],nor:[],colored:false} (uniform material).
   */
  function addGeometry(batch, geom, dayHex, matrix) {
    const pos = geom.attributes.position.array;
    const nor = geom.attributes.normal ? geom.attributes.normal.array : null;
    const m = matrix;
    _n3.getNormalMatrix(m);
    const c = batch.colored ? dayColor(dayHex) : null;
    const hex = dayHex >>> 0;
    for (let i = 0, n = pos.length; i < n; i += 3) {
      _v.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(m);
      batch.pos.push(_v.x, _v.y, _v.z);
      if (nor) {
        _n.set(nor[i], nor[i + 1], nor[i + 2]).applyMatrix3(_n3).normalize();
        batch.nor.push(_n.x, _n.y, _n.z);
      } else {
        batch.nor.push(0, 1, 0);
      }
      if (c) {
        batch.col.push(c.r, c.g, c.b);
        batch.hex.push(hex);
      }
    }
  }

  // Add one primitive with a base transform (building/local frame) and local pose.
  function addPrim(batch, geom, hex, base, x, y, z, sx, sy, sz, ry, rx, rz) {
    addGeometry(batch, geom, hex, makeMatrix(base, x, y, z, sx, sy, sz, ry, rx, rz));
  }

  // Convenience wrappers.
  function addBox(batch, hex, base, x, y, z, w, h, d, ry, rx, rz) {
    addPrim(batch, unitBox(), hex, base, x, y, z, w, h, d, ry, rx, rz);
  }
  function addRoundedBox(batch, hex, base, x, y, z, w, h, d, r, bevel, cs) {
    addPrim(batch, roundedBoxGeo(w, h, d, r, bevel, cs), hex, base, x, y, z, 1, 1, 1);
  }
  function addCyl(batch, hex, base, x, y, z, radius, height, radial, rx, rz) {
    addPrim(batch, unitCyl(radial || 14), hex, base, x, y, z, radius, height, radius, 0, rx || 0, rz || 0);
  }
  function addCone(batch, hex, base, x, y, z, radius, height, radial) {
    addPrim(batch, unitCone(radial || 14), hex, base, x, y, z, radius, height, radius, 0, 0, 0);
  }
  function addSphere(batch, hex, base, x, y, z, rx, ry, rz) {
    addPrim(batch, unitSphere(rx > 0.7 ? 14 : 10, 10), hex, base, x, y, z, rx, ry === undefined ? rx : ry, rz === undefined ? rx : rz, 0, 0, 0);
  }

  /**
   * Turn a batch into a BufferGeometry, freeing the intermediate arrays.
   * If material.vertexColors is true the batch must be coloured.
   */
  function commitBatch(batch, material, parent, name, opts) {
    if (!batch.pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(batch.pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(batch.nor, 3));
    let dayColors = null, hexes = null;
    if (batch.colored) {
      dayColors = new Float32Array(batch.col);
      hexes = new Uint32Array(batch.hex);
      geo.setAttribute("color", new THREE.BufferAttribute(dayColors.slice(), 3));
    }
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name || "batch";
    const o = opts || {};
    mesh.castShadow = o.castShadow !== false;
    mesh.receiveShadow = o.receiveShadow !== false;
    if (batch.colored) registerVertexTheme(mesh, dayColors, hexes);
    if (parent) parent.add(mesh);
    return mesh;
  }

  NS.CityKit = {
    nightColor, dayColor, registerThemeMaterial, applyMaterialTheme,
    registerVertexTheme, applyVertexTheme,
    registerDualVertexTheme, applyDualTheme,
    registerInstanceTheme, applyInstanceTheme,
    onTheme, setNight, isNight, applyTheme, cache,
    unitBox, unitSphere, unitCyl, unitCone, unitPyramid, unitTorus, unitGable,
    roundedBoxGeo, makeMatrix, createBatch, addGeometry, addPrim,
    addBox, addRoundedBox, addCyl, addCone, addSphere, commitBatch
  };
})(window.ShakeSafe = window.ShakeSafe || {});
