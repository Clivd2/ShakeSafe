/* ============================================================
   ShakeSafe — shared configuration and formatting helpers
   ============================================================ */

(function (NS) {
  "use strict";

  const MATERIALS = {
    steel: {
      key: "steel",
      label: "Steel",
      stiffness: 90e6,
      damping: 0.02,
      blurb: "High stiffness · low damping",
      modulusGPa: 200,
      density: 7850
    },
    concrete: {
      key: "concrete",
      label: "Concrete",
      stiffness: 45e6,
      damping: 0.05,
      blurb: "Balanced stiffness · moderate damping",
      modulusGPa: 30,
      density: 2400
    },
    wood: {
      key: "wood",
      label: "Timber",
      stiffness: 15e6,
      damping: 0.07,
      blurb: "Low stiffness · higher damping",
      modulusGPa: 11,
      density: 600
    }
  };

  const DEFAULTS = {
    floors: 6,
    massPerFloor: 180e3, // kg
    material: "concrete",
    storeyStiffness: 45e6, // N/m per storey
    dampingRatio: 0.05,
    dampingEnabled: true,
    storeyHeight: 3.2, // m
    tmd: {
      enabled: false,
      massPercent: 0.05,
      stiffness: 1.5e6, // N/m
      damping: 40000 // N·s/m
    },
    excitation: {
      type: "harmonic",
      frequency: 0.8, // Hz
      pgaG: 0.25 // g
    }
  };

  const LIMITS = {
    floors: [1, 10],
    massPerFloor: [50e3, 500e3],
    storeyStiffness: [5e6, 150e6],
    dampingRatio: [0.005, 0.10],
    frequency: [0.1, 10],
    pgaG: [0.02, 1.0],
    tmdMassPercent: [0.01, 0.20],
    tmdStiffness: [0.1e6, 40e6],
    tmdDamping: [0, 500000]
  };

  // Explicit educational thresholds for the response indicator.
  const THRESHOLDS = {
    driftLow: 0.002, // 0.20%
    driftHigh: 0.005 // 0.50%
  };

  const STOREY_HEIGHT = DEFAULTS.storeyHeight;
  const GRAVITY = 9.81;
  const MAX_RELATIVE_DISP = 5; // m — validity / animation guard

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function formatNumber(value, digits) {
    if (!isFiniteNumber(value)) return "—";
    return value.toLocaleString("en-US", {
      minimumFractionDigits: digits || 0,
      maximumFractionDigits: digits || 0
    });
  }

  function formatMass(kg) {
    if (!isFiniteNumber(kg)) return "—";
    const tonnes = kg / 1000;
    if (tonnes >= 10000) return formatNumber(tonnes / 1000, 1) + " kt";
    return formatNumber(tonnes, tonnes < 100 ? 1 : 0) + " t";
  }

  function formatDisp(meters, forceSign) {
    if (!isFiniteNumber(meters)) return "—";
    const mm = Math.abs(meters) * 1000;
    const sign = forceSign && meters < 0 ? "−" : "";
    if (mm >= 1000) return sign + formatNumber(mm / 1000, 2) + " m";
    if (mm < 0.05) return "0.0 mm";
    if (mm < 10) return sign + formatNumber(mm, 2) + " mm";
    if (mm < 100) return sign + formatNumber(mm, 1) + " mm";
    return sign + formatNumber(mm, 0) + " mm";
  }

  function formatRatio(ratio, digits) {
    if (!isFiniteNumber(ratio)) return "—";
    const pct = ratio * 100;
    if (pct > 0 && pct < 0.01) return "<0.01%";
    return formatNumber(pct, digits === undefined ? 2 : digits) + "%";
  }

  function formatHz(hz, digits) {
    if (!isFiniteNumber(hz)) return "—";
    return formatNumber(hz, digits === undefined ? 2 : digits) + " Hz";
  }

  function formatStiffness(nPerM) {
    if (!isFiniteNumber(nPerM)) return "—";
    return formatNumber(nPerM / 1e6, 1) + " MN/m";
  }

  function formatDampingCoef(nsPerM) {
    if (!isFiniteNumber(nsPerM)) return "—";
    return formatNumber(nsPerM / 1000, 0) + " kN·s/m";
  }

  function formatPga(g) {
    if (!isFiniteNumber(g)) return "—";
    return formatNumber(g, 2) + " g";
  }

  function gainColor(severity) {
    // severity: 0 (low) → 1 (moderate) → 2 (high)
    const stops = [
      [0, 34, 211, 238],
      [1, 245, 165, 36],
      [2, 239, 75, 94]
    ];
    const s = clamp(severity, 0, 2);
    const i = s < 1 ? 0 : 1;
    const a = stops[i];
    const b = stops[i + 1];
    const t = s - i;
    const mix = (x, y) => Math.round(x + (y - x) * t);
    return `rgb(${mix(a[1], b[1])}, ${mix(a[2], b[2])}, ${mix(a[3], b[3])})`;
  }

  function driftToSeverity(drift) {
    if (drift <= THRESHOLDS.driftLow) {
      return 0.8 * clamp(drift / THRESHOLDS.driftLow, 0, 1);
    }
    if (drift <= THRESHOLDS.driftHigh) {
      return 1 + 0.8 * ((drift - THRESHOLDS.driftLow) / (THRESHOLDS.driftHigh - THRESHOLDS.driftLow));
    }
    return Math.min(2.6, 1.8 + 0.8 * (drift - THRESHOLDS.driftHigh) / THRESHOLDS.driftHigh);
  }

  NS.Config = {
    MATERIALS,
    DEFAULTS,
    LIMITS,
    THRESHOLDS,
    STOREY_HEIGHT,
    GRAVITY,
    MAX_RELATIVE_DISP,
    clamp,
    isFiniteNumber,
    formatNumber,
    formatMass,
    formatDisp,
    formatRatio,
    formatHz,
    formatStiffness,
    formatDampingCoef,
    formatPga,
    gainColor,
    driftToSeverity
  };
})(window.ShakeSafe = window.ShakeSafe || {});
