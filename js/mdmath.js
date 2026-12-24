/**
 * Probability Portal — shared markdown + math-splitting pipeline.
 *
 * Used by js/render.js (browser) and build.mjs (Node, for pre-rendered
 * worksheets). Deliberately tiny: paragraphs, ul/ol, bold, em, code, links —
 * content is authored in-house. Math is split out BEFORE markdown escaping so
 * TeX is never mangled; callers hand [data-tex] elements to PP.math/KaTeX or
 * wrap them in .math-source spans for the offline view.
 */
(function (root, factory) {
  var MD = factory();
  /* browser */
  if (typeof window !== "undefined") {
    window.PP = window.PP || {};
    window.PP.mdmath = MD;
  }
  /* node (build.mjs, verify.mjs) */
  if (typeof module !== "undefined" && module.exports) {
    module.exports = MD;
  }
})(this, function () {
  "use strict";

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /** Split $…$ and $$…$$ out of markdown; returns {parts:[{t:"md"|"tex", s, display}]}. */
  function splitMath(md) {
    var parts = [];
    var rest = String(md);
    var re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/;
    while (true) {
      var match = re.exec(rest);
      if (!match) { parts.push({ t: "md", s: rest }); break; }
      if (match.index > 0) parts.push({ t: "md", s: rest.slice(0, match.index) });
      if (match[1] !== undefined) parts.push({ t: "tex", s: match[1].trim(), display: true });
      else parts.push({ t: "tex", s: match[2].trim(), display: false });
      rest = rest.slice(match.index + match[0].length);
    }
    return parts;
  }

  /** Inline markdown inside a single line (assumes math already split out). */
  function inline(s) {
    var out = escapeHtml(s);
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/(^|[\s(])\*([^*]+)\*/g, "$1<em>$2</em>");
    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
    return out;
  }

  /**
   * Markdown → HTML. `texWrap(tex, display)` decides how math tokens become
   * HTML: browser passes KaTeX placeholders; the build wraps TeX source in
   * <code class="math-source">. Defaults to the source-wrapping behavior.
   */
  function mdToHtml(md, texWrap) {
    var wrap = texWrap || function (tex, display) {
      return '<code class="math-source">' + escapeHtml((display ? "$$ " : "$ ") + tex + (display ? " $$" : " $")) + "</code>";
    };
    var html = "";
    var lines = String(md).split("\n");
    var i;
    for (i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      if (/^[-*]\s+/.test(line)) {
        var items = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
          i++;
        }
        i--;
        html += "<ul>" + items.map(function (it) { return "<li>" + inline(it) + "</li>"; }).join("") + "</ul>";
      } else if (/^\d+\.\s+/.test(line)) {
        var ordered = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          ordered.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
          i++;
        }
        i--;
        html += "<ol>" + ordered.map(function (it) { return "<li>" + inline(it) + "</li>"; }).join("") + "</ol>";
      } else {
        html += "<p>" + lineToHtml(line, wrap) + "</p>";
      }
    }
    return html;
  }

  function lineToHtml(line, wrap) {
    var html = "";
    splitMath(line).forEach(function (part) {
      if (part.t === "md") html += inline(part.s);
      else html += wrap(part.s, part.display);
    });
    return html;
  }

  return {
    escapeHtml: escapeHtml,
    splitMath: splitMath,
    inline: inline,
    mdToHtml: mdToHtml
  };
});
