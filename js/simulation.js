/* ============================================================
   ShakeSafe — time-domain simulation

   State-space form:
       y = [x; ẋ]
       ẏ = [ẋ; M⁻¹(F(t) − Cẋ − Kx)]

   Classical fourth-order Runge–Kutta with a fixed step chosen from
   the highest natural frequency of the current model.
   ============================================================ */

(function (NS) {
  "use strict";

  const CFG = NS.Config;
  const MU = NS.MathUtils;

  class Simulation {
    constructor(model, signal) {
      this.model = model;
      this.signal = signal;
      this.n = model.nDof;
      this.n2 = this.n * 2;
      this.masses = model.masses.slice();
      this.Minv = this.masses.map((m) => 1 / m);
      this.K = MU.flatten(model.K);
      this.C = MU.flatten(model.C);

      // RK4 stability: keep at least ~40 steps per shortest period.
      const omegaMax = Math.max(model.maxOmega, 1e-6);
      this.dt = CFG.clamp(0.25 / omegaMax, 0.0004, 0.002);
      this.maxStepsPerFrame = 120;
      this.sampleInterval = 1 / 30;
      this.traceWindow = 20;

      this.y = new Float64Array(this.n2);
      this._tmp = new Float64Array(this.n2);
      this._k1 = new Float64Array(this.n2);
      this._k2 = new Float64Array(this.n2);
      this._k3 = new Float64Array(this.n2);
      this._k4 = new Float64Array(this.n2);

      this.currentDrifts = new Float64Array(model.floors);
      this.reset();
    }

    reset() {
      this.y.fill(0);
      this.t = 0;
      this.pending = 0;
      this.sampleAccumulator = 0;
      this.trace = [];
      this.peakFloorDisp = new Array(this.model.floors).fill(0);
      this.peakRoof = 0;
      this.peakDrift = 0;
      this.currentRoof = 0;
      this.currentAg = 0;
      this.currentDrifts.fill(0);
      this.maxAnyDisp = 0;
      this.limitExceeded = false;
      this.limitMessage = "";
      this.status = "idle";
      this.running = false;
    }

    setRunning(running) {
      if (running) {
        if (this.status === "limit") return;
        this.running = true;
        this.status = "running";
      } else {
        this.running = false;
        this.status = this.t > 0 ? "paused" : "idle";
      }
    }

    get isRunning() {
      return this.running;
    }

    _derivative(y, out, ag) {
      const n = this.n;
      const K = this.K;
      const C = this.C;
      const masses = this.masses;

      for (let i = 0; i < n; i++) out[i] = y[n + i];

      for (let i = 0; i < n; i++) {
        let force = -masses[i] * ag;
        const row = i * n;
        for (let j = 0; j < n; j++) {
          force -= K[row + j] * y[j] + C[row + j] * y[n + j];
        }
        out[n + i] = force / masses[i];
      }
    }

    _rk4Step() {
      const dt = this.dt;
      const n2 = this.n2;
      const y = this.y;
      const tmp = this._tmp;
      const k1 = this._k1;
      const k2 = this._k2;
      const k3 = this._k3;
      const k4 = this._k4;
      const t = this.t;
      const signal = this.signal;

      const ag1 = signal.acceleration(t);
      const ag2 = signal.acceleration(t + dt / 2);
      const ag3 = ag2; // same midpoint acceleration (autonomous forcing evaluation)
      const ag4 = signal.acceleration(t + dt);

      this._derivative(y, k1, ag1);
      for (let i = 0; i < n2; i++) tmp[i] = y[i] + 0.5 * dt * k1[i];

      this._derivative(tmp, k2, ag2);
      for (let i = 0; i < n2; i++) tmp[i] = y[i] + 0.5 * dt * k2[i];

      this._derivative(tmp, k3, ag3);
      for (let i = 0; i < n2; i++) tmp[i] = y[i] + dt * k3[i];

      this._derivative(tmp, k4, ag4);
      for (let i = 0; i < n2; i++) {
        y[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      }

      this.t += dt;
      this.currentAg = ag4;
      this._updateStats();
    }

    _updateStats() {
      const floors = this.model.floors;
      const y = this.y;
      let maxAbs = 0;

      for (let i = 0; i < this.n; i++) {
        const abs = Math.abs(y[i]);
        if (abs > maxAbs) maxAbs = abs;
      }
      this.maxAnyDisp = maxAbs;

      let previous = 0;
      for (let i = 0; i < floors; i++) {
        const x = y[i];
        const abs = Math.abs(x);
        if (abs > this.peakFloorDisp[i]) this.peakFloorDisp[i] = abs;

        const drift = Math.abs((x - previous) / this.model.storeyHeight);
        this.currentDrifts[i] = (x - previous) / this.model.storeyHeight;
        if (drift > this.peakDrift) this.peakDrift = drift;
        previous = x;
      }

      this.currentRoof = y[this.model.roofIndex];
      const roofAbs = Math.abs(this.currentRoof);
      if (roofAbs > this.peakRoof) this.peakRoof = roofAbs;

      this.sampleAccumulator += this.dt;
      if (this.sampleAccumulator >= this.sampleInterval) {
        this.sampleAccumulator = 0;
        this.trace.push([this.t, this.currentRoof]);
        const cutoff = this.t - this.traceWindow;
        while (this.trace.length && this.trace[0][0] < cutoff) this.trace.shift();
      }

      if (!Number.isFinite(maxAbs)) {
        this.running = false;
        this.status = "limit";
        this.limitExceeded = true;
        this.limitMessage = "The integration produced a non-finite value. Try more damping or a lower intensity.";
        return;
      }

      if (maxAbs > CFG.MAX_RELATIVE_DISP) {
        this.running = false;
        this.status = "limit";
        this.limitExceeded = true;
        this.limitMessage =
          "Relative displacement exceeded the model validity cap of " +
          CFG.MAX_RELATIVE_DISP.toFixed(0) +
          " m. The run was paused; increase damping or reduce intensity.";
      }
    }

    /**
     * Advance by a wall-clock interval using fixed internal steps.
     * Excess backlog is bounded so the page cannot spiral.
     */
    advance(frameDt) {
      if (!this.running) return;
      const dt = this.dt;
      this.pending += CFG.clamp(frameDt, 0, 0.05);

      let steps = 0;
      while (this.pending >= dt && steps < this.maxStepsPerFrame) {
        this._rk4Step();
        this.pending -= dt;
        steps++;
        if (!this.running) break;
      }

      // If the machine cannot keep up, discard only the extreme backlog.
      if (this.pending > dt * 40) this.pending = dt * 40;
    }

    peakFloorDisplacement() {
      let peak = 0;
      for (const v of this.peakFloorDisp) peak = Math.max(peak, v);
      return peak;
    }

    rmsRoofDisplacement() {
      if (!this.trace.length) return 0;
      let sum = 0;
      for (const sample of this.trace) sum += sample[1] * sample[1];
      return Math.sqrt(sum / this.trace.length);
    }

    recentTrace(windowSeconds) {
      const win = windowSeconds || 12;
      if (!this.trace.length) return [];
      const cutoff = Math.max(0, this.t - win);
      return this.trace.filter((sample) => sample[0] >= cutoff);
    }

    get dofDescription() {
      return this.model.nDof + " DOF";
    }
  }

  NS.Simulation = Simulation;
})(window.ShakeSafe = window.ShakeSafe || {});
