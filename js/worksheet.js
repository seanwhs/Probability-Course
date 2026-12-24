/**
 * Probability Portal — runtime worksheet generator & bank exports.
 *
 * Selection is deterministic: mulberry32(seed) shuffles the phase's problem
 * ids; the first `count` are used. Identical (phase, seed, count) inputs give
 * identical worksheets, so a worksheet export (JSON) reproduces exactly.
 *
 * Build-time path: `npm run build` also emits pre-rendered worksheets under
 * dist/worksheets/ and CSV bank exports under dist/bank/ — see README §6.
 */
(function () {
  "use strict";

  function resolve(path) {
    var m = window.PP_MANIFEST;
    if (m && m.files && m.files[path] && m.files[path].hashed) return m.files[path].hashed;
    return path;
  }

  /** Deterministic 32-bit PRNG (mulberry32). Seed 0 is valid. */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Fisher–Yates shuffle driven by the seeded PRNG; returns a new array. */
  function seededShuffle(items, rand) {
    var arr = items.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  var banks = {};       // phase number -> parsed bank
  var current = null;   // last generated worksheetExport object

  function fetchBank(num) {
    if (banks[num]) return Promise.resolve(banks[num]);
    return fetch(resolve("content/bank/phase-0" + num + ".problems.json"))
      .then(function (resp) { return resp.json(); })
      .then(function (bank) { banks[num] = bank; return bank; });
  }

  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  /** CSV export of a full bank (same columns as the build-time CSVs). */
  function bankToCsv(bank) {
    var esc = function (v) {
      var s = String(v === undefined || v === null ? "" : v);
      return '"' + s.replace(/"/g, '""') + '"';
    };
    var cols = ["id", "phase", "type", "difficulty", "tags", "illustrative", "stem", "choices", "answer", "solution"];
    var lines = [cols.join(",")];
    bank.problems.forEach(function (p) {
      lines.push([
        p.id, bank.phase, p.type, p.difficulty,
        (p.tags || []).join("|"),
        p.illustrative ? "true" : "false",
        p.stem,
        (p.choices || []).join("|"),
        typeof p.answer === "number" ? p.answer : p.answer,
        p.solution
      ].map(esc).join(","));
    });
    return lines.join("\r\n") + "\r\n";
  }

  /** Build markdown + math content into `parent`: markdown parts via
   *  mdToHtml, math parts as queued [data-tex] elements so KaTeX renders
   *  them (matching js/render.js's proseFrom pipeline). */
  function proseInto(parent, md) {
    var MD = window.PP.mdmath;
    MD.splitMath(md).forEach(function (part) {
      if (part.t === "md") {
        parent.insertAdjacentHTML("beforeend", MD.mdToHtml(part.s));
      } else {
        var span = document.createElement(part.display ? "div" : "span");
        if (part.display) span.style.cssText = "display:block;margin:0.75rem 0;overflow-x:auto;";
        span.setAttribute("data-tex" + (part.display ? "-display" : ""), part.s);
        parent.appendChild(span);
        window.PP.math.queue(span, part.s, !!part.display);
      }
    });
  }

  var worksheet = {
    mulberry32: mulberry32,
    seededShuffle: seededShuffle,
    bankToCsv: bankToCsv,

    /** Generate (and store) a worksheetExport for (phase, seed, count). */
    generate: function (phase, seed, count) {
      return fetchBank(phase).then(function (bank) {
        var rand = mulberry32(seed);
        var chosen = seededShuffle(bank.problems, rand).slice(0, Math.min(count, bank.problems.length));
        var exportObj = {
          schema: "pp.worksheet.v1",
          phase: phase,
          seed: seed,
          requestedCount: count,
          problemIds: chosen.map(function (p) { return p.id; }),
          problems: chosen.map(function (p) {
            return { id: p.id, type: p.type, stem: p.stem, choices: p.choices || undefined };
          }),
          answerKey: chosen.map(function (p) {
            return { id: p.id, answer: p.answer, solution: p.solution };
          }),
          generatedAt: (window.PP_MANIFEST && window.PP_MANIFEST.build && window.PP_MANIFEST.build.timestamp) || new Date().toISOString()
        };
        current = exportObj;
        return exportObj;
      });
    },

    /** Render the generated worksheet into #worksheet-view. */
    render: function (exp, view) {
      view.innerHTML = "";
      var sheet = document.createElement("div");
      sheet.className = "worksheet-sheet";

      var header = document.createElement("div");
      header.className = "worksheet-header";
      var h1 = document.createElement("h1");
      h1.textContent = "Probability Portal — Worksheet (Phase " + exp.phase + ")";
      var meta = document.createElement("div");
      meta.className = "meta";
      meta.textContent = "seed " + exp.seed + " · " + exp.problems.length + " problems · schema " + exp.schema;
      header.appendChild(h1);
      header.appendChild(meta);
      sheet.appendChild(header);

      var nd = document.createElement("p");
      nd.className = "name-date";
      nd.innerHTML = "Name: <span class='blank'></span> Date: <span class='blank'></span>";
      sheet.appendChild(nd);

      exp.problems.forEach(function (p, idx) {
        var item = document.createElement("div");
        item.className = "ws-problem" + (p.type === "numeric" ? " ws-problem--short" : "");
        var stem = document.createElement("p");
        stem.className = "prose";
        var num = document.createElement("span");
        num.className = "ws-problem__num";
        num.textContent = (idx + 1) + ".";
        stem.appendChild(num);
        stem.appendChild(document.createTextNode(" "));
        proseInto(stem, p.stem);
        item.appendChild(stem);
        if (p.choices && p.choices.length) {
          var list = document.createElement("ul");
          p.choices.forEach(function (c) {
            var li = document.createElement("li");
            li.textContent = c;
            list.appendChild(li);
          });
          item.appendChild(list);
        }
        var work = document.createElement("div");
        work.className = "ws-problem__work";
        work.setAttribute("aria-hidden", "true");
        item.appendChild(work);
        sheet.appendChild(item);
      });

      var key = document.createElement("section");
      key.className = "answer-key";
      key.hidden = false;
      key.appendChild(document.createElement("h2")).textContent = "Answer key (separate printed page)";
      exp.answerKey.forEach(function (k, idx) {
        var item = document.createElement("div");
        item.className = "answer-key__item";
        var q = document.createElement("p");
        q.innerHTML = "<span class='ws-problem__num'>" + (idx + 1) + ".</span> <span class='ans'>Problem " + k.id + "</span>";
        item.appendChild(q);
        var a = document.createElement("p");
        a.innerHTML = "<span class='ans'>Answer:</span> ";
        proseInto(a, String(k.answer));
        item.appendChild(a);
        var sol = document.createElement("p");
        sol.className = "sol";
        sol.innerHTML = "<span class='ans'>Solution:</span> ";
        proseInto(sol, k.solution);
        item.appendChild(sol);
        key.appendChild(item);
      });
      sheet.appendChild(key);

      view.appendChild(sheet);
      window.PP.math.render(view);
    },

    exportJSON: function () {
      if (!current) return;
      download("worksheet-phase-" + current.phase + "-seed-" + current.seed + ".json",
        JSON.stringify(current, null, 2), "application/json");
    },

    exportCsv: function (phase) {
      fetchBank(phase).then(function (bank) {
        download("bank-phase-" + phase + ".csv", bankToCsv(bank), "text/csv");
      });
    }
  };

  window.PP = window.PP || {};
  window.PP.worksheet = worksheet;
})();
