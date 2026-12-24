/**
 * Probability Portal — reasoning-trap JS widgets (no Python, no network).
 *
 * trapwidgets.awaitDemo(el): demonstrates the two classic JS simulation bugs
 * from the Phase 6 trap:
 *   1. `await` inside a loop serializes independent work (and, if any state is
 *      shared between iterations, interleaves draws unpredictably);
 *   2. a single shared RNG stream consumed by interleaved "workers" produces
 *      different samples than independent per-worker streams — so refactoring
 *      changes results even with the same seed.
 *
 * The demo is deliberately tiny: a deterministic LCG, a fake async step
 * (setTimeout 0), and a visible timeline of who consumed which draws.
 */
(function () {
  "use strict";

  function lcg(seed) {
    var s = seed >>> 0;
    return function () {
      // Numerical Recipes constants; deterministic across platforms.
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  var widget = {
    /** Mount the demo into `root`. Safe to call once per element. */
    mount: function (root) {
      if (!root || root._trapWidget) return;
      root._trapWidget = true;

      var out = document.createElement("pre");
      out.className = "lab-output";
      out.setAttribute("role", "status");
      out.setAttribute("aria-live", "polite");
      out.textContent = "Pick a mode and run: both call the same sampleWorker() twice, with the same seed 42.";
      root.appendChild(out);

      var actions = document.createElement("div");
      actions.className = "lab-actions";
      var btnAwait = document.createElement("button");
      btnAwait.className = "btn btn--primary";
      btnAwait.type = "button";
      btnAwait.textContent = "Run: await inside a loop (shared RNG)";
      var btnConcurrent = document.createElement("button");
      btnConcurrent.className = "btn btn--ghost";
      btnConcurrent.type = "button";
      btnConcurrent.textContent = "Run: Promise.all (shared RNG)";
      var btnFix = document.createElement("button");
      btnFix.className = "btn btn--ghost";
      btnFix.type = "button";
      btnFix.textContent = "Run: fixed (independent streams)";
      actions.appendChild(btnAwait);
      actions.appendChild(btnConcurrent);
      actions.appendChild(btnFix);
      root.appendChild(actions);

      // One shared stream: whoever runs first consumes the draws it needs.
      var shared = lcg(42);

      function fakeAsyncDraw(worker, rng) {
        // `await` yields to the event loop; the draw happens when control returns.
        return sleep(0).then(function () {
          return { worker: worker, draw: rng() };
        });
      }

      async function runSequential() {
        shared = lcg(42);
        var lines = ["await inside a loop — timeline:"];
        var results = [];
        for (var w = 0; w < 2; w++) {
          var r = await fakeAsyncDraw(w, shared);
          results.push(r);
          lines.push("worker " + w + " drew " + r.draw.toFixed(6) + " (worker " + (w === 0 ? 1 : 0) + " was blocked the whole time)");
        }
        lines.push("=> serialized: total wall time ≈ 2 × step; results deterministic but slow, and any shared accumulator is written in loop order.");
        out.textContent = lines.join("\n");
      }

      async function runConcurrent() {
        shared = lcg(42);
        var lines = ["Promise.all with one shared RNG — timeline:"];
        var p0 = fakeAsyncDraw(0, shared);
        var p1 = fakeAsyncDraw(1, shared);
        var rs = await Promise.all([p0, p1]);
        rs.forEach(function (r) { lines.push("worker " + r.worker + " drew " + r.draw.toFixed(6)); });
        lines.push("=> concurrent: faster, but both draws come from ONE stream consumed in completion order — reorder steps and the sample set changes with the same seed.");
        out.textContent = lines.join("\n");
      }

      function runFixed() {
        var a = lcg(42), b = lcg(42);
        var lines = ["independent per-worker streams (fix):"];
        lines.push("worker 0 drew " + a().toFixed(6) + " (own stream, seed 42)");
        lines.push("worker 1 drew " + b().toFixed(6) + " (own stream, seed 42)");
        lines.push("=> each worker's draws are reproducible regardless of scheduling; seed per independent run, never share one stream.");
        out.textContent = lines.join("\n");
      }

      btnAwait.addEventListener("click", function () { runSequential(); });
      btnConcurrent.addEventListener("click", function () { runConcurrent(); });
      btnFix.addEventListener("click", function () { runFixed(); });
    }
  };

  window.PP = window.PP || {};
  window.PP.trapwidgets = widget;
})();
