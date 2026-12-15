/* ============================================================
   ShakeSafe — application orchestration
   ============================================================ */

(function (NS) {
  "use strict";

  const CFG = NS.Config;
  const G = CFG.GRAVITY;

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  const state = {
    config: clone(CFG.DEFAULTS),
    excitation: clone(CFG.DEFAULTS.excitation),
    running: false,
    selectedMode: 0,
    models: null,
    mainModel: null,
    signal: null,
    mainSim: null,
    dampingSim: null,
    tmdSim: null,
    spectrum: null,
    scale: "log",
    chartsAvailable: false,
    rebuildTimer: null,
    spectrumTimer: null,
    lastFrame: 0,
    lastHud: 0,
    lastChart: 0,
    lastInsights: 0,
    limitNotified: false
  };

  let ui;
  let charts;
  let buildingRenderer;
  let modeRenderer;

  function selectModels() {
    const m = state.models;
    const damped = state.config.dampingEnabled;
    const tmdOn = state.config.tmd.enabled;
    return {
      main: damped
        ? tmdOn ? m.dampedWith : m.dampedWithout
        : tmdOn ? m.undampedWith : m.undampedWithout,
      dampingShadow: damped
        ? tmdOn ? m.undampedWith : m.undampedWithout
        : tmdOn ? m.dampedWith : m.dampedWithout,
      tmdShadow: damped
        ? tmdOn ? m.dampedWithout : m.dampedWith
        : tmdOn ? m.undampedWithout : m.undampedWith
    };
  }

  function buildModels() {
    const base = state.config;
    const tmd = base.tmd;
    const make = (dampingEnabled, tmdEnabled) =>
      NS.Model.build({
        floors: base.floors,
        massPerFloor: base.massPerFloor,
        storeyStiffness: base.storeyStiffness,
        storeyHeight: base.storeyHeight,
        dampingRatio: base.dampingRatio,
        dampingEnabled,
        tmd: {
          enabled: tmdEnabled,
          massPercent: tmd.massPercent,
          stiffness: tmd.stiffness,
          damping: tmd.damping
        }
      });

    state.models = {
      dampedWith: make(true, true),
      dampedWithout: make(true, false),
      undampedWith: make(false, true),
      undampedWithout: make(false, false)
    };
    statesetModels();
  }

  function statesetModels() {
    const selected = selectModels();
    state.mainModel = selected.main;
    state.selectedDampingShadow = selected.dampingShadow;
    state.selectedTmdShadow = selected.tmdShadow;
  }

  function createSimulations() {
    if (!state.mainModel || !state.signal) return;
    state.mainSim = new NS.Simulation(state.mainModel, state.signal);
    state.dampingSim = new NS.Simulation(state.selectedDampingShadow, state.signal);
    state.tmdSim = new NS.Simulation(state.selectedTmdShadow, state.signal);

    if (state.running) {
      state.mainSim.setRunning(true);
      state.dampingSim.setRunning(true);
      state.tmdSim.setRunning(true);
    }

    buildingRenderer.setSimulation(state.mainSim);
    UI_REFS.setSimulationMeta(state.mainSim);
    state.limitNotified = false;
  }

  let UI_REFS;

  function selectedModeClamped() {
    const count = state.mainModel.modes.length;
    if (state.selectedMode >= count) state.selectedMode = count - 1;
    if (state.selectedMode < 0) state.selectedMode = 0;
    return state.selectedMode;
  }

  function refreshAllViews() {
    const model = state.mainModel;
    const sim = state.mainSim;
    const signal = state.signal;
    if (!model || !sim || !signal) return;

    ui.syncStructure(state.config, model);
    ui.syncTmd(state.config, model);
    ui.syncExcitation(state.excitation, signal);
    ui.setSimulationMeta(sim);
    ui.renderNaturalFrequencies(model);
    const modeIndex = selectedModeClamped();
    ui.renderModeTabs(model, modeIndex);
    ui.updateModeInfo(model, modeIndex);
    buildingRenderer.setModel(model);
    modeRenderer.setModel(model);
    modeRenderer.setMode(modeIndex);
    ui.updateInsights(model, sim, signal);
    ui.updateHud(sim, sim.t, buildingRenderer.displayGain, buildingRenderer.clipped);
    const status = state.running
      ? "running"
      : sim.status === "limit"
        ? "limit"
        : sim.t > 0
          ? "paused"
          : "idle";
    ui.setRunState(status, sim);

    updateSpectrum();
    clearTimeCharts();
    updateComparisonMetrics();
  }

  function clearTimeCharts() {
    if (state.chartsAvailable) {
      charts.updateComparisonCharts([], [], [], [], 0);
      ui.setChartPlaceholders(false, false);
    } else {
      ui.setChartUnavailable();
    }
  }

  function updateSpectrum() {
    const model = state.mainModel;
    if (!model || !state.signal) return;
    const spectrum = NS.Response.computeSpectrum(model, state.signal.pga, { fMin: 0.05, fMax: 10 });
    state.spectrum = spectrum;
    const labels = model.modes
      .filter((mode) => mode.frequency >= spectrum.fMin && mode.frequency <= spectrum.fMax)
      .map((mode) => ({
        f: mode.frequency,
        // Label the lowest modes only; higher-mode markers remain as guides.
        label: mode.index < 6 ? "f" + (mode.index + 1) : ""
      }));
    if (state.chartsAvailable) charts.updateResonance(spectrum, labels);

    // Footer note: always communicate the idealisation and display cap.
    const tmdDamping = model.tmd.enabled && model.tmd.damping > 0;
    if (!model.damping.enabled && !tmdDamping) {
      ui.setResonanceNote("Undamped idealisation: theoretical peaks are unbounded and capped for display.");
    } else if (!model.damping.enabled) {
      ui.setResonanceNote("Structural damping is off; the TMD dashpot still limits the peaks.");
    } else if (spectrum.clipped) {
      ui.setResonanceNote("Theoretical peaks are capped for display. Increase damping to lower the response.");
    } else {
      const strongest = spectrum.peaks.slice().sort((a, b) => b.mm - a.mm)[0];
      ui.setResonanceNote(strongest
        ? "Largest resonance peak: " + CFG.formatDisp(strongest.mm / 1000) + " near " + CFG.formatHz(strongest.f, 2) + "."
        : "No natural frequency falls inside the plotted range.");
    }
  }

  function scheduleSpectrumUpdate() {
    clearTimeout(state.spectrumTimer);
    state.spectrumTimer = setTimeout(() => updateSpectrum(), 120);
  }

  function scheduleBuild(delay) {
    clearTimeout(state.rebuildTimer);
    state.rebuildTimer = setTimeout(() => {
      state.rebuildTimer = null;
      rebuild();
    }, delay === undefined ? 70 : delay);
  }

  function rebuild() {
    try {
      buildModels();
      createSimulations();
      refreshAllViews();
    } catch (error) {
      console.error(error);
      ui.toast("Model update failed: " + error.message, true);
      state.running = false;
    }
  }

  function rebuildSignalAndSims() {
    state.signal = NS.Signals.create(state.excitation);
    if (state.mainModel) {
      createSimulations();
      refreshAllViews();
    }
  }

  function updateComparisonMetrics() {
    if (!state.mainSim) return;
    const damped = state.config.dampingEnabled ? state.mainSim : state.dampingSim;
    const undamped = state.config.dampingEnabled ? state.dampingSim : state.mainSim;
    const withTmd = state.config.tmd.enabled ? state.mainSim : state.tmdSim;
    const withoutTmd = state.config.tmd.enabled ? state.tmdSim : state.mainSim;

    ui.updateComparisonMetrics({
      dampedPeak: damped.peakRoof,
      undampedPeak: undamped.peakRoof,
      dampedRms: damped.rmsRoofDisplacement(),
      undampedRms: undamped.rmsRoofDisplacement(),
      dampingCapped: damped.limitExceeded || undamped.limitExceeded,
      tmdWithPeak: withTmd.peakRoof,
      tmdWithoutPeak: withoutTmd.peakRoof,
      tmdWithRms: withTmd.rmsRoofDisplacement(),
      tmdWithoutRms: withoutTmd.rmsRoofDisplacement(),
      tmdEnabled: state.config.tmd.enabled,
      tmdCapped: withTmd.limitExceeded || withoutTmd.limitExceeded
    });
  }

  function updateComparisonCharts() {
    if (!state.chartsAvailable) return;
    const damped = state.config.dampingEnabled ? state.mainSim : state.dampingSim;
    const undamped = state.config.dampingEnabled ? state.dampingSim : state.mainSim;
    const withTmd = state.config.tmd.enabled ? state.mainSim : state.tmdSim;
    const withoutTmd = state.config.tmd.enabled ? state.tmdSim : state.mainSim;
    const t = state.mainSim ? state.mainSim.t : 0;

    charts.updateComparisonCharts(
      damped.recentTrace(13),
      undamped.recentTrace(13),
      withTmd.recentTrace(13),
      withoutTmd.recentTrace(13),
      t
    );

    const hasData = damped.trace.length > 1 || undamped.trace.length > 1;
    ui.setChartPlaceholders(hasData, withTmd.trace.length > 1 || withoutTmd.trace.length > 1);
    updateComparisonMetrics();
  }

  function pauseAll() {
    state.running = false;
    if (state.mainSim) {
      state.mainSim.setRunning(false);
      state.dampingSim.setRunning(false);
      state.tmdSim.setRunning(false);
    }
  }

  function startAll() {
    if (!state.mainSim) return;
    if (state.mainSim.status === "limit" || state.mainSim.limitExceeded) {
      resetRun(false);
    }
    state.running = true;
    state.limitNotified = false;
    state.mainSim.setRunning(true);
    state.dampingSim.setRunning(true);
    state.tmdSim.setRunning(true);
    ui.setRunState("running", state.mainSim);
  }

  function resetRun(updateUI) {
    pauseAll();
    if (state.mainSim) {
      state.mainSim.reset();
      state.dampingSim.reset();
      state.tmdSim.reset();
    }
    state.limitNotified = false;
    if (updateUI !== false) {
      ui.updateInsights(state.mainModel, state.mainSim, state.signal);
      ui.updateHud(state.mainSim, 0, buildingRenderer.displayGain, false);
      ui.setRunState("idle", state.mainSim);
      clearTimeCharts();
      updateComparisonMetrics();
    }
  }

  function handleLimitReached() {
    if (state.limitNotified) return;
    state.limitNotified = true;
    pauseAll();
    ui.setRunState("limit", state.mainSim);
    updateComparisonCharts();
    ui.toast(state.mainSim.limitMessage || "Simulation reached its validity limit.", true);
  }

  function applyMaterial(materialKey) {
    const material = CFG.MATERIALS[materialKey];
    if (!material) return;
    state.config.material = materialKey;
    state.config.storeyStiffness = material.stiffness;
    state.config.dampingRatio = material.damping;
    scheduleBuild(0);
  }

  function snapToResonance() {
    if (!state.mainModel) return;
    const f1 = state.mainModel.modes[0].frequency;
    if (!Number.isFinite(f1)) return;
    if (f1 > CFG.LIMITS.frequency[1]) {
      ui.toast("The first natural frequency is above the excitation range.", true);
      return;
    }
    const f = CFG.clamp(f1, CFG.LIMITS.frequency[0], CFG.LIMITS.frequency[1]);
    state.excitation.frequency = f;
    state.signal.update({ frequency: f });
    ui.syncExcitation(state.excitation, state.signal);
    const meta = NS.Signals.metaFor(state.excitation.type);
    if (meta.isPreset) {
      ui.toast("Synthetic content scaled so its nominal dominant frequency is f₁ = " + CFG.formatHz(f1, 2) + ".");
    } else if (state.excitation.type === "sweep") {
      ui.toast("Sweep centred on f₁ = " + CFG.formatHz(f1, 2) + ".");
    } else {
      ui.toast("Harmonic excitation set to f₁ = " + CFG.formatHz(f1, 2) + ".");
    }
  }

  function autoTuneTmd() {
    const model = state.mainModel;
    if (!model) return;
    const buildingMass = model.buildingMass;
    const md = buildingMass * state.config.tmd.massPercent;
    const mu = md / buildingMass;
    const w1 = model.buildingModes[0].omega;
    const wd = w1 / (1 + mu);
    const zeta = Math.sqrt((3 * mu) / (8 * (1 + mu)));
    const rawK = md * wd * wd;
    const rawC = 2 * zeta * md * wd;
    const wasClamped =
      rawK !== CFG.clamp(rawK, CFG.LIMITS.tmdStiffness[0], CFG.LIMITS.tmdStiffness[1]) ||
      rawC !== CFG.clamp(rawC, CFG.LIMITS.tmdDamping[0], CFG.LIMITS.tmdDamping[1]);
    // Snap to the slider increments so the controls always describe the
    // damper that is actually being simulated.
    const kStep = 0.1e6;
    const cStep = 5e3;
    const k = CFG.clamp(
      Math.round(rawK / kStep) * kStep,
      CFG.LIMITS.tmdStiffness[0],
      CFG.LIMITS.tmdStiffness[1]
    );
    const c = CFG.clamp(
      Math.round(rawC / cStep) * cStep,
      CFG.LIMITS.tmdDamping[0],
      CFG.LIMITS.tmdDamping[1]
    );
    state.config.tmd.stiffness = k;
    state.config.tmd.damping = c;
    state.config.tmd.enabled = true;
    scheduleBuild(0);
    const fd = Math.sqrt(k / md) / (2 * Math.PI);
    const actualZeta = k > 0 ? c / (2 * Math.sqrt(k * md)) : 0;
    ui.toast(
      "TMD auto-tuned: f_d ≈ " + CFG.formatHz(fd, 2) +
      ", ζ_d ≈ " + (actualZeta * 100).toFixed(0) + "%" +
      (wasClamped ? " (within slider limits)." : ".")
    );
  }

  function onStart() {
    if (state.running) {
      pauseAll();
      ui.setRunState("paused", state.mainSim);
      updateComparisonCharts();
    } else {
      startAll();
    }
  }

  function bindHandlers() {
    return {
      onStructureChange(patch) {
        Object.assign(state.config, patch);
        scheduleBuild(70);
      },
      onMaterial(materialKey) {
        applyMaterial(materialKey);
      },
      onDampingToggle(enabled) {
        state.config.dampingEnabled = !!enabled;
        scheduleBuild(0);
      },
      onExcitationType(type) {
        state.excitation.type = type;
        const meta = NS.Signals.metaFor(type);
        if (meta.isPreset && meta.dominantFrequency) {
          state.excitation.frequency = meta.dominantFrequency;
        }
        state.selectedMode = state.selectedMode; // preserve mode selection
        rebuildSignalAndSims();
        updateSpectrum();
      },
      onFrequency(value) {
        const f = CFG.clamp(value, CFG.LIMITS.frequency[0], CFG.LIMITS.frequency[1]);
        state.excitation.frequency = f;
        state.signal.update({ frequency: f });
        ui.syncExcitation(state.excitation, state.signal);
        ui.updateLiveExcitation(state.signal, state.mainSim ? state.mainSim.t : 0);
      },
      onIntensity(value) {
        const g = CFG.clamp(value, CFG.LIMITS.pgaG[0], CFG.LIMITS.pgaG[1]);
        state.excitation.pgaG = g;
        state.signal.update({ pgaG: g });
        ui.syncExcitation(state.excitation, state.signal);
        scheduleSpectrumUpdate();
      },
      onStart,
      onReset() {
        resetRun(true);
      },
      onModeSelect(index) {
        if (!state.mainModel) return;
        state.selectedMode = CFG.clamp(Math.round(index), 0, state.mainModel.modes.length - 1);
        modeRenderer.setMode(state.selectedMode);
        ui.renderModeTabs(state.mainModel, state.selectedMode);
        ui.updateModeInfo(state.mainModel, state.selectedMode);
      },
      onScaleChange(scale) {
        state.scale = scale === "linear" ? "linear" : "log";
        ui.setScaleUI(state.scale);
        if (state.chartsAvailable) charts.setScale(state.scale);
      },
      onTmdToggle(enabled) {
        state.config.tmd.enabled = !!enabled;
        scheduleBuild(0);
      },
      onTmdChange(patch) {
        Object.assign(state.config.tmd, patch);
        scheduleBuild(90);
      },
      onTmdAutoTune() {
        autoTuneTmd();
      },
      onSnapResonance() {
        snapToResonance();
      }
    };
  }

  function tick(now) {
    if (!state.lastFrame) state.lastFrame = now;
    const frameDt = (now - state.lastFrame) / 1000;
    state.lastFrame = now;

    const sim = state.mainSim;
    if (sim && state.running) {
      sim.advance(frameDt);
      state.dampingSim.advance(frameDt);
      state.tmdSim.advance(frameDt);

      if (sim.status === "limit") handleLimitReached();
    }

    if (sim) {
      const t = sim.t;
      const excitationHz = state.signal.instantFrequency(t);
      const expected = NS.Response.estimateRoofDisp(state.mainModel, state.signal.pga, excitationHz, 0.5);
      buildingRenderer.draw(now / 1000, expected);
      modeRenderer.draw(now / 1000);

      if (now - state.lastHud > 65) {
        state.lastHud = now;
        ui.updateHud(sim, t, buildingRenderer.displayGain, buildingRenderer.clipped);
        ui.updateLiveExcitation(state.signal, t);
        if (state.running) {
          ui.setRunState("running", sim);
        }
      }

      if (now - state.lastChart > 100) {
        state.lastChart = now;
        updateComparisonCharts();
      }

      if (now - state.lastInsights > 180) {
        state.lastInsights = now;
        ui.updateInsights(state.mainModel, sim, state.signal);
      }
    }

    requestAnimationFrame(tick);
  }

  function init() {
    UI_REFS = new NS.UI();
    ui = UI_REFS;
    ui.init(bindHandlers());

    buildingRenderer = new NS.BuildingRenderer(document.getElementById("buildingCanvas"));
    modeRenderer = new NS.ModeRenderer(document.getElementById("modeCanvas"));

    charts = new NS.ChartManager();
    state.chartsAvailable = charts.init();
    if (!state.chartsAvailable) {
      ui.setChartUnavailable();
    } else {
      charts.setScale(state.scale);
      ui.setScaleUI(state.scale);
    }

    state.signal = NS.Signals.create(state.excitation);

    try {
      buildModels();
      createSimulations();
      refreshAllViews();
    } catch (error) {
      console.error(error);
      ui.toast("Initial model could not be built: " + error.message, true);
      return;
    }

    // Ensure a sensible first visual frame.
    ui.setRunState("idle", state.mainSim);
    ui.updateHud(state.mainSim, 0, 1, false);
    requestAnimationFrame(tick);

    // Expose a small debugging / test surface (not used by the UI).
    window.__shakesafe = {
      state,
      cfg: CFG,
      rebuild,
      start: startAll,
      pause: pauseAll,
      reset: () => resetRun(true),
      snapToResonance,
      autoTuneTmd,
      setFrequency(value) {
        state.excitation.frequency = value;
        state.signal.update({ frequency: value });
        ui.syncExcitation(state.excitation, state.signal);
      }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window.ShakeSafe = window.ShakeSafe || {});
