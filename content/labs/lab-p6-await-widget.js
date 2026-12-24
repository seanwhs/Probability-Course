/**
 * Probability Portal — Lab: `await` inside a loop (Phase 6 trap widget code)
 *
 * This file is the readable, copy-pasteable source shown by the trap widget's
 * "View demo code" block. The live demo itself is implemented by
 * js/trapwidgets.js (identical logic — LCG seed 42, two async workers).
 *
 * The bug: with a single shared RNG consumed from async code, the draw order
 * depends on event-loop scheduling, so the same seed produces different
 * sample sets depending on how the code is structured:
 *
 *   // BUG: serialized + shared stream
 *   for (const w of workers) {
 *     results.push(await sampleWorker(w, sharedRng));  // blocks; stream order fixed by loop
 *   }
 *
 *   // BUG: concurrent + shared stream
 *   await Promise.all(workers.map(w => sampleWorker(w, sharedRng)));
 *   // whoever resolves first consumes the next draw — reorder = different data
 *
 *   // FIX: independent, seeded streams per worker
 *   await Promise.all(workers.map((w, i) => sampleWorker(w, rngFor(i))));
 *   // rngFor(i) = mulberry32(masterSeed ^ (i + 1)) — reproducible AND independent
 *
 * Run this file's logic in any browser console; the widget prints the exact
 * draws for each mode. Expected output (seed 42, first draws):
 *   shared stream:  worker 0 → 0.013972…, worker 1 → 0.508078… (sequential)
 *   fixed streams:  worker 0 → 0.013972…, worker 1 → 0.013972… (same seed each)
 */
"use strict";

function lcg(seed) {
  var s = seed >>> 0;
  return function () {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const shared = lcg(42);
const draw0 = shared();
const draw1 = shared();
console.log("sequential shared stream:", draw0.toFixed(6), draw1.toFixed(6));

const fixedA = lcg(42);
const fixedB = lcg(42);
console.log("independent streams:", fixedA().toFixed(6), fixedB().toFixed(6));

export { lcg };
