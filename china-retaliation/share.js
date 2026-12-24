/* share.js: a Link, Embed, Image and Data bar under every visual that asks for one.
 *
 * Mark a visual:  <figure id="steps-by-quarter" data-share data-title="China's steps, quarter by quarter"
 *                   data-image="graphics/steps.png" data-data="measures.csv"> ... </figure>
 * Load once, at the end of <body>:  <script src="share.js"></script>  (or paste this file inline).
 *
 * Optional page settings, in <head>:
 *   <meta name="share-url" content="https://example.com/china/">   public address of the page; needed when
 *       the page runs inside a sandbox (a Claude artifact) whose own address is not shareable.
 *   <meta name="share-credit" content="Matthew Eitel">   the name on the credit line of an embed.
 *
 * Opening the page as PAGE?embed=ID shows that one visual alone, with a credit line linking back.
 * Image: uses data-image if given, else draws the visual's first <svg> or <canvas> as a PNG.
 * No button appears for something the visual cannot offer.
 */
(function () {
  "use strict";
  var d = document;
  function meta(n) { var m = d.querySelector('meta[name="' + n + '"]'); return m ? m.getAttribute("content") : ""; }
  var base = (meta("share-url") || location.href).split("#")[0].split("?")[0];
  var credit = meta("share-credit") || "Matthew Eitel";
  var params = new URLSearchParams(location.search);
  var only = params.get("embed");

  var css = [
    ".sk-bar{display:flex;flex-wrap:wrap;gap:4px 14px;margin:8px 0 0;font:500 12px/1.4 system-ui,-apple-system,sans-serif;letter-spacing:.02em}",
    ".sk-bar button,.sk-bar a{all:unset;cursor:pointer;color:var(--share-ink,inherit);opacity:.72;border-bottom:1px solid transparent}",
    ".sk-bar button:hover,.sk-bar a:hover,.sk-bar button:focus-visible,.sk-bar a:focus-visible{opacity:1;border-bottom-color:currentColor}",
    ".sk-pop{margin:8px 0 0;font:12px/1.4 system-ui,-apple-system,sans-serif}",
    ".sk-pop textarea{width:100%;box-sizing:border-box;height:5.6em;font:11px/1.4 ui-monospace,Menlo,monospace;padding:6px;border:1px solid currentColor;background:transparent;color:inherit;resize:vertical}",
    ".sk-note{opacity:.7;margin:4px 0 0}",
    ".sk-done{color:var(--share-accent,#D13B1E)!important;opacity:1!important}",
    "body.sk-embed{margin:0;padding:12px 14px}",
    "body.sk-embed .sk-hide{display:none!important}",
    ".sk-credit{margin:10px 0 0;font:12px/1.4 system-ui,-apple-system,sans-serif;opacity:.75}",
    ".sk-credit a{color:inherit}"
  ].join("");
  var st = d.createElement("style"); st.textContent = css; d.head.appendChild(st);

  function slug(s) { return (s || "visual").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "visual"; }
  function el(tag, attrs, text) { var e = d.createElement(tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; return e; }
  function linkFor(id) { return base + "#" + id; }
  function embedFor(id) { return base + "?embed=" + encodeURIComponent(id); }

  function copy(text, btn, label) {
    function ok() { btn.textContent = "Copied"; btn.classList.add("sk-done"); setTimeout(function () { btn.textContent = label; btn.classList.remove("sk-done"); }, 1600); }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(ok, function () { fallback(); });
    } else fallback();
    function fallback() {
      var t = el("textarea", { "aria-hidden": "true" }); t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
      d.body.appendChild(t); t.select();
      try { d.execCommand("copy"); ok(); } catch (e) { window.prompt("Copy this:", text); }
      t.remove();
    }
  }

  function download(href, name) { var a = el("a", { href: href, download: name }); d.body.appendChild(a); a.click(); a.remove(); }

  function pngFrom(fig, name, btn) {
    var c = fig.querySelector("canvas");
    if (c) { try { download(c.toDataURL("image/png"), name); } catch (e) { btn.textContent = "Image blocked"; } return; }
    var svg = fig.querySelector("svg"); if (!svg) return;
    var box = svg.getBoundingClientRect(), w = Math.ceil(box.width) || 1200, h = Math.ceil(box.height) || 675, scale = 2;
    var clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", w); clone.setAttribute("height", h);
    var bg = getComputedStyle(d.body).backgroundColor;
    var img = new Image();
    img.onload = function () {
      var cv = el("canvas"); cv.width = w * scale; cv.height = h * scale;
      var g = cv.getContext("2d");
      g.fillStyle = (bg && bg !== "rgba(0, 0, 0, 0)") ? bg : "#ffffff"; g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(img, 0, 0, cv.width, cv.height);
      download(cv.toDataURL("image/png"), name);
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  }

  function embedCode(fig, title) {
    var h = Math.ceil(fig.getBoundingClientRect().height) + 70;
    return '<iframe src="' + embedFor(fig.id) + '" title="' + title.replace(/"/g, "&quot;") +
      '" width="100%" height="' + h + '" style="border:0;max-width:100%" loading="lazy"></iframe>';
  }

  function bar(fig) {
    var title = fig.getAttribute("data-title") || (fig.querySelector("figcaption,h2,h3") || {}).textContent || d.title;
    title = title.trim();
    if (!fig.id) fig.id = slug(title);
    var b = el("div", { "class": "sk-bar sk-hide", role: "group", "aria-label": "Share this visual" });
    var pop = el("div", { "class": "sk-pop sk-hide", hidden: "" });

    var link = el("button", { type: "button" }, "Link");
    link.addEventListener("click", function () { copy(linkFor(fig.id), link, "Link"); });
    b.appendChild(link);

    var emb = el("button", { type: "button", "aria-expanded": "false" }, "Embed");
    emb.addEventListener("click", function () {
      var open = pop.hasAttribute("hidden");
      pop.textContent = "";
      if (open) {
        var t = el("textarea", { readonly: "", "aria-label": "Embed code" }); t.value = embedCode(fig, title);
        var c = el("button", { type: "button" }, "Copy code");
        c.addEventListener("click", function () { copy(t.value, c, "Copy code"); });
        var cb = el("div", { "class": "sk-bar" }); cb.appendChild(c);
        pop.appendChild(t); pop.appendChild(cb);
        pop.appendChild(el("p", { "class": "sk-note" }, "Paste into a site that accepts HTML. Substack and email do not; use Image and Link there."));
        pop.removeAttribute("hidden"); t.focus(); t.select();
      } else pop.setAttribute("hidden", "");
      emb.setAttribute("aria-expanded", String(open));
    });
    b.appendChild(emb);

    var imgSrc = fig.getAttribute("data-image");
    if (imgSrc) {
      var a = el("a", { href: imgSrc, download: imgSrc.split("/").pop() }, "Image");
      b.appendChild(a);
    } else if (fig.querySelector("svg,canvas")) {
      var im = el("button", { type: "button" }, "Image");
      im.addEventListener("click", function () { pngFrom(fig, slug(title) + ".png", im); });
      b.appendChild(im);
    }

    var data = fig.getAttribute("data-data");
    if (data) b.appendChild(el("a", { href: data, download: data.split("/").pop() }, "Data"));

    fig.appendChild(b); fig.appendChild(pop);
  }

  function embedMode(fig) {
    d.body.classList.add("sk-embed");
    // Hide everything except the chosen visual and the chain of elements that holds it.
    var keep = new Set(); for (var n = fig; n && n !== d.body; n = n.parentElement) keep.add(n);
    (function hide(parent) {
      Array.prototype.forEach.call(parent.children, function (c) {
        if (c === fig || c.tagName === "SCRIPT" || c.tagName === "STYLE") return;
        if (keep.has(c)) { hide(c); return; }
        c.classList.add("sk-hide");
      });
    })(d.body);
    var title = (fig.getAttribute("data-title") || d.title).trim();
    var p = el("p", { "class": "sk-credit" });
    p.appendChild(d.createTextNode(credit + ", "));
    var a = el("a", { href: linkFor(fig.id), target: "_blank", rel: "noopener" }, title);
    p.appendChild(a);
    fig.appendChild(p);
    function tell() { try { parent.postMessage({ type: "share-embed-height", id: fig.id, height: d.documentElement.scrollHeight }, "*"); } catch (e) {} }
    window.addEventListener("load", tell); window.addEventListener("resize", tell); setTimeout(tell, 300);
  }

  function run() {
    var figs = d.querySelectorAll("[data-share]");
    if (only) {
      var f = d.getElementById(only);
      if (f && f.hasAttribute("data-share")) { embedMode(f); return; }
    }
    Array.prototype.forEach.call(figs, bar);
  }
  // Pages that draw their charts in script run first; wait for them.
  if (d.readyState === "complete") run(); else window.addEventListener("load", run);
})();
