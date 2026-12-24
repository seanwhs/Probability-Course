/**
 * Probability Portal — application bootstrap.
 *
 * Reads the build-time manifest injected as window.PP_MANIFEST (so the site
 * works from any static host without extra requests), applies the persisted
 * theme, wires global controls, and boots the page-specific entry points:
 *   index.html      -> phase cards + progress
 *   learn.html?phase=N
 *   worksheets.html
 */
(function () {
  "use strict";

  var PP = (window.PP = window.PP || {});

  /** Resolve a repo path to its content-hashed URL. */
  PP.resolve = function (path) {
    var m = window.PP_MANIFEST;
    if (m && m.files && m.files[path] && m.files[path].hashed) return m.files[path].hashed;
    return path;
  };

  function applyTheme() {
    var theme = PP.rigor.theme();
    document.documentElement.setAttribute("data-theme", theme);
    document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(theme === "dark"));
    });
  }

  function boot() {
    applyTheme();
    PP.rigor.bindControls();
    PP.mastery.bindControls();

    var page = document.body.getAttribute("data-page");

    if (page === "index") bootIndex();
    if (page === "learn") bootLearn();
    if (page === "worksheets") bootWorksheets();
  }

  /* ---------------- index ---------------- */

  function bootIndex() {
    var wrap = document.querySelector("[data-phase-grid]");
    if (!wrap || !window.PP_MANIFEST || !window.PP_MANIFEST.phases) return;
    var summary = document.querySelector("[data-mastery-summary]");
    function refresh() {
      var totalTopics = 0, visited = 0, labsDone = 0, labsTotal = 0;
      window.PP_MANIFEST.phases.forEach(function (ph) {
        var s = PP.mastery.summary(ph.number, ph.topics, ph.labs);
        totalTopics += ph.topics; labsTotal += ph.labs;
        visited += s.visitedTopics; labsDone += s.labsDone;
        var card = wrap.querySelector("[data-phase-card='" + ph.number + "']");
        if (card) {
          var fill = card.querySelector(".progress__bar");
          if (fill) fill.style.width = (ph.topics ? Math.round(100 * s.visitedTopics / ph.topics) : 0) + "%";
          var note = card.querySelector("[data-phase-progress-note]");
          if (note) note.textContent = s.visitedTopics + "/" + ph.topics + " topics · " + s.labsDone + "/" + ph.labs + " labs";
        }
      });
      if (summary) {
        summary.textContent = visited + " of " + totalTopics + " topics visited · " + labsDone + " of " + labsTotal + " labs completed · stored only in this browser";
      }
    }
    document.addEventListener("pp:mastery-changed", refresh);
    refresh();
  }

  /* ---------------- learn ---------------- */

  function bootLearn() {
    var container = document.querySelector("[data-phase-content]");
    var status = document.querySelector("[data-load-status]");
    if (!container) return;
    var params = new URLSearchParams(window.location.search);
    var phase = parseInt(params.get("phase", "1"), 10);
    if (!(phase >= 1 && phase <= 6)) phase = 1;

    var select = document.querySelector("[data-phase-select]");
    if (select) {
      select.value = String(phase);
      select.addEventListener("change", function () {
        window.location.search = "?phase=" + select.value;
      });
    }

    PP.render.loadPhase(phase, container, function (msg) {
      if (status) status.textContent = msg;
    }).catch(function () { /* message already rendered into the container */ });

    // Depth-anchor: preloading the math engine early avoids a flash of TeX source.
    PP.math.preload();
  }

  /* ---------------- worksheets ---------------- */

  function bootWorksheets() {
    var view = document.querySelector("[data-worksheet-view]");
    var status = document.querySelector("[data-worksheet-status]");
    var form = document.querySelector("[data-worksheet-controls]");
    if (!view || !form) return;

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var phase = parseInt(document.querySelector("[data-ws-phase]").value, 10);
      var seed = parseInt(document.querySelector("[data-ws-seed]").value || "0", 10) >>> 0;
      var count = Math.min(12, Math.max(1, parseInt(document.querySelector("[data-ws-count]").value || "8", 10)));
      status.textContent = "Generating…";
      PP.worksheet.generate(phase, seed, count).then(function (exp) {
        PP.worksheet.render(exp, view);
        status.textContent = "Generated Phase " + exp.phase + " worksheet (seed " + exp.seed + ", " + exp.problems.length + " problems). Deterministic: same inputs → same sheet.";
      }).catch(function (err) {
        status.textContent = "Failed to generate: " + err.message;
      });
    });

    var btnPrint = document.querySelector("[data-ws-print]");
    if (btnPrint) btnPrint.addEventListener("click", function () { window.print(); });
    var btnJson = document.querySelector("[data-ws-export-json]");
    if (btnJson) btnJson.addEventListener("click", function () { PP.worksheet.exportJSON(); });
    var btnCsv = document.querySelector("[data-ws-export-csv]");
    if (btnCsv) btnCsv.addEventListener("click", function () {
      PP.worksheet.exportCsv(parseInt(document.querySelector("[data-ws-phase]").value, 10));
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
