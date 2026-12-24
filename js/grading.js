/* Probability Portal: answer entry, local grading and improvement tips. */
(function () {
  "use strict";
  var N = "-?\\d+(?:\\.\\d+)?(?:/\\d+)?";

  function value(s) {
    var t = String(s).trim().replace(/,(?=\d{3})/g, ""), pct = /%$/.test(t);
    t = t.replace(/%$/, "").trim();
    if (!new RegExp("^" + N + "$").test(t)) return NaN;
    var p = t.split("/"), v = p.length > 1 ? p[0] / p[1] : Number(t);
    return pct ? v / 100 : v;
  }

  /* Returns [{label, raw}] when the model answer is safely checkable, else null. */
  function parts(answer) {
    var a = String(answer).trim();
    if (new RegExp("^" + N + "(\\s+(and|vs)\\s+" + N + ")*$").test(a)) {
      var list = a.split(/\s+(?:and|vs)\s+/);
      return list.map(function (raw, i) { return { label: list.length > 1 ? "Value " + (i + 1) + " (in question order)" : "Your answer", raw: raw }; });
    }
    var out = a.split(/[;,]\s+/).map(function (seg) {
      var m = seg.match(new RegExp("^(.+?)\\s*=\\s*(" + N + ")$"));
      return m && { label: m[1], raw: m[2] };
    });
    return out.every(Boolean) ? out : null;
  }

  function near(x, raw) {
    var v = value(raw), d = (raw.split(".")[1] || "").length;
    if (raw.indexOf("/") === -1 && !d) return x === v;
    return Math.abs(x - v) <= Math.max(d ? 0.6 * Math.pow(10, -d) : 0, 0.005 * Math.abs(v)) + 1e-12;
  }

  function tip(x, raw) {
    var v = value(raw);
    if (isNaN(x)) return "Enter a number, fraction or percentage, such as 0.25, 1/4 or 25%.";
    if (near(x / 100, raw)) return "This looks like a percentage. Add % or divide by 100.";
    if (v > 0 && v < 1 && near(1 - x, raw)) return "You found the complement. Check which event the question asks for.";
    if (v > 0 && (near(x * x, raw) || near(Math.sqrt(Math.abs(x)), raw))) return "Check whether the question wants the variance or the standard deviation.";
    if (near(-x, raw)) return "Check the sign.";
    if (Math.abs(x - v) <= 0.05 * Math.abs(v)) return "Very close. Keep more decimal places until the final step.";
    return "Write down the events or distribution and its parameters, then redo the calculation.";
  }

  function make(tag, text, parent) {
    var e = document.createElement(tag);
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function attach(exp, view) {
    var score = {}, total = make("p");
    total.className = "pp-grade";
    total.setAttribute("role", "status");
    view.querySelectorAll(".ws-problem").forEach(function (item, i) {
      var p = exp.problems[i], k = exp.answerKey[i];
      var box = make("div", "", item), fields = [], check, spec = null;
      box.className = "pp-grade";
      if (p.choices && p.choices.length) {
        var ul = item.querySelector("ul");
        if (ul) ul.hidden = true;
        p.choices.forEach(function (c) {
          var l = make("label", "", box), r = make("input", "", l);
          l.style.display = "block";
          r.type = "radio"; r.name = "pp-" + p.id; r.value = c;
          l.appendChild(document.createTextNode(" " + c));
        });
        check = function () {
          var r = box.querySelector("input:checked");
          if (!r) return { msg: "Choose an option first." };
          var ok = r.value === String(k.answer);
          return { ok: ok, msg: ok ? "Correct." : "Not quite. Test your choice against the definition or a small example, then try again." };
        };
      } else if (p.type === "numeric" && (spec = parts(k.answer))) {
        spec.forEach(function (s) {
          var l = make("label", s.label + ": ", box), f = make("input", "", l);
          l.style.display = "block"; f.type = "text"; fields.push(f);
        });
        check = function () {
          if (fields.some(function (f) { return !f.value.trim(); })) return { msg: "Fill in every box first." };
          var tips = [];
          spec.forEach(function (s, j) {
            var x = value(fields[j].value);
            if (!near(x, s.raw)) tips.push(s.label + ": " + tip(x, s.raw));
          });
          return { ok: !tips.length, msg: tips.length ? "Not yet. " + tips.join(" ") : "Correct." };
        };
      } else {
        var area = make("textarea", "", box);
        area.rows = 4; area.style.width = "100%";
        area.setAttribute("aria-label", "Your working for question " + (i + 1));
        check = function () {
          return { msg: area.value.trim() ? "Compare with the model solution below. Did you state your assumptions, justify each step and reach the same conclusion?" : "Write your working first.", show: !!area.value.trim() };
        };
      }
      var btn = make("button", "Check answer", box), out = make("p", "", box);
      btn.type = "button"; btn.className = "btn btn--ghost";
      out.setAttribute("role", "status");
      btn.addEventListener("click", function () {
        var res = check();
        out.textContent = res.msg;
        if (res.ok === undefined && !res.show) return;
        if (res.ok !== undefined && !(p.id in score)) score[p.id] = res.ok;
        var ids = Object.keys(score);
        total.textContent = "First-attempt score: " + ids.filter(function (id) { return score[id]; }).length + "/" + ids.length;
        var sol = view.querySelectorAll(".answer-key__item")[i];
        if (sol && !box.querySelector("details")) {
          var d = make("details", "", box);
          make("summary", "Show model solution", d);
          var copy = sol.cloneNode(true);
          copy.className = "";
          d.appendChild(copy);
          d.open = !!res.show;
        }
      });
    });
    view.querySelector(".worksheet-sheet").insertBefore(total, view.querySelector(".ws-problem"));
  }

  var style = make("style", "@media screen{.answer-key{display:none}} @media print{.pp-grade{display:none}.worksheet-sheet ul[hidden]{display:block!important}}", document.head);
  var render = window.PP.worksheet.render;
  window.PP.worksheet.render = function (exp, view) {
    render.call(this, exp, view);
    attach(exp, view);
    window.PP.math.render(view);
  };
})();
