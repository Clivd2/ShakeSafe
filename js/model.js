/* ============================================================
   ShakeSafe — structural model construction

   Idealisation
   ------------
   N storeys, one lateral degree of freedom per floor, lumped mass
   m at every floor and a linear storey shear stiffness k. The base
   is fixed. A tuned mass damper, when present, adds one further
   degree of freedom attached to the roof.

       M ẍ + C ẋ + K x = −M 1 a_g(t)

   Internally everything is SI: kg, N/m, N·s/m, m, s.
   ============================================================ */

(function (NS) {
  "use strict";

  const MU = NS.MathUtils;
  const CFG = NS.Config;

  function finitePositive(value, label) {
    if (!CFG.isFiniteNumber(value) || value <= 0) {
      throw new Error("Invalid " + label + ".");
    }
    return value;
  }

  function shearMatrices(floors, mass, stiffness) {
    const M = MU.zeros(floors);
    const K = MU.zeros(floors);
    for (let i = 0; i < floors; i++) {
      M[i][i] = mass;
      K[i][i] = i < floors - 1 ? 2 * stiffness : stiffness;
      if (i > 0) {
        K[i][i - 1] = -stiffness;
        K[i - 1][i] = -stiffness;
      }
    }
    return { M, K };
  }

  /**
   * Solve the undamped symmetric eigenproblem K φ = ω² M φ.
   * Uses the transform A = M^(-1/2) K M^(-1/2), then back-transforms
   * eigenvectors and mass-normalises them: φᵀ M φ = 1.
   */
  function solveModes(M, K) {
    const n = M.length;
    const invSqrtM = new Array(n);
    for (let i = 0; i < n; i++) {
      const mi = M[i][i];
      if (!(mi > 0) || !Number.isFinite(mi)) {
        throw new Error("Mass matrix must be positive definite.");
      }
      invSqrtM[i] = 1 / Math.sqrt(mi);
    }

    const A = MU.zeros(n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        A[i][j] = K[i][j] * invSqrtM[i] * invSqrtM[j];
      }
    }
    // Guard against round-off asymmetry before the eigen solve.
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const avg = 0.5 * (A[i][j] + A[j][i]);
        A[i][j] = avg;
        A[j][i] = avg;
      }
    }

    const eigens = MU.symmetricEigen(A);
    if (!eigens || eigens.values.length !== n) {
      throw new Error("Eigenvalue solution did not return a complete set of modes.");
    }

    const modes = [];
    for (let r = 0; r < n; r++) {
      let lambda = eigens.values[r];
      if (!Number.isFinite(lambda)) {
        throw new Error("Non-finite eigenvalue encountered.");
      }
      // Tiny negative eigenvalues are numerical round-off for a PSD matrix.
      if (lambda < 0 && lambda > -1e-9) lambda = 0;
      if (lambda < 0) throw new Error("Stiffness matrix is not positive semi-definite.");

      const omega = Math.sqrt(lambda);
      const raw = eigens.vectors[r];
      const phi = new Array(n);
      for (let i = 0; i < n; i++) phi[i] = raw[i] * invSqrtM[i];

      // Mass-normalise: φᵀ M φ = 1.
      let modalMass = 0;
      for (let i = 0; i < n; i++) modalMass += M[i][i] * phi[i] * phi[i];
      if (!(modalMass > 0) || !Number.isFinite(modalMass)) {
        throw new Error("Mode normalisation failed.");
      }
      const scale = 1 / Math.sqrt(modalMass);
      for (let i = 0; i < n; i++) phi[i] *= scale;

      // Consistent sign convention: largest component positive.
      let largest = 0;
      for (let i = 1; i < n; i++) {
        if (Math.abs(phi[i]) > Math.abs(phi[largest])) largest = i;
      }
      if (phi[largest] < 0) {
        for (let i = 0; i < n; i++) phi[i] = -phi[i];
      }

      // Modal participation factor Γ_r = φᵀ M 1.
      let participation = 0;
      for (let i = 0; i < n; i++) participation += phi[i] * M[i][i];

      modes.push({
        index: r,
        omega,
        frequency: omega / (2 * Math.PI),
        period: omega > 1e-12 ? (2 * Math.PI) / omega : Infinity,
        shape: phi,
        participation,
        dampingRatio: 0,
        peakFactor: 0
      });
    }

    modes.sort((a, b) => a.omega - b.omega);
    modes.forEach((mode, i) => (mode.index = i));
    return modes;
  }

  /**
   * Build a complete model from a plain configuration object.
   */
  function build(input) {
    const floors = Math.round(CFG.clamp(
      CFG.isFiniteNumber(input.floors) ? input.floors : CFG.DEFAULTS.floors,
      CFG.LIMITS.floors[0],
      CFG.LIMITS.floors[1]
    ));
    const mass = finitePositive(input.massPerFloor, "floor mass");
    const stiffness = finitePositive(input.storeyStiffness, "storey stiffness");
    const storeyHeight = finitePositive(input.storeyHeight || CFG.STOREY_HEIGHT, "storey height");
    const targetDamping = CFG.clamp(
      CFG.isFiniteNumber(input.dampingRatio) ? input.dampingRatio : CFG.DEFAULTS.dampingRatio,
      CFG.LIMITS.dampingRatio[0],
      CFG.LIMITS.dampingRatio[1]
    );
    const dampingEnabled = input.dampingEnabled !== false;

    const tmdInput = input.tmd || {};
    const tmdMassPercent = CFG.clamp(
      CFG.isFiniteNumber(tmdInput.massPercent) ? tmdInput.massPercent : CFG.DEFAULTS.tmd.massPercent,
      CFG.LIMITS.tmdMassPercent[0],
      CFG.LIMITS.tmdMassPercent[1]
    );
    const tmdMass = floors * mass * tmdMassPercent;
    const tmdEnabled = !!tmdInput.enabled && tmdMass > 0;
    const tmdStiffness = CFG.clamp(
      CFG.isFiniteNumber(tmdInput.stiffness) ? tmdInput.stiffness : CFG.DEFAULTS.tmd.stiffness,
      CFG.LIMITS.tmdStiffness[0],
      CFG.LIMITS.tmdStiffness[1]
    );
    const tmdDamping = CFG.clamp(
      CFG.isFiniteNumber(tmdInput.damping) ? tmdInput.damping : CFG.DEFAULTS.tmd.damping,
      CFG.LIMITS.tmdDamping[0],
      CFG.LIMITS.tmdDamping[1]
    );

    const buildingMass = floors * mass;
    const height = floors * storeyHeight;
    const nDof = floors + (tmdEnabled ? 1 : 0);
    const roofIndex = floors - 1;
    const tmdIndex = tmdEnabled ? floors : -1;

    // ---- Building-only matrices (used for Rayleigh damping and modal data)
    const building = shearMatrices(floors, mass, stiffness);
    const buildingModes = solveModes(building.M, building.K);

    // ---- Full mass and stiffness matrices
    const M = MU.zeros(nDof);
    const K = MU.zeros(nDof);
    const masses = new Array(nDof);
    for (let i = 0; i < floors; i++) {
      masses[i] = mass;
      for (let j = 0; j < floors; j++) {
        M[i][j] = building.M[i][j];
        K[i][j] = building.K[i][j];
      }
    }
    if (tmdEnabled) {
      masses[floors] = tmdMass;
      M[floors][floors] = tmdMass;
      K[roofIndex][roofIndex] += tmdStiffness;
      K[tmdIndex][tmdIndex] += tmdStiffness;
      K[roofIndex][tmdIndex] -= tmdStiffness;
      K[tmdIndex][roofIndex] -= tmdStiffness;
    }

    // ---- Rayleigh damping from ω1 and ωN of the building alone.
    // C = aM + bK gives ζ_r = a/(2ω_r) + bω_r/2.
    let rayleighA = 0;
    let rayleighB = 0;
    if (dampingEnabled && targetDamping > 0) {
      const w1 = buildingModes[0].omega;
      const wN = buildingModes[floors - 1].omega;
      if (w1 > 0 && wN > 0) {
        rayleighA = (2 * targetDamping * w1 * wN) / (w1 + wN);
        rayleighB = (2 * targetDamping) / (w1 + wN);
      }
    }

    const C = MU.zeros(nDof);
    for (let i = 0; i < floors; i++) {
      for (let j = 0; j < floors; j++) {
        C[i][j] = rayleighA * building.M[i][j] + rayleighB * building.K[i][j];
      }
    }
    if (tmdEnabled) {
      C[roofIndex][roofIndex] += tmdDamping;
      C[tmdIndex][tmdIndex] += tmdDamping;
      C[roofIndex][tmdIndex] -= tmdDamping;
      C[tmdIndex][roofIndex] -= tmdDamping;
    }

    // ---- Full model eigen-solution (includes the TMD DOF if present)
    const modes = solveModes(M, K);

    // Modal damping ratios ζ_r = φᵀ C φ / (2 ω_r) for mass-normalised modes.
    for (const mode of modes) {
      if (mode.omega <= 1e-12) {
        mode.dampingRatio = 0;
        continue;
      }
      let q = 0;
      const n = nDof;
      for (let i = 0; i < n; i++) {
        let row = 0;
        for (let j = 0; j < n; j++) row += C[i][j] * mode.shape[j];
        q += mode.shape[i] * row;
      }
      mode.dampingRatio = Math.max(0, q / (2 * mode.omega));
    }

    const maxOmega = modes.reduce((mx, m) => Math.max(mx, m.omega), 0);

    return {
      floors,
      massPerFloor: mass,
      storeyStiffness: stiffness,
      storeyHeight,
      height,
      nDof,
      masses,
      M,
      K,
      C,
      buildingM: building.M,
      buildingK: building.K,
      buildingModes,
      modes,
      frequencies: modes.map((m) => m.frequency),
      damping: {
        enabled: dampingEnabled,
        targetRatio: targetDamping,
        rayleighA,
        rayleighB
      },
      tmd: {
        enabled: tmdEnabled,
        mass: tmdMass,
        massPercent: tmdMassPercent,
        stiffness: tmdStiffness,
        damping: tmdDamping,
        index: tmdIndex,
        // Report the standalone damper properties even while it is switched
        // off, so the sliders and readout always describe one consistent device.
        frequency: tmdMass > 0 ? Math.sqrt(tmdStiffness / tmdMass) / (2 * Math.PI) : 0,
        dampingRatio: tmdMass > 0 && tmdStiffness > 0
          ? tmdDamping / (2 * Math.sqrt(tmdStiffness * tmdMass))
          : 0
      },
      buildingMass,
      totalMass: buildingMass + (tmdEnabled ? tmdMass : 0),
      roofIndex,
      maxOmega,
      maxFrequency: maxOmega / (2 * Math.PI)
    };
  }

  /**
   * Storey drifts for a displacement vector: [x0, x1-x0, ...] / h.
   * The first entry is the ground-storey drift.
   */
  function driftRatios(model, displacement) {
    const out = new Array(model.floors);
    let previous = 0;
    for (let i = 0; i < model.floors; i++) {
      const x = displacement[i];
      out[i] = (x - previous) / model.storeyHeight;
      previous = x;
    }
    return out;
  }

  NS.Model = {
    build,
    solveModes,
    shearMatrices,
    driftRatios
  };
})(window.ShakeSafe = window.ShakeSafe || {});
