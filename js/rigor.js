/**
 * Probability Portal — rigor modes & study preferences.
 *
 * Three named modes ("author once, filter at render"):
 *   applied   (rank 1) — intuition, worked examples, runnable labs
 *   calculus  (rank 2) — adds full calculus derivations, MGF/CF arguments
 *   measure   (rank 3) — adds sigma-algebras, Radon–Nikodym, convergence modes
 *
 * A block authored with rigor rank r is visible in mode m iff r <= m.
 * Blocks are never duplicated across modes — js/render.js filters.
 *
 * Preferences persist under localStorage["pp:prefs:v1"] as
 *   { theme: "light"|"dark"|null, rigor: "applied"|"calculus"|"measure", dismissed: [strings] }
 */
(function () {
  "use strict";

  var PREFS_KEY = "pp:prefs:v1";
  var RANKS = { applied: 1, calculus: 2, measure: 3 };
  var MODES = ["applied", "calculus", "measure"];

  function loadPrefs() {
    var prefs = { theme: null, rigor: "applied", dismissed: [] };
    try {
      var txt = window.localStorage.getItem(PREFS_KEY);
      if (txt) {
        var raw = JSON.parse(txt);
        if (raw && typeof raw === "object") {
          if (raw.theme === "light" || raw.theme === "dark") prefs.theme = raw.theme;
          if (MODES.indexOf(raw.rigor) !== -1) prefs.rigor = raw.rigor;
          if (Array.isArray(raw.dismissed)) prefs.dismissed = raw.dismissed.slice(0, 20);
        }
      }
    } catch (e) { /* corrupt prefs: start clean */ }
    if (!prefs.theme) {
      prefs.theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return prefs;
  }

  var prefs = loadPrefs();

  function savePrefs() {
    try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ }
  }

  var rigor = {
    prefs: prefs,
    RANKS: RANKS,
    MODES: MODES,

    mode: function () { return prefs.rigor; },

    /** Is a block authored at `rigor` visible in the current mode? */
    isVisible: function (blockRigor) {
      return (RANKS[blockRigor] || 1) <= RANKS[prefs.rigor];
    },

    /** Switch mode, persist, and re-filter every [data-rigor] element in the document. */
    setMode: function (mode) {
      if (MODES.indexOf(mode) === -1) return;
      prefs.rigor = mode;
      savePrefs();
      applyToDocument();
      document.dispatchEvent(new CustomEvent("pp:rigor-changed", { detail: mode }));
    },

    setTheme: function (theme) {
      if (theme !== "light" && theme !== "dark") return;
      prefs.theme = theme;
      savePrefs();
      document.documentElement.setAttribute("data-theme", theme);
      document.dispatchEvent(new CustomEvent("pp:theme-changed", { detail: theme }));
    },

    theme: function () { return prefs.theme; },

    dismissed: function (key) { return prefs.dismissed.indexOf(key) !== -1; },

    dismiss: function (key) {
      if (prefs.dismissed.indexOf(key) === -1 && prefs.dismissed.length < 20) prefs.dismissed.push(key);
      savePrefs();
    },

    /** Apply current mode to all elements carrying data-rigor="applied|calculus|measure". */
    applyTo: function (root) {
      (root || document).querySelectorAll("[data-rigor]").forEach(function (el) {
        var hidden = !rigor.isVisible(el.getAttribute("data-rigor"));
        el.hidden = hidden;
        if (hidden) el.setAttribute("aria-hidden", "true");
        else el.removeAttribute("aria-hidden");
      });
      syncSwitchers(document);
    },

    /** Wire all radiogroup switchers and theme toggle buttons present at load. */
    bindControls: function () {
      document.querySelectorAll("[data-rigor-switch]").forEach(function (group) {
        syncSwitcher(group);
        group.querySelectorAll("[role='radio']").forEach(function (radio) {
          radio.addEventListener("click", function () { rigor.setMode(radio.getAttribute("data-rigor-mode")); });
          radio.addEventListener("keydown", keyboardNav);
        });
      });
      document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
        btn.setAttribute("aria-pressed", String(prefs.theme === "dark"));
        btn.addEventListener("click", function () {
          rigor.setTheme(prefs.theme === "dark" ? "light" : "dark");
          btn.setAttribute("aria-pressed", String(prefs.theme === "dark"));
        });
      });
      rigor.applyTo(document);
    }
  };

  function applyToDocument() { rigor.applyTo(document); }

  function syncSwitchers(root) {
    root.querySelectorAll("[data-rigor-switch]").forEach(syncSwitcher);
  }

  function syncSwitcher(group) {
    group.querySelectorAll("[role='radio']").forEach(function (radio) {
      var checked = radio.getAttribute("data-rigor-mode") === prefs.rigor;
      radio.setAttribute("aria-checked", String(checked));
      radio.tabIndex = checked ? 0 : -1;
    });
  }

  /** WAI-ARIA radiogroup keyboard pattern: arrows move, Home/End jump. */
  function keyboardNav(e) {
    var group = e.currentTarget.closest("[data-rigor-switch]");
    if (!group) return;
    var radios = Array.prototype.slice.call(group.querySelectorAll("[role='radio']"));
    var idx = radios.indexOf(e.currentTarget);
    var next = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = radios[(idx + 1) % radios.length];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = radios[(idx - 1 + radios.length) % radios.length];
    else if (e.key === "Home") next = radios[0];
    else if (e.key === "End") next = radios[radios.length - 1];
    else if (e.key === " " || e.key === "Enter") { e.preventDefault(); rigor.setMode(e.currentTarget.getAttribute("data-rigor-mode")); return; }
    if (next) {
      e.preventDefault();
      next.focus();
      rigor.setMode(next.getAttribute("data-rigor-mode"));
    }
  }

  window.PP = window.PP || {};
  window.PP.rigor = rigor;
})();
