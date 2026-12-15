/* ShakeSafe — city layout helpers: seeded RNG, street grid, reserved zones, lot tests. */
(function (NS) {
  "use strict";

  const ROAD_HALF = 3.0;      // half-width of the main avenues
  const RING_HALF = 2.8;      // half-width of outer ring / secondary streets
  const HALF = 64;            // ground extends to +/- HALF
  const ROAD_X = [-59, -45, -18.5, 18.5, 45, 59];
  const ROAD_Z = [-59, -39, -9.5, 9.5, 39, 59];
  const ROAD_W = [2.4, 2.8, 3.0, 3.0, 2.8, 2.4];
  const HERO = { x0: -16.4, x1: 16.4, z0: -7.4, z1: 7.4 };
  const PARK = { x0: 22.2, x1: 41.6, z0: 13.0, z1: 35.8, cx: 31.9, cz: 24.4 };
  const POND = { x: 32.1, z: 24.4, rx: 4.4, rz: 3.1 };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng(seed) {
    const r = mulberry32(seed);
    const api = () => r();
    api.range = (a, b) => a + r() * (b - a);
    api.int = (a, b) => Math.floor(a + r() * (b - a + 1));
    api.pick = (arr) => arr[Math.floor(r() * arr.length)];
    api.chance = (p) => r() < p;
    return api;
  }

  // Signed clearance from the nearest road centre-line; > 0 means on a road.
  function roadOverlap(x, z, margin) {
    const m = margin || 0;
    for (let i = 0; i < ROAD_X.length; i++) {
      if (Math.abs(x - ROAD_X[i]) < ROAD_W[i] + m) return true;
    }
    for (let j = 0; j < ROAD_Z.length; j++) {
      if (Math.abs(z - ROAD_Z[j]) < ROAD_W[j] + m) return true;
    }
    return false;
  }

  // Is the point (x,z) clear of every carriageway (with margin)?
  function onRoad(x, z, margin) {
    const m = margin || 0;
    if (roadOverlap(x, z, m)) return true;
    return false;
  }

  // Road segments for the ground builder: [x1,z1,x2,z2,halfWidth,kind]
  function roadSegments() {
    const segs = [];
    for (let i = 0; i < ROAD_X.length; i++) {
      segs.push({ x1: ROAD_X[i], z1: -HALF, x2: ROAD_X[i], z2: HALF, half: ROAD_W[i], vertical: true, index: i });
    }
    for (let j = 0; j < ROAD_Z.length; j++) {
      segs.push({ x1: -HALF, z1: ROAD_Z[j], x2: HALF, z2: ROAD_Z[j], half: ROAD_W[j], vertical: false, index: j });
    }
    return segs;
  }

  function inRect(rect, x, z, margin) {
    const m = margin || 0;
    return x > rect.x0 - m && x < rect.x1 + m && z > rect.z0 - m && z < rect.z1 + m;
  }

  function inHero(x, z, margin) { return inRect(HERO, x, z, margin); }
  function inPark(x, z, margin) { return inRect(PARK, x, z, margin); }
  function inPond(x, z, margin) {
    const m = margin || 0;
    const dx = (x - POND.x) / (POND.rx + m), dz = (z - POND.z) / (POND.rz + m);
    return dx * dx + dz * dz < 1;
  }

  NS.CityLayout = {
    ROAD_HALF, RING_HALF, HALF, ROAD_X, ROAD_Z, ROAD_W, HERO, PARK, POND,
    makeRng, onRoad, roadSegments, inRect, inHero, inPark, inPond
  };
})(window.ShakeSafe = window.ShakeSafe || {});
