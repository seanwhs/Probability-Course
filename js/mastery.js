/**
 * Probability Portal — local-only mastery tracker.
 *
 * Storage contract (documented in schemas/masteryState.schema.json):
 *   localStorage["pp:mastery:v1"]  -> JSON.stringify(masteryData)
 *   localStorage["pp:prefs:v1"]    -> JSON.stringify({theme, rigor, dismissals})
 *
 * masteryData = {
 *   version: 1,
 *   phases: {
 *     p1: {
 *       visited: boolean,
 *       lastSeen: ISO string | null,
 *       topics: { [topicId]: { visited: boolean, selfCheck: { attempts: int>=0, correct: int>=0 } } },
 *       labs:   { [labId]:   { completed: boolean, runs: int>=0 } }
 *     }, ...
 *   }
 * }
 *
 * Export envelope = { schema: "pp.mastery.v1", exportedAt: ISO, data: masteryData }
 * Import validates the envelope and merges (visited = OR, counters = max).
 * No cookies, no network calls.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "pp:mastery:v1";
  var PHASE_IDS = ["p1", "p2", "p3", "p4", "p5", "p6"];

  function emptyPhase() {
    return { visited: false, lastSeen: null, topics: {}, labs: {} };
  }

  function emptyData() {
    var data = { version: 1, phases: {} };
    PHASE_IDS.forEach(function (pid) { data.phases[pid] = emptyPhase(); });
    return data;
  }

  /** Structural repair: accept any partial object, return a valid masteryData. */
  function normalize(raw) {
    var data = emptyData();
    if (!raw || typeof raw !== "object") return data;
    if (raw.version !== 1 || !raw.phases || typeof raw.phases !== "object") return data;
    PHASE_IDS.forEach(function (pid) {
      var src = raw.phases[pid];
      if (!src || typeof src !== "object") return;
      var ph = data.phases[pid];
      ph.visited = !!src.visited;
      ph.lastSeen = typeof src.lastSeen === "string" ? src.lastSeen : null;
      if (src.topics && typeof src.topics === "object") {
        Object.keys(src.topics).forEach(function (tid) {
          var t = src.topics[tid];
          if (!t || typeof t !== "object") return;
          ph.topics[tid] = {
            visited: !!t.visited,
            selfCheck: {
              attempts: (t.selfCheck && Number.isInteger(t.selfCheck.attempts) && t.selfCheck.attempts >= 0) ? t.selfCheck.attempts : 0,
              correct: (t.selfCheck && Number.isInteger(t.selfCheck.correct) && t.selfCheck.correct >= 0) ? t.selfCheck.correct : 0
            }
          };
        });
      }
      if (src.labs && typeof src.labs === "object") {
        Object.keys(src.labs).forEach(function (lid) {
          var l = src.labs[lid];
          if (!l || typeof l !== "object") return;
          ph.labs[lid] = {
            completed: !!l.completed,
            runs: Number.isInteger(l.runs) && l.runs >= 0 ? l.runs : 0
          };
        });
      }
    });
    return data;
  }

  function load() {
    try {
      var txt = window.localStorage.getItem(STORAGE_KEY);
      if (!txt) return emptyData();
      return normalize(JSON.parse(txt));
    } catch (err) {
      // Corrupt or blocked storage: start clean, never crash the page.
      return emptyData();
    }
  }

  var state = load();

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      emit();
    } catch (err) {
      // Storage may be unavailable (private mode); tracking degrades silently.
    }
  }

  function emit() {
    document.dispatchEvent(new CustomEvent("pp:mastery-changed", { detail: state }));
  }

  function phaseKey(num) { return "p" + num; }

  var mastery = {
    key: STORAGE_KEY,
    state: state,

    /** Mark a phase page as visited (updates lastSeen). */
    visitPhase: function (num) {
      var ph = state.phases[phaseKey(num)];
      if (!ph) return;
      ph.visited = true;
      ph.lastSeen = new Date().toISOString();
      save();
    },

    /** Mark a topic as visited (called when rendered/scrolled into view). */
    visitTopic: function (num, topicId) {
      var ph = state.phases[phaseKey(num)];
      if (!ph) return;
      ph.visited = true;
      ph.lastSeen = new Date().toISOString();
      var t = ph.topics[topicId] || (ph.topics[topicId] = { visited: false, selfCheck: { attempts: 0, correct: 0 } });
      t.visited = true;
      save();
    },

    /** Record a self-check attempt; `correct` feeds the mastery counters. */
    recordSelfCheck: function (num, topicId, correct) {
      var ph = state.phases[phaseKey(num)];
      if (!ph) return;
      var t = ph.topics[topicId] || (ph.topics[topicId] = { visited: false, selfCheck: { attempts: 0, correct: 0 } });
      t.selfCheck.attempts += 1;
      if (correct) t.selfCheck.correct += 1;
      save();
    },

    /** Record a lab run; completed=true once the run finishes successfully. */
    recordLab: function (num, labId, completed) {
      var ph = state.phases[phaseKey(num)];
      if (!ph) return;
      var l = ph.labs[labId] || (ph.labs[labId] = { completed: false, runs: 0 });
      l.runs += 1;
      if (completed) l.completed = true;
      save();
    },

    /** Progress summary for a phase: {visitedTopics, totalTopics, labsDone, totalLabs, selfChecks}. */
    summary: function (num, totalTopics, totalLabs) {
      var ph = state.phases[phaseKey(num)];
      var out = { visitedTopics: 0, totalTopics: totalTopics || 0, labsDone: 0, totalLabs: totalLabs || 0, selfChecksCorrect: 0, selfChecksAttempts: 0, visited: false };
      if (!ph) return out;
      out.visited = !!ph.visited;
      Object.keys(ph.topics).forEach(function (tid) {
        if (ph.topics[tid].visited) out.visitedTopics += 1;
        out.selfChecksAttempts += ph.topics[tid].selfCheck.attempts;
        out.selfChecksCorrect += ph.topics[tid].selfCheck.correct;
      });
      Object.keys(ph.labs).forEach(function (lid) { if (ph.labs[lid].completed) out.labsDone += 1; });
      return out;
    },

    /** Export envelope — re-importable, schema pp.mastery.v1. */
    exportJSON: function () {
      return JSON.stringify({
        schema: "pp.mastery.v1",
        exportedAt: new Date().toISOString(),
        data: normalize(state)
      }, null, 2);
    },

    /**
     * Import an exported envelope. Returns {ok, merged, error?}.
     * Validates schema name, version and structure before merging.
     */
    importJSON: function (jsonText) {
      var parsed;
      try { parsed = JSON.parse(jsonText); }
      catch (e) { return { ok: false, error: "Not valid JSON: " + e.message }; }
      if (!parsed || typeof parsed !== "object") return { ok: false, error: "Envelope must be an object." };
      if (parsed.schema !== "pp.mastery.v1") return { ok: false, error: "Unknown schema: " + (parsed.schema || "(missing)") };
      var incoming = normalize(parsed.data);
      PHASE_IDS.forEach(function (pid) {
        var src = incoming.phases[pid], dst = state.phases[pid];
        dst.visited = dst.visited || src.visited;
        if (!dst.lastSeen || (src.lastSeen && src.lastSeen > dst.lastSeen)) dst.lastSeen = src.lastSeen || dst.lastSeen;
        Object.keys(src.topics).forEach(function (tid) {
          var s = src.topics[tid], d = dst.topics[tid] || (dst.topics[tid] = { visited: false, selfCheck: { attempts: 0, correct: 0 } });
          d.visited = d.visited || s.visited;
          d.selfCheck.attempts = Math.max(d.selfCheck.attempts, s.selfCheck.attempts);
          d.selfCheck.correct = Math.max(d.selfCheck.correct, s.selfCheck.correct);
        });
        Object.keys(src.labs).forEach(function (lid) {
          var s = src.labs[lid], d = dst.labs[lid] || (dst.labs[lid] = { completed: false, runs: 0 });
          d.completed = d.completed || s.completed;
          d.runs = Math.max(d.runs, s.runs);
        });
      });
      save();
      return { ok: true };
    },

    /** Clear all mastery data after explicit confirmation. */
    reset: function () {
      state = emptyData();
      try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
      emit();
    },

    /** Wire export / import / reset controls if present. */
    bindControls: function () {
      var btnExport = document.querySelector("[data-mastery-export]");
      var inputImport = document.querySelector("[data-mastery-import]");
      var btnImport = document.querySelector("[data-mastery-import-btn]");
      var btnReset = document.querySelector("[data-mastery-reset]");
      var status = document.querySelector("[data-mastery-status]");

      function download() {
        var blob = new Blob([mastery.exportJSON()], { type: "application/json" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "pp-mastery-export-v1.json";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
        if (status) status.textContent = "Exported pp-mastery-export-v1.json — re-import it on any device; it never leaves this browser.";
      }

      if (btnExport) btnExport.addEventListener("click", download);
      if (btnReset) btnReset.addEventListener("click", function () {
        if (window.confirm("Reset all local mastery data? This clears visited topics, labs and self-check results in this browser only.")) {
          mastery.reset();
          if (status) status.textContent = "Mastery data reset.";
        }
      });
      if (btnImport && inputImport) btnImport.addEventListener("click", function () {
        var file = inputImport.files && inputImport.files[0];
        if (!file) { if (status) status.textContent = "Choose a previously exported pp-mastery-export-v1.json first."; return; }
        var reader = new FileReader();
        reader.onload = function () {
          var res = mastery.importJSON(String(reader.result));
          if (status) status.textContent = res.ok ? "Imported and merged." : "Import failed: " + res.error;
        };
        reader.readAsText(file);
      });
      emit();
    }
  };

  window.PP = window.PP || {};
  window.PP.mastery = mastery;
})();
