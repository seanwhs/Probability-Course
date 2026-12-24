/**
 * Probability Portal — phase content renderer.
 *
 * Author once, filter at render: every block carries one rigor level; this
 * module builds the DOM and PP.rigor.applyTo() filters it. Markdown support is
 * intentionally small (paragraphs, bold, emphasis, code, lists, links) plus
 * $…$ / $$…$$ math extraction, because all content is authored in-house.
 */
(function () {
  "use strict";

  /* ---------------- small utilities ---------------- */

  function resolve(path) {
    var m = window.PP_MANIFEST;
    if (m && m.files && m.files[path] && m.files[path].hashed) return m.files[path].hashed;
    return path;
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  var MD = window.PP.mdmath;

  /** Build a .prose div from markdown with math placeholders queued for KaTeX. */
  function proseFrom(md) {
    var box = el("div", "prose");
    MD.splitMath(md).forEach(function (part) {
      if (part.t === "md") {
        box.insertAdjacentHTML("beforeend", MD.mdToHtml(part.s, function (tex, display) {
          return '<code class="math-source">' + MD.escapeHtml((display ? "$$ " : "$ ") + tex + (display ? " $$" : " $")) + "</code>";
        }));
      } else {
        var span = el(part.display ? "div" : "span", part.display ? "math-block" : null);
        if (part.display) span.style.cssText = "display:block;margin:0.75rem 0;overflow-x:auto;";
        span.setAttribute("data-tex" + (part.display ? "-display" : ""), part.s);
        box.appendChild(span);
        window.PP.math.queue(span, part.s, !!part.display);
      }
    });
    return box;
  }

  function chip(text, variant) {
    var c = el("span", "chip" + (variant ? " chip--" + variant : ""));
    c.textContent = text;
    return c;
  }

  function paramsTable(params) {
    var wrap = el("div", "table-scroll");
    var table = el("table", "params-table");
    var thead = el("thead");
    var hrow = el("tr");
    ["Parameter", "Value", "Unit", "Status"].forEach(function (h) { hrow.appendChild(el("th", null, h)); });
    thead.appendChild(hrow);
    table.appendChild(thead);
    var tbody = el("tbody");
    (params || []).forEach(function (p) {
      var tr = el("tr");
      tr.appendChild(el("td", null, p.name));
      tr.appendChild(el("td", null, String(p.value)));
      tr.appendChild(el("td", null, p.unit));
        var td = el("td");
        td.appendChild(chip(p.marking, "warn"));
        if (p.note) td.appendChild(document.createTextNode(" " + p.note));
        tr.appendChild(td);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  /* ---------------- block builders ---------------- */

  function buildLabPanel(labDef) {
    var panel = el("section", "lab-panel" + (labDef.trap ? " lab-panel--trap" : ""));
    panel.setAttribute("data-lab-id", labDef.id);
    var head = el("div", "lab-panel__head");
    var h = el("h3", null, labDef.title);
    head.appendChild(h);
    head.appendChild(chip(labDef.trap ? "Trap lab" : "Pyodide lab", labDef.trap ? "trap" : "neutral"));
    if (labDef.packages && labDef.packages.length) head.appendChild(chip("packages: " + labDef.packages.join(", "), "neutral"));
    panel.appendChild(head);
    var body = el("div", "lab-panel__body");

    var meta = el("dl", "lab-meta");
    [["Seed policy", labDef.seedPolicy], ["Sample size", String(labDef.sampleSize)], ["Estimator", labDef.estimator], ["Observe as n grows", labDef.observe]].forEach(function (pair) {
      var dt = el("dt", null, pair[0]);
      var dd = el("dd", null, pair[1]);
      meta.appendChild(dt); meta.appendChild(dd);
    });
    body.appendChild(meta);

    var actions = el("div", "lab-actions");
    var runBtn = el("button", "btn btn--primary");
    runBtn.type = "button";
    runBtn.setAttribute("data-lab-run", labDef.id);
    runBtn.textContent = "Run lab";
    actions.appendChild(runBtn);
    var status = el("span", "lab-status");
    status.setAttribute("data-lab-status", labDef.id);
    actions.appendChild(status);
    body.appendChild(actions);

    if (labDef.widget) {
      // JS widget labs: no Python runtime; the widget renders into this node.
      runBtn.textContent = "Run demo";
      var widgetBox = el("div");
      widgetBox.setAttribute("data-widget", labDef.widget);
      body.appendChild(widgetBox);
      var fbW = el("div", "lab-fallback");
      fbW.setAttribute("data-lab-fallback", labDef.id);
      fbW.hidden = true;
      body.appendChild(fbW);
      var detailsW = el("details", "code-details");
      detailsW.appendChild(el("summary", null, "View demo code and pinned expected output"));
      var codeW = el("pre", "lab-code");
      codeW.setAttribute("data-lab-code", labDef.id);
      codeW.textContent = "/* loading " + labDef.codePath + " … */";
      detailsW.appendChild(codeW);
      detailsW.appendChild(el("p", null, "Pinned expected output:"));
      var expW = el("pre", "lab-code");
      expW.textContent = labDef.expectedOutput;
      detailsW.appendChild(expW);
      body.appendChild(detailsW);
      panel.appendChild(body);
      return panel;
    }

    var out = el("div", "lab-output");
    out.setAttribute("data-lab-output", labDef.id);
    out.setAttribute("role", "status");
    out.setAttribute("aria-live", "polite");
    out.setAttribute("aria-label", "Lab output for " + labDef.title);
    body.appendChild(out);

    var fb = el("div", "lab-fallback");
    fb.setAttribute("data-lab-fallback", labDef.id);
    fb.hidden = true;
    body.appendChild(fb);

    var details = el("details", "code-details");
    var summary = el("summary", null, "View lab code and pinned expected output");
    details.appendChild(summary);
    var code = el("pre", "lab-code");
    code.setAttribute("data-lab-code", labDef.id);
    code.textContent = "/* loading " + labDef.codePath + " … */";
    details.appendChild(code);
    var expHead = el("p", null, "Pinned expected output:");
    details.appendChild(expHead);
    var exp = el("pre", "lab-code");
    exp.textContent = labDef.expectedOutput;
    details.appendChild(exp);
    body.appendChild(details);

    panel.appendChild(body);
    return panel;
  }

  function buildTrapCard(trap, labsById) {
    var card = el("section", "trap-card");
    card.id = trap.id;
    var head = el("div", "trap-card__head");
    head.appendChild(el("span", "trap-card__label", "Reasoning Trap"));
    var h = el("h3", null, trap.name);
    head.appendChild(h);
    head.appendChild(chip("trap", "trap"));
    card.appendChild(head);
    var body = el("div", "trap-card__body");

    body.appendChild(el("p", "prose", trap.scenario.split("\n").map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) { return l; }).join(" ")));
    if (trap.parameters && trap.parameters.length) body.appendChild(paramsTable(trap.parameters));

    var labDef = labsById[trap.labId];
    if (labDef) {
      var wrapper = el("div");
      wrapper.setAttribute("data-rigor", labDef.rigor || "applied");
      wrapper.appendChild(buildLabPanel(labDef));
      body.appendChild(wrapper);
    }

    var deriv = el("div");
    deriv.appendChild(el("p", "trap-card__label", "Corrective derivation"));
    deriv.appendChild(proseFrom(trap.derivation));
    body.appendChild(deriv);

    body.appendChild(buildSelfcheck(trap.selfcheck.question, trap.selfcheck.answer, trap.id));
    card.appendChild(body);
    return card;
  }

  function buildSelfcheck(question, answer, keyId) {
    var box = el("section", "selfcheck");
    box.setAttribute("data-selfcheck", keyId || "");
    box.appendChild(el("p", "selfcheck__q", question));
    var row = el("div", "selfcheck__row");
    var input = el("input");
    input.type = "text";
    input.setAttribute("aria-label", "Your answer");
    row.appendChild(input);
    var check = el("button", "btn btn--primary");
    check.type = "button";
    check.textContent = "Check";
    row.appendChild(check);
    var reveal = el("button", "selfcheck__reveal");
    reveal.type = "button";
    reveal.textContent = "Reveal answer";
    row.appendChild(reveal);
    var feedback = el("span", "selfcheck__feedback");
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    row.appendChild(feedback);
    box.appendChild(row);
    var answerBox = el("div", "selfcheck__answer");
    answerBox.hidden = true;
    var ansLabel = el("strong", null, "Answer: ");
    answerBox.appendChild(ansLabel);
    answerBox.appendChild(document.createTextNode(answer));
    box.appendChild(answerBox);

    function norm(s) {
      return String(s).trim().toLowerCase().replace(/\s+/g, " ").replace(/[,%$]/g, "").replace(/≈/g, "=");
    }
    check.addEventListener("click", function () {
      var user = input.value;
      var ok = norm(user) === norm(answer) || numericClose(user, answer);
      feedback.setAttribute("data-state", ok ? "correct" : "incorrect");
      feedback.textContent = ok ? "Correct." : "Not yet — try again, or reveal the answer.";
      if (box._phaseNum && box._topicId) window.PP.mastery.recordSelfCheck(box._phaseNum, box._topicId, ok);
      if (ok) answerBox.hidden = false;
    });
    reveal.addEventListener("click", function () {
      answerBox.hidden = !answerBox.hidden;
      if (box._phaseNum && box._topicId && !answerBox.hidden) {
        window.PP.mastery.recordSelfCheck(box._phaseNum, box._topicId, false);
      }
    });
    return box;
  }

  function numericClose(user, answer) {
    var a = parseFloat(String(answer).replace(/[^0-9eE+\-./]/g, ""));
    var b = parseFloat(String(user).replace(/[^0-9eE+\-./]/g, ""));
    if (isNaN(a) || isNaN(b)) return false;
    var scale = Math.max(Math.abs(a), 1e-9);
    return Math.abs(a - b) / scale <= 0.02;
  }

  function buildStoryCard(story) {
    var card = el("section", "story-card");
    card.id = story.id;
    var head = el("div", "story-card__head");
    head.appendChild(chip("Case study", "neutral"));
    head.appendChild(chip(story.theme, "neutral"));
    head.appendChild(chip(story.tone, "neutral"));
    var h = el("h3", null, story.title);
    head.appendChild(h);
    card.appendChild(head);
    card.appendChild(el("p", "story-card__setting", story.setting));
    var body = el("div", "story-card__body");
    body.appendChild(proseFrom(story.narrative));
    body.appendChild(paramsTable(story.parameters));
    card.appendChild(body);
    return card;
  }

  function buildBlock(block, ctx) {
    var wrap = el("div");
    wrap.setAttribute("data-rigor", block.rigor);
    wrap.className = "content-block";
    switch (block.kind) {
      case "prose":
        wrap.appendChild(proseFrom(block.md));
        break;
      case "definition":
      case "formula":
      case "derivation":
      case "measure-note": {
        var card = el("div", "block-card block-card--" + block.kind);
        card.appendChild(el("p", "block-card__title", (block.title || block.kind) + "  "));
        card.appendChild(proseFrom(block.md));
        wrap.appendChild(card);
        break;
      }
      case "example": {
        var ex = el("div", "block-card");
        if (block.title) ex.appendChild(el("p", "block-card__title", "Worked example — " + block.title));
        ex.appendChild(proseFrom(block.md));
        wrap.appendChild(ex);
        break;
      }
      case "story": {
        var story = ctx.storiesById[block.storyId];
        if (story) wrap.appendChild(buildStoryCard(story));
        break;
      }
      case "lab": {
        var lab = ctx.labsById[block.labId];
        if (lab) wrap.appendChild(buildLabPanel(lab));
        break;
      }
      case "trap": {
        var trap = ctx.trapsById[block.trapId];
        if (trap) wrap.appendChild(buildTrapCard(trap, ctx.labsById));
        break;
      }
      case "selfcheck": {
        var sc = buildSelfcheck(block.question, block.answer, ctx.topicId);
        sc._phaseNum = ctx.phaseNum;
        sc._topicId = ctx.topicId;
        wrap.appendChild(sc);
        break;
      }
      case "image": {
        var fig = document.createElement("figure");
        fig.style.margin = "0 0 1.25rem";
        var img = el("img");
        img.src = resolve(block.src);
        img.alt = block.alt || "";
        img.loading = "lazy";
        img.style.cssText = "max-width:100%;height:auto;border:1px solid var(--line);border-radius:var(--r-2);background:var(--paper-raised)";
        fig.appendChild(img);
        if (block.caption) {
          var cap = el("figcaption", null, block.caption);
          cap.style.cssText = "font-size:var(--fs--1);color:var(--ink-soft);margin-top:var(--sp-2)";
          fig.appendChild(cap);
        }
        wrap.appendChild(fig);
        break;
      }
      default:
        break;
    }
    return wrap;
  }

  /* ---------------- phase rendering ---------------- */

  function renderPhase(phase, container) {
    container.innerHTML = "";

    var bc = el("nav", "breadcrumb");
    bc.setAttribute("aria-label", "Breadcrumb");
    var home = el("a", null, "Home");
    home.href = "./index.html";
    bc.appendChild(home);
    bc.appendChild(document.createTextNode(" / Phase " + phase.number + " — " + phase.title));
    container.appendChild(bc);

    var head = el("header", "phase-head");
    head.appendChild(el("p", "hero__kicker", "Phase " + phase.number + " of 6"));
    head.appendChild(el("h1", null, phase.title));
    head.appendChild(el("p", "phase-sub", phase.subtitle));
    var metaRow = el("div", "phase-meta");
    phase.prereqs.forEach(function (p) { metaRow.appendChild(chip("prereq: " + p)); });
    metaRow.appendChild(chip("~" + phase.estMinutes + " min", "neutral"));
    if (phase.traps.length) metaRow.appendChild(chip(phase.traps.length + " reasoning trap" + (phase.traps.length > 1 ? "s" : ""), "trap"));
    head.appendChild(metaRow);
    head.appendChild(proseFrom(phase.summary));
    container.appendChild(head);

    // Prereq warning: warn, never block. Dismissible, persisted.
    var notice = el("div", "notice");
    notice.setAttribute("data-prereq-notice", phase.id);
    var icon = el("span", null, "◆");
    icon.setAttribute("aria-hidden", "true");
    notice.appendChild(icon);
    notice.appendChild(el("span", null, phase.prereqNote));
    var dismiss = el("button", "notice__dismiss");
    dismiss.setAttribute("aria-label", "Dismiss prerequisite note");
    dismiss.textContent = "×";
    dismiss.addEventListener("click", function () {
      notice.hidden = true;
      window.PP.rigor.dismiss("prereq-" + phase.id);
    });
    notice.appendChild(dismiss);
    if (window.PP.rigor.dismissed("prereq-" + phase.id)) notice.hidden = true;
    container.appendChild(notice);

    var nav = el("nav", "topic-nav");
    nav.setAttribute("aria-label", "Topics in phase " + phase.number);
    nav.appendChild(el("h2", null, "Contents"));
    var ol = el("ol");
    phase.topics.forEach(function (topic) {
      var li = el("li");
      var a = el("a");
      a.href = "#" + topic.id;
      a.setAttribute("data-topic-link", topic.id);
      a.appendChild(el("span", null, topic.title));
      li.appendChild(a);
      ol.appendChild(li);
    });
    nav.appendChild(ol);
    // The sidebar slot lives outside the rendered container (site/learn.html
    // learn-layout grid); fall back to in-flow placement where absent.
    var navSlot = document.querySelector("[data-topic-nav-slot]");
    if (navSlot) { navSlot.innerHTML = ""; navSlot.appendChild(nav); }
    else { container.appendChild(nav); }

    var ctx = {
      phaseNum: phase.number,
      topicId: null,
      storiesById: {},
      trapsById: {},
      labsById: {}
    };
    phase.stories.forEach(function (s) { ctx.storiesById[s.id] = s; });
    phase.traps.forEach(function (t) { ctx.trapsById[t.id] = t; });
    phase.labs.forEach(function (l) { ctx.labsById[l.id] = l; });

    var masteryStrip = el("div", "mastery-strip");
    var bar = el("div", "progress");
    var barFill = el("div", "progress__bar");
    barFill.style.width = "0%";
    bar.appendChild(barFill);
    var label = el("span", null, "");
    masteryStrip.appendChild(bar);
    masteryStrip.appendChild(label);
    container.appendChild(masteryStrip);
    function refreshMastery() {
      var s = window.PP.mastery.summary(phase.number, phase.topics.length, phase.labs.length);
      barFill.style.width = (phase.topics.length ? Math.round(100 * s.visitedTopics / phase.topics.length) : 0) + "%";
      label.textContent = s.visitedTopics + "/" + phase.topics.length + " topics visited · " + s.labsDone + "/" + phase.labs.length + " labs run · self-checks " + s.selfChecksCorrect + "/" + s.selfChecksAttempts + " correct";
      phase.topics.forEach(function (topic) {
        var link = container.querySelector("[data-topic-link='" + topic.id + "']");
        if (link && window.PP.mastery.state.phases["p" + phase.number].topics[topic.id]) {
          if (window.PP.mastery.state.phases["p" + phase.number].topics[topic.id].visited) {
            var dot = el("span", "visited-dot");
            dot.title = "Visited";
            dot.setAttribute("aria-label", "Visited");
            link.insertBefore(dot, link.firstChild);
          }
        }
      });
    }
    document.addEventListener("pp:mastery-changed", refreshMastery);
    refreshMastery();

    phase.topics.forEach(function (topic) {
      var section = el("section", "topic-section");
      section.id = topic.id;
      section.appendChild(el("h2", null, topic.title));
      ctx.topicId = topic.id;
      topic.blocks.forEach(function (block) {
        section.appendChild(buildBlock(block, ctx));
      });
      container.appendChild(section);
      window.PP.mastery.visitTopic(phase.number, topic.id);
    });

    window.PP.mastery.visitPhase(phase.number);
    window.PP.rigor.applyTo(container);
    window.PP.math.render(container);

    // Wire every rendered lab panel to the runner (or a JS widget).
    container.querySelectorAll("[data-lab-id]").forEach(function (panel) {
      var labId = panel.getAttribute("data-lab-id");
      var labDef = ctx.labsById[labId];
      var codeEl = panel.querySelector("[data-lab-code]");
      var code = codeEl && codeEl.textContent && !/^\/\* loading/.test(codeEl.textContent.trim()) ? codeEl.textContent : null;
      if (labDef && labDef.widget) {
        var widgetEl = panel.querySelector("[data-widget]");
        var runBtn = panel.querySelector("[data-lab-run]");
        if (widgetEl && runBtn && window.PP.trapwidgets) {
          runBtn.addEventListener("click", function () {
            panel.querySelector("[data-lab-status]").textContent = "Demo running in-page (no Python needed).";
            window.PP.trapwidgets.mount(widgetEl);
            widgetEl.querySelector("button").click();
            window.PP.mastery.recordLab(phase.number, labId, true);
          });
        }
        return;
      }
      window.PP.labrunner.mount(panel, labDef, phase.number, code);
    });
  }

  /** Load a phase by number (1-6), fetch its JSON through the hashed manifest. */
  function loadPhase(num, container, statusCb) {
    var path = "content/phase-0" + num + ".json";
    if (statusCb) statusCb("Loading Phase " + num + "…");
    return fetch(resolve(path))
      .then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status + " for " + path);
        return resp.json();
      })
      .then(function (json) {
        renderPhase(json, container);
        if (statusCb) statusCb("");
        return json;
      })
      .catch(function (err) {
        if (statusCb) statusCb("");
        container.innerHTML = "";
        var notice = el("div", "notice");
        notice.appendChild(el("span", null,
          "Phase " + num + " could not be loaded (" + err.message + "). " +
          "If you opened this page from the filesystem, Chromium blocks fetch() on file:// — serve the site over HTTP: run “npm run serve” and open http://localhost:8765. " +
          "Firefox also supports file:// viewing."));
        container.appendChild(notice);
        throw err;
      });
  }

  window.PP = window.PP || {};
  window.PP.render = {
    loadPhase: loadPhase,
    renderPhase: renderPhase,
    mdToHtml: function (md) { return MD.mdToHtml(md); },
    splitMath: function (md) { return MD.splitMath(md); }
  };
})();
