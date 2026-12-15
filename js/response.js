/* ============================================================
   ShakeSafe — frequency-domain response calculations
   ============================================================ */

(function (NS) {
  "use strict";

  const CFG = NS.Config;
  const DISPLAY_CAP_M = 100; // 100 m = 100,000 mm, chart display cap

  /**
   * Complex roof-displacement amplitude for harmonic base acceleration
   * of amplitude `pga` (m/s²) at frequency `hz` (Hz).
   *
   * Modal superposition for a mass-normalised mode basis:
   *   X_i(Ω) = Σ_r φ_ir p_r / (ω_r² − Ω² + 2iζ_rω_rΩ)
   *   p_r = φ_rᵀ F = −a_g (φ_rᵀ M 1)
   */
  function roofAmplitude(model, pga, hz) {
    if (!Number.isFinite(hz) || hz < 0) return 0;
    const omega = 2 * Math.PI * hz;
    const omega2 = omega * omega;
    let real = 0;
    let imag = 0;

    for (const mode of model.modes) {
      const modalForce = -pga * mode.participation;
      const numerator = mode.shape[model.roofIndex] * modalForce;
      const dr = mode.omega * mode.omega - omega2;
      const di = 2 * mode.dampingRatio * mode.omega * omega;
      const denom = dr * dr + di * di;
      if (denom < 1e-24) {
        // The ideal undamped resonance is singular. Cap for display;
        // the time-domain model remains the primary simulation.
        return DISPLAY_CAP_M;
      }
      real += (numerator * dr) / denom;
      imag -= (numerator * di) / denom;
    }

    const amp = Math.hypot(real, imag);
    if (!Number.isFinite(amp)) return DISPLAY_CAP_M;
    return Math.min(amp, DISPLAY_CAP_M);
  }

  function roofAmplitudeMm(model, pga, hz) {
    return roofAmplitude(model, pga, hz) * 1000;
  }

  function sampleFrequencies(model, fMin, fMax) {
    const baseCount = 620;
    const values = [];
    for (let i = 0; i < baseCount; i++) {
      values.push(fMin + ((fMax - fMin) * i) / (baseCount - 1));
    }

    // Add dense samples around each natural frequency so sharp peaks are
    // resolved even at low damping.
    for (const mode of model.modes) {
      const f = mode.frequency;
      if (f < fMin || f > fMax) continue;
      const halfWidth = Math.max(0.015, f * 0.035);
      const count = 26;
      for (let i = 0; i < count; i++) {
        values.push(f - halfWidth + (2 * halfWidth * i) / (count - 1));
      }
    }

    values.sort((a, b) => a - b);
    const unique = [];
    for (const f of values) {
      if (f < fMin || f > fMax) continue;
      if (!unique.length || f - unique[unique.length - 1] > 1e-7) unique.push(f);
    }
    return unique;
  }

  function computeSpectrum(model, pga, options) {
    const opts = options || {};
    const fMin = opts.fMin !== undefined ? opts.fMin : 0.05;
    const fMax = opts.fMax !== undefined ? opts.fMax : 10;
    const freqs = sampleFrequencies(model, fMin, fMax);

    let clipped = false;
    const points = freqs.map((f) => {
      const amp = roofAmplitude(model, pga, f);
      if (amp >= DISPLAY_CAP_M * 0.999) clipped = true;
      return { f, mm: amp * 1000 };
    });

    const naturalFrequencies = model.modes
      .map((m) => m.frequency)
      .filter((f) => f >= fMin && f <= fMax);

    const peaks = model.modes
      .filter((m) => m.frequency >= fMin && m.frequency <= fMax)
      .map((m) => {
        const amp = roofAmplitude(model, pga, m.frequency);
        if (amp >= DISPLAY_CAP_M * 0.999) clipped = true;
        return {
          f: m.frequency,
          mm: amp * 1000,
          label: "f" + (m.index + 1),
          modeIndex: m.index
        };
      });

    return {
      points,
      peaks,
      naturalFrequencies,
      fMin,
      fMax,
      clipped,
      limitMm: DISPLAY_CAP_M * 1000
    };
  }

  /**
   * Estimate of steady-state roof displacement for the current excitation,
   * used only to choose a stable visual exaggeration factor.
   */
  function estimateRoofDisp(model, pga, hz, capMeters) {
    const amp = roofAmplitude(model, pga, hz);
    const cap = capMeters || 0.5;
    return Math.min(amp, cap);
  }

  NS.Response = {
    roofAmplitude,
    roofAmplitudeMm,
    computeSpectrum,
    estimateRoofDisp,
    DISPLAY_CAP_M
  };
})(window.ShakeSafe = window.ShakeSafe || {});
