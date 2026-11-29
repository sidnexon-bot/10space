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


  /* Drive na počítači: vlevo strom složek (třetí panel vedle seznamu a podrobností) */
  var ROOT = "0B23cZAlYDWOndmtIZU45WWJrbWM", open = {}, lastSig = "";
  function allowed(id) { return !window.getUserAccess || window.getUserAccess(id) !== "none"; }
  function kids(pid) {
    var F = window.driveFolders || {};
    return Object.keys(F).filter(function (id) { return F[id].parentId === pid && allowed(id); })
      .sort(function (a, b) { return String(F[a].name).localeCompare(String(F[b].name), "cs"); });
  }
  function chain(id) { var F = window.driveFolders || {}, p = []; while (id && F[id] && id !== ROOT && p.length < 40) { p.push(id); id = F[id].parentId; } return p; }
  function esc2(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var FOLDER_IC = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.2l1.8 2H19.5A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" fill="rgba(255,185,0,.32)" stroke="#c99a1c" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  function row(id, name, depth, cur, hasKids, isOpen) {
    return '<div class="flt-row' + (id === cur ? ' sel' : '') + '" data-id="' + esc2(id) + '" style="padding-left:' + (8 + depth * 14) + 'px" role="treeitem"' + (hasKids ? ' aria-expanded="' + isOpen + '"' : '') + '>' +
      (hasKids ? '<button type="button" class="flt-chev' + (isOpen ? ' on' : '') + '" data-tog="' + esc2(id) + '" aria-label="' + (isOpen ? 'Sbalit' : 'Rozbalit') + '"><svg viewBox="0 0 24 24" width="12" height="12"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' : '<span class="flt-chev"></span>') +
      FOLDER_IC + '<span class="flt-name">' + esc2(name) + '</span></div>';
  }
  function branch(pid, depth, cur) {
    var F = window.driveFolders || {}, out = "";
    kids(pid).forEach(function (id) {
      var k = kids(id), isOpen = !!open[id] && k.length > 0;
      out += row(id, F[id].name, depth, cur, k.length > 0, isOpen);
      if (isOpen) out += branch(id, depth + 1, cur);
    });
    return out;
  }
  function treeRender() {
    var host = document.getElementById("fl-tree"); if (!host) return;
    var cur = window.currentFolder || ROOT, F = window.driveFolders || {};
    chain(cur).slice(1).forEach(function (id) { open[id] = true; });
    var sig = Object.keys(F).length + "|" + cur + "|" + Object.keys(open).filter(function (k) { return open[k]; }).join(",");
    if (sig === lastSig && host.firstChild) return;
    lastSig = sig;
    host.innerHTML = '<div class="flt-head">Složky</div>' + row(ROOT, "Drive", 0, cur, false, true) + branch(ROOT, 1, cur);
  }
  function treeShow() {
    var on = !!document.querySelector("#tab-folders.active") && document.body.classList.contains("fl-split") && mq.matches;
    document.body.classList.toggle("fl-tree-on", on);
    if (on) treeRender();
  }
  function treeStart() {
    var ab = document.querySelector(".app-body"); if (!ab || document.getElementById("fl-tree")) return;
    var host = document.createElement("aside"); host.id = "fl-tree"; host.setAttribute("role", "tree"); host.setAttribute("aria-label", "Složky");
    ab.insertBefore(host, ab.querySelector(".main-content"));
    host.addEventListener("click", function (e) {
      var tg = e.target.closest && e.target.closest("[data-tog]");
      if (tg) { e.stopPropagation(); var id = tg.dataset.tog; open[id] = !open[id]; lastSig = ""; treeRender(); return; }
      var r = e.target.closest && e.target.closest(".flt-row"); if (!r) return;
      var id2 = r.dataset.id;
      if (id2 === ROOT) { if (window.navigateToDriveFolderById) window.navigateToDriveFolderById(null); }
      else if (window.navigateToDriveFolder) window.navigateToDriveFolder(id2);
    });
    var bc = document.getElementById("breadcrumb"); if (bc) new MutationObserver(treeShow).observe(bc, { childList: true, subtree: true });
    var tabs = document.querySelector(".sidebar-tabs"); if (tabs) new MutationObserver(treeShow).observe(tabs, { subtree: true, attributes: true, attributeFilter: ["class"] });
    setInterval(treeShow, 1500);
    treeShow();
  }

  function start() {
    if (window.innerWidth >= 1025) document.body.classList.add("fl-split");
    treeStart();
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
