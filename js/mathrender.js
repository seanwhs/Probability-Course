/**
 * Probability Portal — math rendering.
 *
 * Loads KaTeX from the pinned CDN with subresource integrity and a bounded
 * timeout (config: content/math-config.json, mirrored into the build manifest).
 * On any failure the renderer degrades to `fallbackMode` — TeX source shown in
 * styled code blocks — and reports it on the status element. Never silent.
 *
 * Inline math uses $…$ and display math $$…$$ (delimiters configurable).
 * js/render.js pre-splits math from markdown, so this module only needs to
 * transform elements: [data-tex] (inline) and [data-tex-display] (display).
 */
(function () {
  "use strict";

  var config = null;
  var loaded = false;
  var failed = false;
  var pending = [];

  function cfg() {
    if (config) return config;
    var m = window.PP_MANIFEST || {};
    config = m.math || {
      // Mirror of content/math-config.json for the (never expected) case of a
      // manifest without math config; keeps behavior defined rather than crashing.
      engine: "katex",
      engineVersion: "0.19.1",
      cdnBaseJs: "https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.js",
      cdnBaseCss: "https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css",
      sri: {
        js: "sha384-a1WQdjRj162i159OYq041X6I4K8NenkrI09LlPmiHg0YOb7CR+wJOraXwK9abpnE",
        css: "sha384-WwGtaC6ywCHxA5cstpj/3+xIZvTez8dq2IcBQaXRkenHZ7FVVq1ZROtURwfbtTlG"
      },
      loadTimeoutMs: 12000,
      fallbackMode: "tex-source",
      maxRenderChars: 6000
    };
    return config;
  }

  function injectCss() {
    if (document.querySelector("link[data-katex-css]")) return;
    var c = cfg();
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = c.cdnBaseCss;
    link.setAttribute("integrity", c.sri.css);
    link.setAttribute("crossorigin", "anonymous");
    link.setAttribute("data-katex-css", "1");
    document.head.appendChild(link);
  }

  /** Load katex.min.js with SRI + timeout; resolves true on success. */
  function loadEngine() {
    if (loaded) return Promise.resolve(true);
    if (failed) return Promise.resolve(false);
    if (loadEngine._promise) return loadEngine._promise;
    injectCss();
    var c = cfg();
    loadEngine._promise = new Promise(function (resolve) {
      var script = document.createElement("script");
      var timedOut = false;
      var timer = window.setTimeout(function () {
        timedOut = true;
        script.remove();
        failed = true;
        resolve(false);
      }, c.loadTimeoutMs);
      script.src = c.cdnBaseJs;
      script.async = true;
      script.setAttribute("integrity", c.sri.js);
      script.setAttribute("crossorigin", "anonymous");
      script.onload = function () {
        window.clearTimeout(timer);
        if (timedOut || typeof window.katex === "undefined") { failed = true; resolve(false); return; }
        loaded = true;
        resolve(true);
      };
      script.onerror = function () {
        window.clearTimeout(timer);
        failed = true;
        resolve(false);
      };
      document.head.appendChild(script);
    });
    return loadEngine._promise;
  }

  function toSource(el, tex, display) {
    el.removeAttribute("data-tex");
    el.removeAttribute("data-tex-display");
    el.classList.add("math-source");
    el.textContent = (display ? "$$ " : "$ ") + tex + (display ? " $$" : " $");
  }

  function renderEl(el, tex, display) {
    var c = cfg();
    if (loaded && window.katex) {
      if (tex.length > c.maxRenderChars) { toSource(el, tex, display); return; }
      try {
        window.katex.render(tex, el, {
          displayMode: display,
          throwOnError: false,
          strict: false,
          trust: false,
          output: "htmlAndMathml"
        });
        return;
      } catch (err) { /* fall through to source view */ }
    }
    toSource(el, tex, display);
  }

  function drain() {
    var queue = pending;
    pending = [];
    queue.forEach(function (item) { renderEl(item.el, item.tex, item.display); });
  }

  var math = {
    /** Status string for diagnostics ("loaded" | "fallback" | "pending"). */
    status: function () { return loaded ? "loaded" : (failed ? "fallback" : "pending"); },

    /** Register an element for rendering. Safe to call before KaTeX arrives. */
    queue: function (el, tex, display) {
      pending.push({ el: el, tex: tex, display: display });
      if (loaded) drain();
      else loadEngine().then(function (ok) {
        if (ok) drain();
        else {
          // Engine unavailable (offline / blocked): every queued element degrades
          // to readable TeX source immediately.
          drain();
        }
      });
    },

    /** Render all [data-tex] / [data-tex-display] descendants of root. */
    render: function (root) {
      var els = (root || document).querySelectorAll("[data-tex],[data-tex-display]");
      Array.prototype.forEach.call(els, function (el) {
        var display = el.hasAttribute("data-tex-display");
        var tex = el.getAttribute("data-tex") || el.getAttribute("data-tex-display") || "";
        math.queue(el, tex, display);
      });
    },

    /** Load the engine eagerly (called by pages that always contain math). */
    preload: function () { return loadEngine(); }
  };

  window.PP = window.PP || {};
  window.PP.math = math;
})();
