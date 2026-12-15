/* ============================================================
   ShakeSafe — DOM view layer
   ============================================================ */

(function (NS) {
  "use strict";

  const CFG = NS.Config;

  const PLAY_ICON =
    '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M4.5 2.8 13 8l-8.5 5.2V2.8Z" fill="currentColor"/></svg>';
  const PAUSE_ICON =
    '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor"/></svg>';

  class UI {
    constructor() {
      this.el = {};
      this.handlers = {};
      this.toastTimer = null;
      this.paintScheduled = false;
    }

    cache() {
      const ids = [
        "floors", "floorsValue", "heightNote", "mass", "massValue", "stiffness", "stiffnessValue",
        "dampingRatio", "dampingValue", "dampingToggle", "dampingNote", "totalMass", "totalHeight",
        "materialBlurb", "excitationMode", "signalNote", "signalDescription", "frequency",
        "frequencyValue", "frequencyLabel", "freqHint", "intensity", "intensityValue", "pgaNote",
        "presetDisclaimer", "excitationCurrent", "excitationKind", "snapResonance", "startBtn",
        "startLabel", "startIcon", "resetBtn", "simStatusPill", "simStatusText", "stepMeta", "dofMeta",
        "canvasWrap", "hudStatus", "hudTime", "hudGain", "hudPeak", "captionSignal", "captionPga",
        "captionModel", "metricFloors", "metricMass", "metricDisp", "metricDrift", "metricExcitation",
        "metricDamping", "metricTmd", "naturalFreqChips", "natfreqNote", "responseCard", "responseLevel",
        "responseDesc", "responseMeter", "resonanceCallout", "resonanceTitle", "resonanceText",
        "modeTabs", "modeCountTag", "modeNumber", "modeFrequency", "modePeriod", "modeNote",
        "dampingTag", "dampedPeak", "undampedPeak", "dampingReduction", "dampingRmsNote",
        "tmdToggle", "tmdMass", "tmdMassValue", "tmdMassNote", "tmdStiffness", "tmdStiffnessValue",
        "tmdDamping", "tmdDampingValue", "tmdReadout", "tmdAutoTune", "tmdTag", "tmdWithPeak",
        "tmdWithoutPeak", "tmdReduction", "tmdRmsNote", "scaleToggle", "resonancePlaceholder",
        "dampingPlaceholder", "tmdPlaceholder", "toast", "resonanceNote"
      ];
      for (const id of ids) {
        this.el[id] = document.getElementById(id);
      }
      this.el.materialButtons = Array.from(document.querySelectorAll(".material-btn"));
      this.el.scaleButtons = Array.from(document.querySelectorAll("#scaleToggle button"));
      this.el.navLinks = Array.from(document.querySelectorAll(".nav-link"));
    }

    init(handlers) {
      this.cache();
      this.handlers = handlers;
      const el = this.el;

      // ---- Structure
      el.floors.addEventListener("input", () => {
        this.setOutput("floorsValue", el.floors.value);
        this.paintRange(el.floors);
        this.handlers.onStructureChange({ floors: Number(el.floors.value) });
      });

      el.mass.addEventListener("input", () => {
        const tonnes = Number(el.mass.value);
        this.el.massValue.textContent = CFG.formatNumber(tonnes, 0) + " t";
        this.paintRange(el.mass);
        this.handlers.onStructureChange({ massPerFloor: tonnes * 1000 });
      });

      el.stiffness.addEventListener("input", () => {
        const mn = Number(el.stiffness.value);
        this.el.stiffnessValue.textContent = CFG.formatNumber(mn, 1) + " MN/m";
        this.paintRange(el.stiffness);
        this.handlers.onStructureChange({ storeyStiffness: mn * 1e6 });
      });

      el.dampingRatio.addEventListener("input", () => {
        const pct = Number(el.dampingRatio.value);
        this.el.dampingValue.textContent = pct.toFixed(1) + "%";
        this.paintRange(el.dampingRatio);
        this.handlers.onStructureChange({ dampingRatio: pct / 100 });
      });

      el.dampingToggle.addEventListener("change", () => {
        this.handlers.onDampingToggle(el.dampingToggle.checked);
      });

      for (const button of el.materialButtons) {
        button.addEventListener("click", () => {
          this.handlers.onMaterial(button.dataset.material);
        });
      }

      // ---- Excitation
      el.excitationMode.addEventListener("change", () => {
        this.handlers.onExcitationType(el.excitationMode.value);
      });

      el.frequency.addEventListener("input", () => {
        this.handlers.onFrequency(Number(el.frequency.value));
      });

      el.intensity.addEventListener("input", () => {
        this.handlers.onIntensity(Number(el.intensity.value));
      });

      el.snapResonance.addEventListener("click", () => {
        this.handlers.onSnapResonance();
      });

      // ---- Run
      el.startBtn.addEventListener("click", () => this.handlers.onStart());
      el.resetBtn.addEventListener("click", () => this.handlers.onReset());

      // ---- Modes (delegated)
      el.modeTabs.addEventListener("click", (event) => {
        const button = event.target.closest(".mode-tab");
        if (!button) return;
        this.handlers.onModeSelect(Number(button.dataset.mode));
      });

      // ---- Scale toggle (delegated)
      el.scaleToggle.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-scale]");
        if (!button) return;
        this.handlers.onScaleChange(button.dataset.scale);
      });

      // ---- TMD
      el.tmdToggle.addEventListener("change", () => {
        this.handlers.onTmdToggle(el.tmdToggle.checked);
      });
      el.tmdMass.addEventListener("input", () => {
        this.el.tmdMassValue.textContent = Number(el.tmdMass.value).toFixed(1) + "%";
        this.paintRange(el.tmdMass);
        this.handlers.onTmdChange({ massPercent: Number(el.tmdMass.value) / 100 });
      });
      el.tmdStiffness.addEventListener("input", () => {
        this.el.tmdStiffnessValue.textContent = Number(el.tmdStiffness.value).toFixed(1) + " MN/m";
        this.paintRange(el.tmdStiffness);
        this.handlers.onTmdChange({ stiffness: Number(el.tmdStiffness.value) * 1e6 });
      });
      el.tmdDamping.addEventListener("input", () => {
        this.el.tmdDampingValue.textContent = CFG.formatNumber(Number(el.tmdDamping.value), 0) + " kN·s/m";
        this.paintRange(el.tmdDamping);
        this.handlers.onTmdChange({ damping: Number(el.tmdDamping.value) * 1000 });
      });
      el.tmdAutoTune.addEventListener("click", () => this.handlers.onTmdAutoTune());

      // ---- Nav highlight
      const setActiveLink = (link) => {
        for (const other of el.navLinks) {
          other.classList.toggle("is-active", other === link);
        }
      };
      for (const link of el.navLinks) {
        link.addEventListener("click", () => setActiveLink(link));
      }

      // Keep the active tab in sync with the section currently in view.
      const spySections = ["home", "simulator", "learn", "about"]
        .map((id) => document.getElementById(id))
        .filter(Boolean);
      let spyScheduled = false;
      const updateScrollSpy = () => {
        spyScheduled = false;
        if (!spySections.length) return;
        const header = document.querySelector(".site-header");
        const offset = (header ? header.offsetHeight : 64) + 90;
        let current = spySections[0];
        for (const section of spySections) {
          if (section.getBoundingClientRect().top <= offset) current = section;
        }
        // A short final section may never reach the top offset; highlight it
        // once the document is scrolled to the end instead.
        const atBottom =
          window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 4;
        if (atBottom) current = spySections[spySections.length - 1];
        const link = el.navLinks.find(
          (candidate) => candidate.getAttribute("href") === "#" + current.id
        );
        if (link) setActiveLink(link);
      };
      window.addEventListener("scroll", () => {
        if (spyScheduled) return;
        spyScheduled = true;
        requestAnimationFrame(updateScrollSpy);
      }, { passive: true });
      updateScrollSpy();

      this.paintAllRanges();
      window.addEventListener("resize", () => {
        if (this.paintScheduled) return;
        this.paintScheduled = true;
        requestAnimationFrame(() => {
          this.paintScheduled = false;
          this.paintAllRanges();
        });
      });
    }

    paintRange(input) {
      const min = Number(input.min);
      const max = Number(input.max);
      const value = Number(input.value);
      const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
      input.style.setProperty("--fill", pct.toFixed(2) + "%");
    }

    paintAllRanges() {
      for (const input of document.querySelectorAll(".range")) this.paintRange(input);
    }

    setOutput(id, text) {
      if (this.el[id]) this.el[id].textContent = text;
    }

    /* ---------------- structure ---------------- */

    syncStructure(config, model) {
      const el = this.el;
      el.floors.value = config.floors;
      el.mass.value = Math.round(config.massPerFloor / 1000);
      el.stiffness.value = (config.storeyStiffness / 1e6).toFixed(1);
      el.dampingRatio.value = (config.dampingRatio * 100).toFixed(1);
      el.dampingToggle.checked = config.dampingEnabled;

      this.setOutput("floorsValue", String(config.floors));
      this.setOutput("massValue", CFG.formatNumber(config.massPerFloor / 1000, 0) + " t");
      this.setOutput("stiffnessValue", CFG.formatStiffness(config.storeyStiffness));
      this.setOutput("dampingValue", (config.dampingRatio * 100).toFixed(1) + "%");
      this.setOutput("heightNote", (config.floors * CFG.STOREY_HEIGHT).toFixed(1) + " m tall");
      this.setOutput("dampingNote", config.dampingEnabled
        ? "Rayleigh damping · ON"
        : "Structural damping · OFF");

      for (const button of el.materialButtons) {
        const active = button.dataset.material === config.material;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
      }
      const material = CFG.MATERIALS[config.material] || CFG.MATERIALS.concrete;
      this.setOutput("materialBlurb", material.blurb);

      el.dampingRatio.disabled = !config.dampingEnabled;
      el.dampingRatio.closest(".damping-field").classList.toggle("is-off", !config.dampingEnabled);

      this.setOutput("totalMass", CFG.formatMass(model.buildingMass));
      this.setOutput("totalHeight", model.height.toFixed(1) + " m");
      this.setOutput("metricFloors", String(model.floors));
      this.setOutput("metricMass", CFG.formatMass(model.buildingMass));
      this.el.metricMass.title = "Total structural mass. Damper mass is reported separately.";
      this.setOutput("captionModel", model.floors + "-storey shear frame" + (model.tmd.enabled ? " + TMD" : ""));
      this.setOutput("dofMeta", model.nDof + " DOF");
      this.setOutput("stepMeta", "Δt " + (this.currentDt ? (this.currentDt * 1000).toFixed(1) : "—") + " ms");
      this.paintAllRanges();
    }

    setSimulationMeta(sim) {
      if (!sim) return;
      this.currentDt = sim.dt;
      this.setOutput("stepMeta", "Δt " + (sim.dt * 1000).toFixed(2) + " ms");
      this.setOutput("dofMeta", sim.n + " DOF");
    }

    /* ---------------- excitation ---------------- */

    syncExcitation(config, signal) {
      const el = this.el;
      el.excitationMode.value = config.type;
      el.frequency.value = signal.frequency;
      el.intensity.value = signal.pgaG;
      this.setOutput("frequencyValue", CFG.formatHz(signal.frequency, 2));
      this.setOutput("intensityValue", CFG.formatPga(signal.pgaG));
      this.setOutput("pgaNote", CFG.formatNumber(signal.pga, 2) + " m/s² peak");
      this.setOutput("excitationKind", signal.shortLabel);
      this.setOutput("captionPga", CFG.formatNumber(signal.pga, 2) + " m/s²");
      this.setOutput("captionSignal", signal.shortLabel + " · " + CFG.formatHz(signal.frequency, 2));

      const hint = el.freqHint;
      if (config.type === "sweep" && signal.sweep) {
        hint.textContent = "Sweep " + CFG.formatHz(signal.sweep.fmin, 2) + " → " + CFG.formatHz(signal.sweep.fmax, 2);
      } else if (signal.isPreset) {
        hint.textContent = "Scales synthetic content";
      } else {
        hint.textContent = "Dominant frequency";
      }

      const preset = !!signal.isPreset;
      el.signalNote.classList.toggle("is-preset", preset);
      el.signalDescription.textContent = signal.description +
        (config.type === "sweep" && signal.sweep
          ? " Current band: " + CFG.formatHz(signal.sweep.fmin, 2) + " to " + CFG.formatHz(signal.sweep.fmax, 2) + "."
          : "");
      el.presetDisclaimer.hidden = !preset;
      el.excitationCurrent.textContent = CFG.formatHz(signal.instantFrequency(0), 2);

      this.paintAllRanges();
    }

    updateLiveExcitation(signal, time) {
      const f = signal.instantFrequency(time);
      this.setOutput("excitationCurrent", CFG.formatHz(f, 2));
      this.setOutput("metricExcitation", CFG.formatHz(f, 2));
      this.setOutput("captionSignal", signal.shortLabel + " · " + CFG.formatHz(f, 2));
    }

    /* ---------------- TMD ---------------- */

    syncTmd(config, model) {
      const el = this.el;
      const tmd = model.tmd;
      el.tmdToggle.checked = config.tmd.enabled;
      el.tmdMass.value = (config.tmd.massPercent * 100).toFixed(1);
      el.tmdStiffness.value = (config.tmd.stiffness / 1e6).toFixed(1);
      el.tmdDamping.value = Math.round(config.tmd.damping / 1000);

      this.setOutput("tmdMassValue", (config.tmd.massPercent * 100).toFixed(1) + "%");
      this.setOutput("tmdMassNote", CFG.formatMass(tmd.mass) + " · " + (config.tmd.massPercent * 100).toFixed(1) + "%");
      this.setOutput("tmdStiffnessValue", CFG.formatStiffness(config.tmd.stiffness));
      this.setOutput("tmdDampingValue", CFG.formatDampingCoef(config.tmd.damping));
      this.setOutput("tmdReadout", "fd " + CFG.formatHz(tmd.frequency, 2) + " · ζd " + (tmd.dampingRatio * 100).toFixed(0) + "%");
      this.setOutput("tmdTag", config.tmd.enabled ? "On" : "Off");
      this.el.tmdTag.classList.toggle("is-on", config.tmd.enabled);
      this.paintAllRanges();
    }

    /* ---------------- run state ---------------- */

    setRunState(status, sim) {
      const el = this.el;
      const running = status === "running";
      const limit = status === "limit";
      el.startLabel.textContent = running
        ? "Pause simulation"
        : limit
          ? "Restart simulation"
          : sim && sim.t > 0
            ? "Resume simulation"
            : "Start simulation";
      el.startIcon.innerHTML = running ? PAUSE_ICON : PLAY_ICON;
      el.startBtn.classList.toggle("is-running", running);

      let pillStatus = "idle";
      let pillText = "Ready";
      if (running) {
        pillStatus = "running";
        pillText = "Live";
      } else if (limit) {
        pillStatus = "warning";
        pillText = "Limit reached";
      } else if (sim && sim.t > 0) {
        pillStatus = "paused";
        pillText = "Paused";
      }
      el.simStatusPill.dataset.status = pillStatus;
      el.simStatusText.textContent = pillText;
      el.canvasWrap.classList.toggle("is-live", running);

      if (el.hudStatus) {
        el.hudStatus.textContent = running
          ? "Live model · " + (sim ? sim.n : 0) + " DOF"
          : limit
            ? "Model validity cap reached"
            : sim && sim.t > 0
              ? "Simulation paused"
              : "Awaiting excitation";
      }
    }

    updateHud(sim, time, gain, clipped) {
      this.setOutput("hudTime", "t = " + (Number.isFinite(time) ? time : 0).toFixed(2) + " s");
      this.setOutput("hudGain", "visual ×" + Math.max(1, Math.round(gain || 1)) + (clipped ? " · clipped" : ""));
      this.setOutput("hudPeak", "Peak " + CFG.formatDisp(sim ? sim.peakRoof : 0));
    }

    /* ---------------- insights ---------------- */

    renderNaturalFrequencies(model) {
      const chips = this.el.naturalFreqChips;
      chips.innerHTML = "";
      const modes = model.modes.slice(0, 3);
      modes.forEach((mode, index) => {
        const chip = document.createElement("span");
        chip.className = "freq-chip";
        const label = document.createElement("span");
        label.textContent = "f" + (index + 1);
        chip.appendChild(label);
        chip.appendChild(document.createTextNode(CFG.formatHz(mode.frequency, 2)));
        chip.title = "Mode " + (index + 1) + " · period " + (Number.isFinite(mode.period) ? mode.period.toFixed(2) + " s" : "—");
        chips.appendChild(chip);
      });
      this.setOutput("natfreqNote", model.tmd.enabled
        ? "Lowest natural frequencies of the combined structure + damper system."
        : "Lowest natural frequencies of the current shear-frame model.");
    }

    updateInsights(model, sim, signal) {
      const el = this.el;
      const drift = sim ? sim.peakDrift : 0;
      const peakDisp = sim ? sim.peakFloorDisplacement() : 0;
      const excitationHz = signal.instantFrequency(sim ? sim.t : 0);

      let level = "low";
      let label = "LOW";
      let desc = "No motion yet. Peak inter-storey drift will classify the response.";
      if (drift >= CFG.THRESHOLDS.driftHigh) {
        level = "high";
        label = "HIGH";
        desc = "Peak drift meets or exceeds the 0.50% educational threshold.";
      } else if (drift >= CFG.THRESHOLDS.driftLow) {
        level = "moderate";
        label = "MODERATE";
        desc = "Peak drift lies between the 0.20% and 0.50% educational thresholds.";
      } else if (sim && sim.t > 0.02) {
        level = "low";
        label = "LOW";
        desc = "Peak drift is below the 0.20% educational threshold.";
      }

      el.responseCard.dataset.level = level;
      el.responseLevel.textContent = label;
      el.responseDesc.textContent = desc;
      const meterWidth = CFG.clamp((drift / CFG.THRESHOLDS.driftHigh) * 100, 0, 100);
      el.responseMeter.style.width = meterWidth.toFixed(1) + "%";

      this.setOutput("metricDisp", CFG.formatDisp(peakDisp));
      this.setOutput("metricDrift", CFG.formatRatio(drift));
      this.setOutput("metricDamping", model.damping.enabled
        ? "ON · " + (model.damping.targetRatio * 100).toFixed(1) + "%"
        : "OFF · ζ = 0");
      this.setOutput("metricTmd", model.tmd.enabled ? "On · " + CFG.formatMass(model.tmd.mass) : "Off");
      this.setOutput("metricExcitation", CFG.formatHz(excitationHz, 2));

      this.updateResonanceCallout(model, excitationHz, sim);
    }

    updateResonanceCallout(model, excitationHz, sim) {
      const el = this.el;
      let nearest = null;
      let best = Infinity;
      for (const mode of model.modes) {
        if (mode.frequency <= 0) continue;
        const metric = Math.abs(Math.log(excitationHz / mode.frequency));
        if (metric < best) {
          best = metric;
          nearest = mode;
        }
      }

      if (!nearest) return;
      const relative = (excitationHz - nearest.frequency) / nearest.frequency;
      const near = Math.abs(relative) < 0.08;
      el.resonanceCallout.dataset.state = near ? "near" : "far";
      this.setOutput("resonanceTitle", near ? "Near resonance" : "Resonance proximity");
      const modeName = "mode " + (nearest.index + 1) + " (" + CFG.formatHz(nearest.frequency, 2) + ")";
      if (near) {
        el.resonanceText.textContent = "Excitation is within 8% of " + modeName +
          ". Response can amplify strongly" + (sim && sim.isRunning ? " — watch the drift indicator." : ".");
      } else {
        const pct = Math.abs(relative) * 100;
        el.resonanceText.textContent = "Excitation is " + (pct > 200 ? "far from" : pct.toFixed(0) + "% from") + " " + modeName + ".";
      }
    }

    /* ---------------- modes ---------------- */

    renderModeTabs(model, selected) {
      const el = this.el;
      el.modeTabs.innerHTML = "";
      this.setOutput("modeCountTag", model.modes.length + " modes");
      model.modes.forEach((mode, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "mode-tab" + (index === selected ? " is-active" : "");
        button.setAttribute("role", "tab");
        button.setAttribute("aria-selected", index === selected ? "true" : "false");
        button.dataset.mode = String(index);
        button.textContent = String(index + 1);
        button.title = "Mode " + (index + 1) + " · " + CFG.formatHz(mode.frequency, 2);
        el.modeTabs.appendChild(button);
      });
    }

    updateModeInfo(model, selected) {
      const mode = model.modes[selected] || model.modes[0];
      if (!mode) return;
      this.setOutput("modeNumber", (selected + 1) + " of " + model.modes.length);
      this.setOutput("modeFrequency", CFG.formatHz(mode.frequency, 2));
      this.setOutput("modePeriod", Number.isFinite(mode.period) ? mode.period.toFixed(2) + " s" : "—");
      this.setOutput("modeNote", model.tmd.enabled
        ? "Selected mode of the combined structure + damper system; the amber node is the damper."
        : "Mode shapes are normalised displacement patterns of the linear shear model.");
    }

    /* ---------------- comparison metrics ---------------- */

    updateComparisonMetrics(data) {
      const el = this.el;
      const damped = data.dampedPeak || 0;
      const undamped = data.undampedPeak || 0;
      const withTmd = data.tmdWithPeak || 0;
      const withoutTmd = data.tmdWithoutPeak || 0;

      this.setOutput("dampedPeak", CFG.formatDisp(damped));
      this.setOutput("undampedPeak", CFG.formatDisp(undamped));
      this.setOutput("tmdWithPeak", CFG.formatDisp(withTmd));
      this.setOutput("tmdWithoutPeak", CFG.formatDisp(withoutTmd));

      if (undamped > 1e-7) {
        const reduction = ((undamped - damped) / undamped) * 100;
        el.dampingReduction.textContent = (reduction >= 0 ? "" : "+") + Math.abs(reduction).toFixed(1) + "%";
        el.dampingReduction.style.color = reduction >= 0 ? "var(--green)" : "var(--amber)";
      } else {
        el.dampingReduction.textContent = "—";
        el.dampingReduction.style.color = "";
      }

      if (withoutTmd > 1e-7) {
        const reduction = ((withoutTmd - withTmd) / withoutTmd) * 100;
        el.tmdReduction.textContent = (reduction >= 0 ? "" : "+") + Math.abs(reduction).toFixed(1) + "%";
        el.tmdReduction.style.color = reduction >= 0 ? "var(--green)" : "var(--amber)";
      } else {
        el.tmdReduction.textContent = "—";
        el.tmdReduction.style.color = "";
      }

      if (data.dampedRms !== undefined) {
        this.setOutput("dampingRmsNote",
          "RMS amplitude: damped " + CFG.formatDisp(data.dampedRms) +
          " · undamped " + CFG.formatDisp(data.undampedRms) +
          " · all other settings identical." +
          (data.dampingCapped ? " · comparison paused at validity cap." : ""));
      }
      if (data.tmdWithRms !== undefined) {
        const hasTmdData = (data.tmdWithRms || 0) > 1e-6 || (data.tmdWithoutRms || 0) > 1e-6;
        this.setOutput("tmdRmsNote",
          "RMS amplitude: with TMD " + CFG.formatDisp(data.tmdWithRms) +
          " · without " + CFG.formatDisp(data.tmdWithoutRms) + "." +
          (data.tmdEnabled === false && hasTmdData ? " · damper is off in the live view." : "") +
          (data.tmdCapped ? " · comparison paused at validity cap." : ""));
      }
    }

    /* ---------------- chart helpers ---------------- */

    setChartPlaceholders(hasDampingData, hasTmdData) {
      if (this.el.dampingPlaceholder) {
        this.el.dampingPlaceholder.hidden = hasDampingData;
      }
      if (this.el.tmdPlaceholder) {
        this.el.tmdPlaceholder.hidden = hasTmdData;
      }
    }

    setChartUnavailable() {
      if (this.el.resonancePlaceholder) {
        this.el.resonancePlaceholder.textContent = "Chart.js could not load. The simulation and canvas still work.";
        this.el.resonancePlaceholder.hidden = false;
      }
      if (this.el.dampingPlaceholder) {
        this.el.dampingPlaceholder.textContent = "Charts are unavailable because Chart.js did not load.";
        this.el.dampingPlaceholder.hidden = false;
      }
      if (this.el.tmdPlaceholder) {
        this.el.tmdPlaceholder.textContent = "Charts are unavailable because Chart.js did not load.";
        this.el.tmdPlaceholder.hidden = false;
      }
    }

    setScaleUI(scale) {
      for (const button of this.el.scaleButtons) {
        button.classList.toggle("is-active", button.dataset.scale === scale);
      }
    }

    setResonanceNote(text) {
      this.setOutput("resonanceNote", text);
    }

    updateTmdPlaceholder(enabled, hasData) {
      if (this.el.tmdPlaceholder) this.el.tmdPlaceholder.hidden = hasData;
    }

    toast(message, isError) {
      const el = this.el.toast;
      if (!el) return;
      el.textContent = message;
      el.classList.toggle("is-error", !!isError);
      el.classList.add("is-visible");
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.remove("is-visible"), 4200);
    }
  }

  NS.UI = UI;
})(window.ShakeSafe = window.ShakeSafe || {});
