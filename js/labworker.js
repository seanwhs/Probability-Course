/**
 * Pyodide lab runner (worker side).
 *
 * Messages in:
 *   { type: "init", cdnBase, version }      -> importScripts pyodide.js, loadPyodide
 *   { type: "run",  code, packages }        -> load packages, run code, capture stdout
 *
 * Messages out:
 *   { type: "ready" }                        runtime initialized
 *   { type: "log", line }                    incremental stdout
 *   { type: "result", value }                value of the lab's `result` global (JSON-safe)
 *   { type: "error", message }               init or run failure (drives the UI fallback)
 *
 * The worker isolates the heavy runtime from the page; if workers are
 * unavailable the main-thread path in labrunner.js implements the same
 * contract with the same timeout.
 */
/* global self, importScripts, loadPyodide */
"use strict";

var pyodide = null;
var loadedPackages = Object.create(null);

self.onmessage = function (event) {
  var msg = event.data || {};
  if (msg.type === "init") {
    initRuntime(msg);
  } else if (msg.type === "run") {
    runLab(msg);
  }
};

function initRuntime(msg) {
  try {
    // Version-pinned, cache-busting by design: the version lives in the URL.
    importScripts(msg.cdnBase + "pyodide.js");
    self
      .loadPyodide({ indexURL: msg.cdnBase })
      .then(function (py) {
        pyodide = py;
        pyodide.setStdout({ batched: function (s) { self.postMessage({ type: "log", line: s }); } });
        pyodide.setStderr({ batched: function (s) { self.postMessage({ type: "log", line: s }); } });
        self.postMessage({ type: "ready", version: py.version || msg.version });
      })
      .catch(function (err) {
        self.postMessage({ type: "error", message: "Pyodide init failed: " + (err && err.message ? err.message : String(err)) });
      });
  } catch (err) {
    // importScripts throws synchronously when the CDN is unreachable.
    self.postMessage({ type: "error", message: "Could not load Pyodide from " + msg.cdnBase + " — " + (err && err.message ? err.message : String(err)) });
  }
}

async function runLab(msg) {
  if (!pyodide) {
    self.postMessage({ type: "error", message: "Runtime not ready — init must complete before run." });
    return;
  }
  try {
    var packages = Array.isArray(msg.packages) ? msg.packages : [];
    var needed = packages.filter(function (p) { return !loadedPackages[p]; });
    if (needed.length) {
      self.postMessage({ type: "log", line: "[runner] loading package(s): " + needed.join(", ") });
      await pyodide.loadPackage(needed);
      needed.forEach(function (p) { loadedPackages[p] = true; });
    }
    // Each run re-assigns the `result` global; the proxy is destroyed after
    // conversion so no stale result can be returned, and labs are authored
    // self-contained (imports and state inside run()) to keep re-runs
    // reproducible.
    await pyodide.runPythonAsync(msg.code);
    var resultProxy = pyodide.globals.get("result");
    if (resultProxy === undefined) {
      self.postMessage({ type: "result", value: null });
      return;
    }
    var value = resultProxy.toJs ? resultProxy.toJs({ dict_converter: Object.fromEntries }) : resultProxy;
    if (resultProxy.destroy) resultProxy.destroy();
    self.postMessage({ type: "result", value: jsonSafe(value) });
  } catch (err) {
    self.postMessage({ type: "error", message: (err && err.message ? err.message : String(err)) });
  }
}

/** Convert PyProxy dicts/lists (or anything else) into JSON-safe plain data. */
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
