/**
 * Probability Portal — Pyodide lab runner (page side).
 *
 * Contract (see README §4):
 *  - Lazy per phase: the runtime loads only when a reader presses "Run" on a
 *    page that rendered that phase's labs; nothing loads eagerly.
 *  - Version-pinned: Pyodide v0.29.5 from the manifest (URL contains the
 *    version, so cache entries invalidate themselves on upgrade).
 *  - Worker-isolated with main-thread fallback: `new Worker()` first (same
 *    contract), falling back to a <script> tag when workers are unavailable
 *    (e.g. Chromium on file://).
 *  - Bounded timeouts: init must finish within loadTimeoutMs (15s) and each
 *    run within RUN_TIMEOUT_MS, or the runner degrades.
 *  - Offline/blocked fallback: an actionable message, the lab's code, and its
 *    pinned expected output — never a spinner, never silence.
 */
(function () {
  "use strict";

  var RUN_TIMEOUT_MS = 120000;

  var manifest = (window.PP_MANIFEST && window.PP_MANIFEST.pyodide) || {
    version: "0.29.5",
    cdnBase: "https://cdn.jsdelivr.net/pyodide/v0.29.5/full/",
    pyodideJsSri: "sha384-VR47TfKeAmT7vMej7bwOVg0tHTQLLGMSIpsXtFMCZG5OpKZSIXoSLtGY//qHcxc6",
    loadTimeoutMs: 15000
  };

  // One shared runtime promise per page — lazily created by the first lab run.
  var runtimePromise = null;

  /** Resolve a repo path to its content-hashed URL via the build manifest.
   *  Lab codePaths are content-relative ("labs/…"), manifest keys are
   *  repo-relative ("content/labs/…") — try both. */
  function resolvePath(path) {
    var m = window.PP_MANIFEST;
    if (m && m.files) {
      if (m.files[path] && m.files[path].hashed) return m.files[path].hashed;
      var prefixed = "content/" + path;
      if (m.files[prefixed] && m.files[prefixed].hashed) return m.files[prefixed].hashed;
    }
    return path;
  }

  /** Fetch lab code; resolves to string or null (never rejects). */
  function fetchCode(codePath) {
    return fetch(resolvePath(codePath))
      .then(function (resp) { return resp.ok ? resp.text() : null; })
      .catch(function () { return null; });
  }

  function withTimeout(promise, ms, label) {
    return new Promise(function (resolve, reject) {
      var timer = window.setTimeout(function () {
        reject(new Error(label + " timed out after " + ms + " ms"));
      }, ms);
      promise.then(
        function (v) { window.clearTimeout(timer); resolve(v); },
        function (err) { window.clearTimeout(timer); reject(err); }
      );
    });
  }

  /* ---------------- worker path ---------------- */

  function initViaWorker() {
    return new Promise(function (resolve, reject) {
      var worker;
      try {
        // resolvePath, not `resolve`: inside this promise executor `resolve`
        // is the promise resolver, and shadowing it here once resolved the
        // init promise with a string and passed `undefined` to `new Worker`.
        worker = new Worker(resolvePath("js/labworker.js"));
      } catch (err) {
        reject(new Error("Worker unavailable: " + err.message));
        return;
      }
      worker.onmessage = function (event) {
        var msg = event.data || {};
        if (msg.type === "ready") resolve({ kind: "worker", worker: worker });
        else if (msg.type === "error") reject(new Error(msg.message));
      };
      worker.onerror = function (event) {
        reject(new Error("Worker failed: " + (event.message || "unknown error")));
      };
      worker.postMessage({ type: "init", cdnBase: manifest.cdnBase, version: manifest.version });
    });
  }

  /* ---------------- main-thread fallback path ---------------- */

  function initViaMain() {
    return new Promise(function (resolve, reject) {
      if (window.loadPyodide) { resolve({ kind: "main" }); return; }
      var script = document.createElement("script");
      script.src = manifest.cdnBase + "pyodide.js";
      script.setAttribute("integrity", manifest.pyodideJsSri);
      script.setAttribute("crossorigin", "anonymous");
      script.onerror = function () { reject(new Error("Could not load pyodide.js from " + manifest.cdnBase)); };
      script.onload = function () {
        if (typeof window.loadPyodide !== "function") { reject(new Error("pyodide.js loaded but loadPyodide missing")); return; }
        resolve({ kind: "main" });
      };
      document.head.appendChild(script);
    });
  }

  async function mainRun(py, code, packages, onLog) {
    var needed = (packages || []).filter(function (p) { return !mainRun._packages[p]; });
    if (needed.length) {
      onLog("[runner] loading package(s): " + needed.join(", "));
      await py.loadPackage(needed);
      needed.forEach(function (p) { mainRun._packages[p] = true; });
    }
    py.setStdout({ batched: function (s) { onLog(s); } });
    py.setStderr({ batched: function (s) { onLog(s); } });
    await py.runPythonAsync(code);
    var proxy = py.globals.get("result");
    if (proxy === undefined) return null;
    var value = proxy.toJs ? proxy.toJs({ dict_converter: Object.fromEntries }) : proxy;
    if (proxy.destroy) proxy.destroy();
    return jsonSafe(value);
  }

  mainRun._packages = Object.create(null);

  function jsonSafe(value) {
    if (value === null || value === undefined) return null;
    if (Array.isArray(value)) return value.map(jsonSafe);
    if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") return value;
    if (typeof value === "object") {
      var out = {};
      Object.keys(value).forEach(function (k) { out[k] = jsonSafe(value[k]); });
      return out;
    }
    return String(value);
  }

  /** Shared runtime bootstrap: worker first, main thread second, both timed. */
  function ensureRuntime() {
    if (runtimePromise) return runtimePromise;
    runtimePromise = withTimeout(initViaWorker(), manifest.loadTimeoutMs, "Worker runtime init")
      .catch(function (workerErr) {
        return withTimeout(initViaMain(), manifest.loadTimeoutMs, "Main-thread runtime init")
          .then(function (handle) {
            return withTimeout(
              window.loadPyodide({ indexURL: manifest.cdnBase }).then(function (py) {
                return { kind: "main", py: py, workerNote: workerErr.message };
              }),
              manifest.loadTimeoutMs,
              "Pyodide init"
            );
          }, function () {
            // Both paths failed: surface the original cause plus the fallback contract.
            throw new Error("Pyodide v" + manifest.version + " could not be initialized. Last error: " + workerErr.message);
          });
      });
    return runtimePromise;
  }

  /* ---------------- UI mounting ---------------- */

  var labrunner = {
    RUN_TIMEOUT_MS: RUN_TIMEOUT_MS,
    manifest: manifest,

    /**
     * Wire a rendered lab panel.
     * panel: element with [data-lab-run], [data-lab-status], [data-lab-output],
     *        [data-lab-fallback]; labDef: the JSON lab object.
     */
    mount: function (panel, labDef, phaseNum, codeText) {
      var btn = panel.querySelector("[data-lab-run]");
      var status = panel.querySelector("[data-lab-status]");
      var output = panel.querySelector("[data-lab-output]");
      var fallback = panel.querySelector("[data-lab-fallback]");
      var running = false;

      function say(msg) {
        if (status) status.textContent = msg;
      }
      function log(line) {
        if (output) {
          output.textContent += (output.textContent ? "\n" : "") + line;
          output.scrollTop = output.scrollHeight;
        }
      }
      function showFallback(title, detail) {
        if (!fallback) return;
        fallback.innerHTML = "";
        var strong = document.createElement("strong");
        strong.textContent = title + " ";
        fallback.appendChild(strong);
        var span = document.createElement("span");
        span.textContent = detail;
        fallback.appendChild(span);
        var p = document.createElement("p");
        p.style.margin = "6px 0";
        p.textContent = "This lab has degraded to a static code sample with its pinned expected output (below). You can run the same code locally: copy it from \"View lab code\" into Python ≥ 3.10 with numpy installed.";
        fallback.appendChild(p);
        var retry = document.createElement("button");
        retry.type = "button";
        retry.className = "btn btn--ghost";
        retry.textContent = "Retry loading the runtime";
        retry.addEventListener("click", function () {
          fallback.hidden = true;
          runtimePromise = null; // allow a fresh attempt
          btn.disabled = false;
          say("Retrying…");
          btn.click();
        });
        fallback.appendChild(retry);
        fallback.hidden = false;
      }

      function formatResult(value) {
        if (value === null || value === undefined) return "";
        if (typeof value === "object") {
          return Object.keys(value).map(function (k) {
            var v = value[k];
            return k + ": " + (Array.isArray(v) ? JSON.stringify(v) : (typeof v === "number" ? (Math.abs(v) >= 1000 || (Math.abs(v) > 0 && Math.abs(v) < 0.001) ? v.toExponential(6) : v.toPrecision ? Number(v.toPrecision(8)) : v) : String(v)));
          }).join("\n");
        }
        return String(value);
      }

      async function run() {
        if (running) return;
        running = true;
        btn.disabled = true;
        if (output) output.textContent = "";
        if (fallback) fallback.hidden = true;
        say("Initializing Python runtime (Pyodide v" + manifest.version + ", loaded on first run only)…");
        var started = Date.now();
        try {
          var runtime = await ensureRuntime();
          say("Runtime ready in " + (Date.now() - started) + " ms — running lab…");
          var code = codeText || (await fetchCode(labDef.codePath));
          if (!code) throw new Error("Lab code could not be fetched (" + labDef.codePath + ").");
          var onLog = function (line) { log(line); };
          var value;
          if (runtime.kind === "worker") {
            value = await new Promise(function (resolve, reject) {
              var worker = runtime.worker;
              worker.onmessage = function (event) {
                var msg = event.data || {};
                if (msg.type === "log") log(msg.line);
                else if (msg.type === "result") resolve(msg.value);
                else if (msg.type === "error") reject(new Error(msg.message));
              };
              worker.onerror = function (event) { reject(new Error(event.message || "worker error")); };
              worker.postMessage({ type: "run", code: code, packages: labDef.packages || [] });
            });
          } else {
            value = await mainRun(runtime.py, code, labDef.packages || [], onLog);
          }
          if (value !== null && value !== undefined) log("\n[result]\n" + formatResult(value));
          say("Done in " + ((Date.now() - started) / 1000).toFixed(1) + " s. " + (labDef.observe ? "Compare with the pinned expected output in \"View lab code\"." : ""));
          window.PP.mastery.recordLab(phaseNum, labDef.id, true);
        } catch (err) {
          say("Lab could not run — see the notice below.");
          showFallback("Runtime unavailable.", (err && err.message ? err.message : String(err)) + " (Pyodide v" + manifest.version + " from " + manifest.cdnBase + " requires network access the first time; after loading, it is served from the browser cache.)");
          window.PP.mastery.recordLab(phaseNum, labDef.id, false);
        } finally {
          running = false;
          btn.disabled = false;
        }
      }

      if (btn) btn.addEventListener("click", function () {
        if (!codeText) {
          say("Fetching lab code…");
          fetchCode(labDef.codePath).then(function (code) {
            codeText = code || "";
            run();
          });
        } else {
          run();
        }
      });

      // Pre-fetch code for the "View lab code" details block (also used by the fallback path).
      var codeEl = panel.querySelector("[data-lab-code]");
      if (codeEl && !codeEl.textContent.trim()) {
        fetchCode(labDef.codePath).then(function (code) {
          if (code) {
            codeEl.textContent = code;
            codeText = code;
          } else {
            codeEl.textContent = "# Code could not be fetched in this context; expected output is shown below.\n" + (labDef.expectedOutput || "");
          }
        });
      }
    }
  };

  window.PP = window.PP || {};
  window.PP.labrunner = labrunner;
})();
