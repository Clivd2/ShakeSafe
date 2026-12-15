/* ============================================================
   ShakeSafe — Chart.js views
   ============================================================ */

(function (NS) {
  "use strict";

  const CFG = NS.Config;
  // Two palettes: warm-paper (day) and the original dark data-viz palette (night).
  const DAY_COLORS = {
    cyan: "#1f7a8c",
    cyanSoft: "rgba(31, 122, 140, 0.12)",
    amber: "#c2711f",
    amberSoft: "rgba(194, 113, 31, 0.09)",
    grid: "rgba(92, 81, 68, 0.09)",
    zeroLine: "rgba(92, 81, 68, 0.28)",
    text: "#6b5f50",
    axisTitle: "rgba(92, 81, 68, 0.78)",
    markerLine: "rgba(92, 81, 68, 0.28)",
    markerText: "rgba(92, 81, 68, 0.78)",
    pointBorder: "#faf7f0",
    tooltipBg: "rgba(43, 38, 31, 0.95)",
    tooltipBorder: "rgba(180, 83, 36, 0.45)",
    tooltipTitle: "#fbf6ec",
    tooltipBody: "#e2d7c6"
  };
  const NIGHT_COLORS = {
    cyan: "#22d3ee",
    cyanSoft: "rgba(34, 211, 238, 0.10)",
    amber: "#f5a524",
    amberSoft: "rgba(245, 165, 36, 0.08)",
    grid: "rgba(148, 178, 214, 0.075)",
    zeroLine: "rgba(148, 178, 214, 0.22)",
    text: "#8ea6c4",
    axisTitle: "rgba(148, 178, 214, 0.82)",
    markerLine: "rgba(148, 178, 214, 0.28)",
    markerText: "rgba(160, 186, 218, 0.82)",
    pointBorder: "#081222",
    tooltipBg: "rgba(5, 12, 22, 0.96)",
    tooltipBorder: "rgba(34, 211, 238, 0.28)",
    tooltipTitle: "#dff9ff",
    tooltipBody: "#a6bdd7"
  };
  let COLORS = Object.assign({}, DAY_COLORS);

  let pluginRegistered = false;

  function installChartDefaults() {
    if (!window.Chart) return;
    if (!pluginRegistered) {
      const Chart = window.Chart;
      // The UMD build exposes components but does not auto-register them in
      // this environment; register exactly what these charts use.
      const components = [
        Chart.LineController,
        Chart.ScatterController,
        Chart.LineElement,
        Chart.PointElement,
        Chart.LinearScale,
        Chart.LogarithmicScale,
        Chart.Filler,
        Chart.Tooltip,
        Chart.Legend,
        Chart.Title
      ].filter(Boolean);
      Chart.register(...components);

      Chart.register({
        id: "naturalFrequencyMarkers",
        afterDatasetsDraw(chart, args, opts) {
          if (!opts || !Array.isArray(opts.frequencies) || !opts.frequencies.length) return;
          const { ctx, chartArea, scales } = chart;
          const xScale = scales.x;
          if (!xScale || !chartArea) return;
          ctx.save();
          ctx.font = "600 7px Inter, sans-serif";
          ctx.textAlign = "center";
          opts.frequencies.forEach((entry, index) => {
            const px = xScale.getPixelForValue(entry.f);
            if (px < chartArea.left + 2 || px > chartArea.right - 2) return;
            ctx.strokeStyle = COLORS.markerLine;
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 4]);
            ctx.beginPath();
            ctx.moveTo(px, chartArea.top + 12);
            ctx.lineTo(px, chartArea.bottom);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = COLORS.markerText;
            const y = chartArea.top + 8 + (index % 2) * 9;
            ctx.fillText(entry.label, px, y);
          });
          ctx.restore();
        }
      });
      pluginRegistered = true;
    }

    const Chart = window.Chart;
    Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
    Chart.defaults.font.size = 9;
    Chart.defaults.color = COLORS.text;
    Chart.defaults.borderColor = COLORS.grid;
    Chart.defaults.animation = false;
    Chart.defaults.plugins.tooltip.backgroundColor = COLORS.tooltipBg;
    Chart.defaults.plugins.tooltip.borderColor = COLORS.tooltipBorder;
    Chart.defaults.plugins.tooltip.borderWidth = 1;
    Chart.defaults.plugins.tooltip.titleColor = COLORS.tooltipTitle;
    Chart.defaults.plugins.tooltip.bodyColor = COLORS.tooltipBody;
    Chart.defaults.plugins.tooltip.titleFont = { size: 9, weight: "600" };
    Chart.defaults.plugins.tooltip.bodyFont = { size: 9 };
    Chart.defaults.plugins.tooltip.padding = 8;
    Chart.defaults.plugins.tooltip.cornerRadius = 6;
    Chart.defaults.plugins.tooltip.displayColors = true;
    Chart.defaults.plugins.tooltip.boxPadding = 3;
  }

  function formatAxisMm(value) {
    if (!Number.isFinite(value)) return "—";
    const abs = Math.abs(value);
    if (abs === 0) return "0";
    // Values are millimetres; keep one unit system so the axis title is honest.
    if (abs >= 10000) return (value / 1000).toFixed(0) + "k";
    if (abs >= 1000) return (value / 1000).toFixed(1) + "k";
    if (abs >= 10) return value.toFixed(0);
    if (abs >= 1) return value.toFixed(1);
    if (abs >= 0.1) return value.toFixed(2);
    return value.toFixed(3);
  }

  function tooltipMm(value) {
    if (!Number.isFinite(value)) return "—";
    if (value >= 1000) return (value / 1000).toFixed(2) + " m";
    if (value >= 10) return value.toFixed(1) + " mm";
    return value.toFixed(2) + " mm";
  }

  class ChartManager {
    constructor() {
      this.available = !!window.Chart;
      this.resonance = null;
      this.damping = null;
      this.tmd = null;
      this.resonanceCanvas = null;
      this.dampingCanvas = null;
      this.tmdCanvas = null;
      this.spectrum = null;
      this.modeLabels = [];
      this.scale = "log";
      this._lastDampingKey = "";
      this._lastTmdKey = "";
      this.night = document.body.classList.contains("theme-night");
      this.themeBound = false;
    }

    init() {
      this.resonanceCanvas = document.getElementById("resonanceChart");
      this.dampingCanvas = document.getElementById("dampingChart");
      this.tmdCanvas = document.getElementById("tmdChart");
      if (!this.available) return false;
      COLORS = this.night ? NIGHT_COLORS : DAY_COLORS;
      installChartDefaults();
      this._buildTimeChart("damping");
      this._buildTimeChart("tmd");
      if (!this.themeBound) {
        this.themeBound = true;
        window.addEventListener("shakesafe:theme", (event) => {
          const night = event && event.detail
            ? !!event.detail.night
            : document.body.classList.contains("theme-night");
          this.setTheme(night);
        });
      }
      return true;
    }

    // Repaint every chart with the palette for the active theme.
    setTheme(night) {
      const next = !!night;
      const palette = next ? NIGHT_COLORS : DAY_COLORS;
      const changed = this.night !== next || COLORS !== palette;
      this.night = next;
      COLORS = palette;
      if (!this.available) return;
      installChartDefaults();
      if (changed && this.spectrum) this._renderResonance();
      for (const chart of [this.damping, this.tmd]) {
        if (!chart) continue;
        chart.data.datasets[0].borderColor = COLORS.cyan;
        chart.data.datasets[1].borderColor = COLORS.amber;
        const scales = chart.options.scales;
        scales.x.grid.color = COLORS.grid;
        scales.x.ticks.color = COLORS.text;
        scales.y.grid.color = (context) =>
          context.tick && context.tick.value === 0 ? COLORS.zeroLine : COLORS.grid;
        scales.y.ticks.color = COLORS.text;
        if (scales.y.title) scales.y.title.color = COLORS.axisTitle;
        chart.update("none");
      }
    }

    setScale(scale) {
      this.scale = scale === "linear" ? "linear" : "log";
      if (this.spectrum) this._renderResonance();
    }

    updateResonance(spectrum, modeLabels) {
      this.spectrum = spectrum;
      this.modeLabels = modeLabels || [];
      if (!this.available) return;
      this._renderResonance();
    }

    _renderResonance() {
      if (!this.available || !this.resonanceCanvas || !this.spectrum) return;
      const spectrum = this.spectrum;
      if (this.resonance) {
        this.resonance.destroy();
        this.resonance = null;
      }

      const allValues = spectrum.points.map((p) => p.mm).concat(spectrum.peaks.map((p) => p.mm));
      let maxValue = Math.max(0.1, ...allValues.filter((v) => Number.isFinite(v)));
      let minPositive = Number.POSITIVE_INFINITY;
      for (const p of spectrum.points) {
        if (p.mm > 0 && p.mm < minPositive) minPositive = p.mm;
      }
      if (!Number.isFinite(minPositive)) minPositive = 0.01;

      let yMin;
      let yMax;
      if (this.scale === "log") {
        yMin = Math.max(1e-4, Math.pow(10, Math.floor(Math.log10(minPositive * 0.8))));
        yMax = Math.min(1e5, Math.pow(10, Math.ceil(Math.log10(maxValue * 1.3))));
        if (yMax / yMin > 1e5) yMin = yMax / 1e5;
      } else {
        yMin = 0;
        yMax = Math.min(100000, Math.max(1, maxValue * 1.12));
      }

      const frequencies = spectrum.naturalFrequencies.map((f, i) => ({ f, label: "f" + (i + 1) }));
      const self = this;

      this.resonance = new window.Chart(this.resonanceCanvas.getContext("2d"), {
        type: "line",
        data: {
          datasets: [
            {
              label: "Roof displacement",
              data: spectrum.points.map((p) => ({ x: p.f, y: p.mm })),
              borderColor: COLORS.cyan,
              backgroundColor: COLORS.cyanSoft,
              borderWidth: 1.8,
              pointRadius: 0,
              pointHoverRadius: 3,
              tension: 0.08,
              fill: true,
              order: 2
            },
            {
              label: "Resonance peak",
              data: spectrum.peaks.map((p) => ({ x: p.f, y: p.mm })),
              showLine: false,
              pointRadius: 3.4,
              pointHoverRadius: 5,
              pointBackgroundColor: COLORS.amber,
              pointBorderColor: COLORS.pointBorder,
              pointBorderWidth: 1.5,
              order: 1
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: { mode: "nearest", intersect: false },
          layout: { padding: { top: 8, right: 6, left: 0, bottom: 0 } },
          plugins: {
            legend: { display: false },
            naturalFrequencyMarkers: { frequencies },
            tooltip: {
              callbacks: {
                title(items) {
                  if (!items.length) return "";
                  const x = items[0].parsed.x;
                  return Number.isFinite(x) ? x.toFixed(2) + " Hz" : "";
                },
                label(item) {
                  const value = item.parsed.y;
                  const datasetLabel = item.dataset.label;
                  const text = datasetLabel + ": " + tooltipMm(value);
                  if (datasetLabel === "Resonance peak") {
                    return text + " · natural frequency";
                  }
                  return text;
                }
              }
            }
          },
          scales: {
            x: {
              type: "linear",
              min: spectrum.fMin,
              max: spectrum.fMax,
              grid: { color: COLORS.grid, drawTicks: false },
              border: { display: false },
              ticks: {
                color: COLORS.text,
                font: { size: 8 },
                maxTicksLimit: 11,
                padding: 4,
                callback(value) {
                  if (value === 0) return "0";
                  return Number(value).toFixed(value < 1 ? 1 : 0);
                }
              },
              title: {
                display: true,
                text: "Excitation frequency (Hz)",
                color: COLORS.axisTitle,
                font: { size: 8 },
                padding: { top: 2, bottom: 0 }
              }
            },
            y: {
              type: this.scale === "log" ? "logarithmic" : "linear",
              min: yMin,
              max: yMax,
              grid: { color: COLORS.grid, drawTicks: false },
              border: { display: false },
              ticks: {
                color: COLORS.text,
                font: { size: 8 },
                maxTicksLimit: 7,
                padding: 4,
                callback(value) {
                  return formatAxisMm(Number(value));
                }
              },
              title: {
                display: true,
                text: this.scale === "log" ? "Roof displacement amplitude · log scale (mm)" : "Roof displacement amplitude (mm)",
                color: COLORS.axisTitle,
                font: { size: 8 },
                padding: { bottom: 0 }
              }
            }
          }
        }
      });
    }

    _buildTimeChart(kind) {
      const canvas = kind === "damping" ? this.dampingCanvas : this.tmdCanvas;
      if (!canvas) return;
      const isDamping = kind === "damping";
      const chart = new window.Chart(canvas.getContext("2d"), {
        type: "line",
        data: {
          datasets: [
            {
              label: isDamping ? "Damped" : "With TMD",
              data: [],
              borderColor: isDamping ? COLORS.cyan : COLORS.cyan,
              backgroundColor: "transparent",
              borderWidth: 1.5,
              pointRadius: 0,
              pointHoverRadius: 2.5,
              tension: 0.12,
              fill: false,
              spanGaps: true
            },
            {
              label: isDamping ? "Undamped" : "Without TMD",
              data: [],
              borderColor: isDamping ? COLORS.amber : COLORS.amber,
              backgroundColor: "transparent",
              borderWidth: 1.2,
              pointRadius: 0,
              pointHoverRadius: 2.5,
              tension: 0.12,
              fill: false,
              spanGaps: true
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: { mode: "nearest", intersect: false },
          layout: { padding: { top: 4, right: 6, left: 0, bottom: 0 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title(items) {
                  if (!items.length) return "";
                  const t = items[0].parsed.x;
                  return Number.isFinite(t) ? "t = " + t.toFixed(2) + " s" : "";
                },
                label(item) {
                  return item.dataset.label + ": " + tooltipMm(item.parsed.y);
                }
              }
            }
          },
          scales: {
            x: {
              type: "linear",
              min: 0,
              max: 12,
              grid: { color: COLORS.grid, drawTicks: false },
              border: { display: false },
              ticks: {
                color: COLORS.text,
                font: { size: 8 },
                maxTicksLimit: 7,
                padding: 3,
                callback(value) {
                  return Number(value).toFixed(0) + "s";
                }
              }
            },
            y: {
              type: "linear",
              grid: {
                color(context) {
                  return context.tick && context.tick.value === 0
                    ? COLORS.zeroLine
                    : COLORS.grid;
                },
                drawTicks: false
              },
              border: { display: false },
              ticks: {
                color: COLORS.text,
                font: { size: 8 },
                maxTicksLimit: 5,
                padding: 3,
                includeBounds: false,
                callback(value) {
                  return formatAxisMm(Number(value));
                }
              },
              title: {
                display: true,
                text: "Roof disp. (mm)",
                color: COLORS.axisTitle,
                font: { size: 7.5 },
                padding: { bottom: 0 }
              }
            }
          }
        }
      });
      if (kind === "damping") this.damping = chart;
      else this.tmd = chart;
    }

    _updateTimeChart(chart, firstTrace, secondTrace, tNow) {
      if (!this.available || !chart) return;
      const windowSeconds = 12;
      const start = Math.max(0, tNow - windowSeconds);
      const end = Math.max(windowSeconds, tNow + 0.15);

      const mapTrace = (trace) =>
        trace
          .filter((sample) => sample[0] >= start - 0.01)
          .map((sample) => ({ x: sample[0], y: sample[1] * 1000 }));

      const first = mapTrace(firstTrace || []);
      const second = mapTrace(secondTrace || []);
      chart.data.datasets[0].data = first;
      chart.data.datasets[1].data = second;

      let peak = 0;
      for (const p of first) peak = Math.max(peak, Math.abs(p.y));
      for (const p of second) peak = Math.max(peak, Math.abs(p.y));
      const span = Math.max(0.05, peak * 1.18);
      chart.options.scales.y.min = -span;
      chart.options.scales.y.max = span;
      chart.options.scales.x.min = start;
      chart.options.scales.x.max = end;
      chart.update("none");
    }

    updateComparisonCharts(dampedTrace, undampedTrace, withTmdTrace, withoutTmdTrace, tNow) {
      this._updateTimeChart(this.damping, dampedTrace, undampedTrace, tNow);
      this._updateTimeChart(this.tmd, withTmdTrace, withoutTmdTrace, tNow);
    }
  }

  NS.ChartManager = ChartManager;
})(window.ShakeSafe = window.ShakeSafe || {});
