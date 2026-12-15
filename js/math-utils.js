/* ============================================================
   ShakeSafe — matrix helpers and symmetric eigen-solver
   ============================================================ */

(function (NS) {
  "use strict";

  function zeros(rows, cols) {
    const c = cols === undefined ? rows : cols;
    const out = new Array(rows);
    for (let i = 0; i < rows; i++) out[i] = new Array(c).fill(0);
    return out;
  }

  function identity(n) {
    const out = zeros(n);
    for (let i = 0; i < n; i++) out[i][i] = 1;
    return out;
  }

  function cloneMatrix(A) {
    return A.map((row) => row.slice());
  }

  function cloneVector(v) {
    return v.slice();
  }

  function flatten(A) {
    const n = A.length;
    const out = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) out[i * n + j] = A[i][j];
    }
    return out;
  }

  function dot(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
  }

  function norm(a) {
    return Math.sqrt(dot(a, a));
  }

  function toReal(value) {
    if (typeof value === "number") return value;
    if (value && typeof value.re === "number") return value.re;
    if (value && typeof value.toNumber === "function") return value.toNumber();
    const n = Number(value);
    return Number.isFinite(n) ? n : NaN;
  }

  function imaginaryMagnitude(value) {
    if (value && typeof value.im === "number") return Math.abs(value.im);
    return 0;
  }

  /**
   * Jacobi rotation fallback for real symmetric matrices.
   * Returns eigenvalues ascending and eigenvectors as columns.
   */
  function jacobiEigen(Ain, maxIterations) {
    const n = Ain.length;
    const A = cloneMatrix(Ain);
    const V = identity(n);
    const maxIter = maxIterations || 100 * n * n;
    let scale = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) scale = Math.max(scale, Math.abs(A[i][j]));
    }
    if (scale === 0) {
      return { values: new Array(n).fill(0), vectors: V };
    }

    for (let iter = 0; iter < maxIter; iter++) {
      let p = 0;
      let q = 1;
      let maxOff = 0;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const val = Math.abs(A[i][j]);
          if (val > maxOff) {
            maxOff = val;
            p = i;
            q = j;
          }
        }
      }

      if (maxOff < 1e-13 * scale) break;

      const app = A[p][p];
      const aqq = A[q][q];
      const apq = A[p][q];
      const phi = 0.5 * Math.atan2(2 * apq, aqq - app);
      const c = Math.cos(phi);
      const s = Math.sin(phi);

      for (let k = 0; k < n; k++) {
        if (k === p || k === q) continue;
        const akp = A[k][p];
        const akq = A[k][q];
        A[k][p] = A[p][k] = c * akp - s * akq;
        A[k][q] = A[q][k] = s * akp + c * akq;
      }

      A[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
      A[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
      A[p][q] = A[q][p] = 0;

      for (let k = 0; k < n; k++) {
        const vkp = V[k][p];
        const vkq = V[k][q];
        V[k][p] = c * vkp - s * vkq;
        V[k][q] = s * vkp + c * vkq;
      }
    }

    const pairs = [];
    for (let i = 0; i < n; i++) {
      const vec = new Array(n);
      for (let k = 0; k < n; k++) vec[k] = V[k][i];
      pairs.push({ value: A[i][i], vector: vec });
    }
    pairs.sort((a, b) => a.value - b.value);

    return {
      values: pairs.map((p) => p.value),
      vectors: pairs.map((p) => p.vector)
    };
  }

  /**
   * Solve a real symmetric eigenproblem, preferring Math.js.
   * The input must be symmetric and reasonably conditioned.
   * @returns {{values:number[], vectors:number[][]}} ascending eigenvalues,
   *          eigenvectors as vectors (one array per mode).
   */
  function symmetricEigen(A) {
    const n = A.length;
    const math = window.math;

    if (math && typeof math.eigs === "function") {
      try {
        const result = math.eigs(A);
        const pairs = [];

        if (result && Array.isArray(result.eigenvectors)) {
          for (const entry of result.eigenvectors) {
            const value = toReal(entry.value);
            const rawVector = entry.vector && typeof entry.vector.toArray === "function"
              ? entry.vector.toArray()
              : entry.vector;
            if (!Array.isArray(rawVector) || rawVector.length !== n) continue;
            if (!Number.isFinite(value)) continue;
            const vector = rawVector.map(toReal);
            if (vector.some((v) => !Number.isFinite(v))) continue;
            pairs.push({ value, vector });
          }
        } else if (result && Array.isArray(result.values) && Array.isArray(result.vectors)) {
          for (let i = 0; i < n; i++) {
            const value = toReal(result.values[i]);
            if (!Number.isFinite(value)) continue;
            const vector = result.vectors.map((row) => toReal(row[i]));
            pairs.push({ value, vector });
          }
        }

        if (pairs.length === n) {
          // Confirm finite values; Math.js may return tiny imaginary parts
          // for symmetric inputs, which are numerically discarded.
          let maxImag = 0;
          if (Array.isArray(result.values)) {
            for (const v of result.values) maxImag = Math.max(maxImag, imaginaryMagnitude(v));
          }
          if (maxImag < 1e-8) {
            pairs.sort((a, b) => a.value - b.value);
            return {
              values: pairs.map((p) => p.value),
              vectors: pairs.map((p) => p.vector)
            };
          }
        }
      } catch (err) {
        // Fall through to the Jacobi solver below.
        if (window.console && console.warn) {
          console.warn("Math.js eigen solve failed; using Jacobi fallback.", err);
        }
      }
    }

    return jacobiEigen(A);
  }

  NS.MathUtils = {
    zeros,
    identity,
    cloneMatrix,
    cloneVector,
    flatten,
    dot,
    norm,
    jacobiEigen,
    symmetricEigen
  };
})(window.ShakeSafe = window.ShakeSafe || {});
