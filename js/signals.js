/* ============================================================
   ShakeSafe — synthetic ground-motion signals

   All ground motions are prescribed base accelerations a_g(t).
   The historical-event presets are deterministic illustrative
   synthetic waveforms, not recordings or reconstructions.
   ============================================================ */

(function (NS) {
  "use strict";

  const CFG = NS.Config;
  const G = CFG.GRAVITY;

  const PRESETS = {
    elcentro: {
      key: "elcentro",
      label: "El Centro–inspired · synthetic",
      short: "El Centro–inspired",
      duration: 17,
      dominantFrequency: 1.8,
      description:
        "Illustrative broadband packet with two energy bursts, loosely inspired by the character of the 1940 Imperial Valley record.",
      envelope: {
        decay: 1.5,
        bursts: [
          { center: 0.2, width: 0.075, strength: 0.9 },
          { center: 0.42, width: 0.11, strength: 0.55 }
        ]
      },
      components: [
        { f: 0.85, amp: 0.5, phase: 0.2 },
        { f: 1.6, amp: 0.85, phase: 1.1 },
        { f: 2.75, amp: 0.7, phase: 2.4 },
        { f: 4.2, amp: 0.35, phase: 0.6 }
      ]
    },
    kobe: {
      key: "kobe",
      label: "Kobe–inspired · synthetic",
      short: "Kobe–inspired",
      duration: 13,
      dominantFrequency: 1.2,
      description:
        "Illustrative near-field motion with a long-period velocity pulse and a sharp high-frequency burst, inspired by the character of the 1995 event.",
      envelope: {
        decay: 2.2,
        bursts: [{ center: 0.2, width: 0.1, strength: 1.15 }]
      },
      pulse: { f: 0.65, amp: 1.15, center: 0.23, width: 0.055 },
      components: [
        { f: 1.35, amp: 0.6, phase: 0.7 },
        { f: 2.4, amp: 0.7, phase: 2.0 },
        { f: 3.9, amp: 0.4, phase: 1.4 }
      ]
    },
    mexico: {
      key: "mexico",
      label: "Mexico City–inspired · synthetic",
      short: "Mexico City–inspired",
      duration: 27,
      dominantFrequency: 0.55,
      description:
        "Illustrative long-duration, low-frequency lakebed-style motion inspired by the character of the 1985 Mexico City record.",
      envelope: {
        decay: 0.45,
        bursts: [{ center: 0.55, width: 0.22, strength: 0.4 }]
      },
      components: [
        { f: 0.42, amp: 1.0, phase: 0.4 },
        { f: 0.57, amp: 0.8, phase: 1.8 },
        { f: 0.92, amp: 0.45, phase: 2.7 },
        { f: 1.65, amp: 0.25, phase: 0.9 }
      ]
    },
    northridge: {
      key: "northridge",
      label: "Northridge–inspired · synthetic",
      short: "Northridge–inspired",
      duration: 15,
      dominantFrequency: 1.4,
      description:
        "Illustrative short, broadband impulsive motion with several frequency components, inspired by the character of the 1994 event.",
      envelope: {
        decay: 1.9,
        bursts: [
          { center: 0.16, width: 0.06, strength: 1.0 },
          { center: 0.3, width: 0.08, strength: 0.5 }
        ]
      },
      components: [
        { f: 0.9, amp: 0.55, phase: 1.6 },
        { f: 1.55, amp: 0.85, phase: 0.4 },
        { f: 2.65, amp: 0.65, phase: 2.2 },
        { f: 4.1, amp: 0.35, phase: 1.1 }
      ]
    }
  };

  const EXCITATION_META = [
    {
      key: "harmonic",
      label: "Harmonic shaking",
      short: "Harmonic",
      description: "Steady harmonic ground acceleration at the selected frequency.",
      isPreset: false
    },
    {
      key: "sweep",
      label: "Frequency sweep",
      short: "Sweep",
      description: "A smooth sinusoidal sweep through a frequency band around the selected centre.",
      isPreset: false
    },
    ...Object.values(PRESETS).map((preset) => ({
      key: preset.key,
      label: preset.label,
      short: preset.short,
      description: preset.description,
      isPreset: true,
      dominantFrequency: preset.dominantFrequency,
      duration: preset.duration
    }))
  ];

  const META_BY_KEY = EXCITATION_META.reduce((map, item) => {
    map[item.key] = item;
    return map;
  }, {});

  const normalizationCache = new Map();

  function envelopeValue(def, x) {
    // sin² window is exactly zero at both ends so the looping signal is
    // continuous; the exponential term shifts energy toward the start.
    let value = Math.pow(Math.sin(Math.PI * x), 2);
    value *= Math.exp(-(def.envelope.decay || 0) * x);
    if (def.envelope.bursts) {
      for (const burst of def.envelope.bursts) {
        const z = (x - burst.center) / burst.width;
        value *= 1 + burst.strength * Math.exp(-z * z);
      }
    }
    return value;
  }

  function rawPresetValue(def, scale, tau) {
    let sum = 0;
    for (const component of def.components) {
      sum += component.amp * Math.sin(2 * Math.PI * component.f * scale * tau + component.phase);
    }
    if (def.pulse) {
      const x = tau / def.duration;
      const z = (x - def.pulse.center) / def.pulse.width;
      sum += def.pulse.amp * Math.sin(2 * Math.PI * def.pulse.f * scale * tau) * Math.exp(-z * z);
    }
    return sum;
  }

  function presetNormalizer(def, scale) {
    const key = def.key + "|" + scale.toFixed(5);
    if (normalizationCache.has(key)) return normalizationCache.get(key);

    const samples = 2200;
    let max = 0;
    for (let i = 0; i < samples; i++) {
      const tau = (i / samples) * def.duration;
      const x = tau / def.duration;
      const value = rawPresetValue(def, scale, tau) * envelopeValue(def, x);
      const abs = Math.abs(value);
      if (abs > max) max = abs;
    }
    const normalizer = max > 1e-12 ? 1 / max : 0;
    normalizationCache.set(key, normalizer);
    return normalizer;
  }

  function create(excitation) {
    const input = excitation || CFG.DEFAULTS.excitation;
    const type = META_BY_KEY[input.type] ? input.type : "harmonic";
    const meta = META_BY_KEY[type];
    const preset = meta.isPreset ? PRESETS[type] : null;

    const state = {
      type,
      meta,
      preset,
      frequency: CFG.clamp(
        CFG.isFiniteNumber(input.frequency) ? input.frequency : CFG.DEFAULTS.excitation.frequency,
        CFG.LIMITS.frequency[0],
        CFG.LIMITS.frequency[1]
      ),
      pgaG: CFG.clamp(
        CFG.isFiniteNumber(input.pgaG) ? input.pgaG : CFG.DEFAULTS.excitation.pgaG,
        CFG.LIMITS.pgaG[0],
        CFG.LIMITS.pgaG[1]
      )
    };

    state.pga = state.pgaG * G;
    state.sweep = null;
    state.normalizer = 1;
    state.scale = 1;

    function configureSweep() {
      const fMin = CFG.LIMITS.frequency[0];
      const fMax = CFG.LIMITS.frequency[1];
      // Keep the instantaneous sweep centred on the selected frequency so
      // the slider, the readout and the signal all describe the same thing.
      const half = Math.max(0, Math.min(
        state.frequency * 0.8,
        state.frequency - fMin,
        fMax - state.frequency
      ));
      const fmin = CFG.clamp(state.frequency - half, fMin, fMax);
      const fmax = CFG.clamp(state.frequency + half, fMin, fMax);
      state.sweep = {
        fmin,
        fmax,
        fmid: (fmin + fmax) / 2,
        famp: (fmax - fmin) / 2,
        period: 16
      };
    }

    function configurePreset() {
      state.scale = state.frequency / preset.dominantFrequency;
      state.normalizer = presetNormalizer(preset, state.scale);
    }

    function refresh() {
      if (state.type === "sweep") configureSweep();
      if (state.preset) configurePreset();
    }

    refresh();

    const signal = {
      get type() { return state.type; },
      get frequency() { return state.frequency; },
      get pgaG() { return state.pgaG; },
      get pga() { return state.pga; },
      get isPreset() { return !!state.preset; },
      get meta() { return state.meta; },
      get label() { return state.meta.label; },
      get shortLabel() { return state.meta.short; },
      get description() { return state.meta.description; },
      get duration() { return state.preset ? preset.duration : null; },
      get dominantFrequency() { return state.frequency; },
      get sweep() { return state.sweep; },

      acceleration(t) {
        if (!Number.isFinite(t)) return 0;
        const pga = state.pga;

        if (!state.preset) {
          if (state.type === "harmonic") {
            return pga * Math.sin(2 * Math.PI * state.frequency * t);
          }
          // Continuous smooth linear chirp (sweep) around the centre frequency.
          const sw = state.sweep;
          if (!sw) return 0;
          const phase = 2 * Math.PI * sw.fmid * t - sw.famp * sw.period * Math.cos((2 * Math.PI * t) / sw.period);
          return pga * Math.sin(phase);
        }

        // Deterministic looping synthetic record with a continuous envelope.
        let tau = t % preset.duration;
        if (tau < 0) tau += preset.duration;
        const x = tau / preset.duration;
        const raw = rawPresetValue(preset, state.scale, tau) * envelopeValue(preset, x);
        return pga * raw * state.normalizer;
      },

      instantFrequency(t) {
        if (state.type === "harmonic" || state.preset) return state.frequency;
        const sw = state.sweep;
        if (!sw) return state.frequency;
        return sw.fmid + sw.famp * Math.sin((2 * Math.PI * (Number.isFinite(t) ? t : 0)) / sw.period);
      },

      frequencyDescription() {
        if (state.type === "sweep" && state.sweep) {
          return CFG.formatHz(state.sweep.fmin, 2) + " → " + CFG.formatHz(state.sweep.fmax, 2);
        }
        if (state.preset) {
          return "Scaled synthetic content · " + CFG.formatHz(state.frequency, 2) + " dominant";
        }
        return CFG.formatHz(state.frequency, 2);
      },

      update(patch) {
        let changed = false;
        if (patch && CFG.isFiniteNumber(patch.frequency)) {
          const f = CFG.clamp(patch.frequency, CFG.LIMITS.frequency[0], CFG.LIMITS.frequency[1]);
          if (f !== state.frequency) {
            state.frequency = f;
            changed = true;
          }
        }
        if (patch && CFG.isFiniteNumber(patch.pgaG)) {
          const g = CFG.clamp(patch.pgaG, CFG.LIMITS.pgaG[0], CFG.LIMITS.pgaG[1]);
          if (g !== state.pgaG) {
            state.pgaG = g;
            state.pga = g * G;
            changed = true;
          }
        }
        if (changed) refresh();
        return changed;
      }
    };

    return signal;
  }

  function presetDominantFrequency(type) {
    const meta = META_BY_KEY[type];
    return meta && meta.isPreset ? meta.dominantFrequency : null;
  }

  function metaFor(type) {
    return META_BY_KEY[type] || META_BY_KEY.harmonic;
  }

  NS.Signals = {
    create,
    metaFor,
    presetDominantFrequency,
    EXCITATION_META,
    PRESETS
  };
})(window.ShakeSafe = window.ShakeSafe || {});
