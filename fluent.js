/* 10space – Fluent pro počítače (doplněk k fluent.css): indikátor vybrané položky v panelu a zvýraznění pod kurzorem (Reveal).
   Běží jen od šířky 769 px s myší; bez JS zůstane vzhled i pohyb z CSS, jen bez těchto dvou doplňků. */
(function () {
  "use strict";
  var mq = window.matchMedia ? window.matchMedia("(min-width: 769px)") : { matches: true };
  var hover = window.matchMedia ? window.matchMedia("(hover: hover)") : { matches: true };

  /* indikátor 3×16 px u vybrané záložky: jede mezi položkami, ne skáče */
  function pill() {
    var tabs = document.querySelector(".sidebar-tabs");
    if (!tabs) return;
    var p = tabs.querySelector(".fl-pill");
    if (!p) { p = document.createElement("span"); p.className = "fl-pill"; p.setAttribute("aria-hidden", "true"); tabs.appendChild(p); }
    var on = tabs.querySelector(".sidebar-tab.active");
    if (!on || !mq.matches) { tabs.style.setProperty("--fl-pill-o", "0"); return; }
    tabs.style.setProperty("--fl-pill-y", (on.offsetTop + (on.offsetHeight - 16) / 2) + "px");
    tabs.style.setProperty("--fl-pill-o", "1");
  }
  function watchTabs() {
    var tabs = document.querySelector(".sidebar-tabs");
    if (!tabs || tabs.__fl) return;
    tabs.__fl = true;
    new MutationObserver(pill).observe(tabs, { subtree: true, attributes: true, attributeFilter: ["class"] });
    pill();
    window.addEventListener("resize", pill);
  }

  /* pořadí pro postupný náběh karet a řádků (--fl-i) */
  function stagger(root) {
    var sel = ".dashboard-card, .projekt-card, .list-item, .grid-card";
    root.querySelectorAll(sel).forEach(function (el, i, all) {
      if (el.style.getPropertyValue("--fl-i") === "") el.style.setProperty("--fl-i", String(el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : i));
    });
  }

  /* Reveal: světlá skvrna sleduje kurzor na položkách panelu, řádcích a kartách */
  var REVEAL = ".sidebar-tab, .sidebar-action, .list-item, .dashboard-card, .projekt-card, .grid-card, .drive-toolbar-btn, .context-menu-item";
  function reveal() {
    if (!hover.matches) return;
    document.addEventListener("pointermove", function (e) {
      if (!mq.matches || e.pointerType === "touch") return;
      var el = e.target.closest && e.target.closest(REVEAL);
      if (!el) return;
      if (!el.classList.contains("fl-reveal")) { el.classList.add("fl-reveal"); if (/dashboard-card|projekt-card|grid-card/.test(el.className)) el.classList.add("fl-card"); }
      var r = el.getBoundingClientRect();
      el.style.setProperty("--mx", (e.clientX - r.left) + "px");
      el.style.setProperty("--my", (e.clientY - r.top) + "px");
    }, { passive: true });
    document.addEventListener("pointerout", function (e) {
      var el = e.target.closest && e.target.closest(REVEAL);
      if (el && !el.contains(e.relatedTarget)) { el.style.removeProperty("--mx"); el.style.removeProperty("--my"); }
    }, { passive: true });
  }

  function start() {
    watchTabs();
    var area = document.getElementById("content-area");
    if (area) { stagger(area); new MutationObserver(function () { stagger(area); }).observe(area, { childList: true, subtree: true }); }
    reveal();
    /* panel se může objevit až po přihlášení */
    var iv = setInterval(function () { if (document.querySelector(".sidebar-tabs")) { watchTabs(); } }, 600);
    setTimeout(function () { clearInterval(iv); }, 8000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
