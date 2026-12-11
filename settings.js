/* 10space – Nastavení člena (stránka Nastavení z profilového menu).
   Ukládá se do /userActivity/{e-mail}/settings (smí číst a zapisovat jen sám člen) a do localStorage, takže se režim použije hned
   při startu a nastavení putuje mezi zařízeními.
   • Vzhled: světlý / tmavý / podle systému,
   • Přehled: které karty se zobrazují a v jakém pořadí.
   Stránka je rozcestník (profil, skupiny s ikonami a šipkami) a podstránky Vzhled, Přehled, Správa; podstránka se zapisuje do historie (tlačítko Zpět).
   Rozhraní pro aplikaci: tenSettings.boot() (hned při startu), start() (po přihlášení), render(el) (stránka), setTheme(mode), dashboardCards(). */
(function () {
  "use strict";
  var LS = "10space-theme", LSS = "10space-settings";
  var CARDS = [
    { id: "projekty", title: "Nadcházející projekty", desc: "Nejbližší akce s počtem dní do konání" },
    { id: "recent", title: "Nedávno otevřeno", desc: "Soubory, které jsi naposledy otevřel" },
    { id: "notes", title: "Mé poznámky", desc: "Osobní poznámka, ukládá se průběžně" },
    { id: "todo", title: "To-do z projektů", desc: "Nedokončené úkoly z riderů projektů" },
    { id: "kody", title: "Otevřené kódy", desc: "Otevřené kódy projektů a režie (jen pro čtení)" },
    { id: "shares", title: "Sdílené odkazy", desc: "Aktivní odkazy sdílené mimo 10men" }
  ];
  var THEMES = [["light", "Světlý"], ["dark", "Tmavý"], ["system", "Podle systému"]];
  var S = { theme: null, dashboard: { order: CARDS.map(function (c) { return c.id; }), hidden: [] } };
  var started = false, saveTimer = 0, mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var ctx = function () { return window.__tenCtx; };
  var key = function () { var u = ctx() && ctx().user; return u && u.email ? u.email.replace(/\./g, "_").replace(/@/g, "_") : ""; };
  var ids = CARDS.map(function (c) { return c.id; });
  var card = function (id) { return CARDS.filter(function (c) { return c.id === id; })[0]; };

  // ── data ──
  function cleanDash(d) {
    d = d || {};
    var order = (Array.isArray(d.order) ? d.order : []).filter(function (i, p, a) { return ids.indexOf(i) >= 0 && a.indexOf(i) === p; });
    var hidden = (Array.isArray(d.hidden) ? d.hidden : []).filter(function (i, p, a) { return ids.indexOf(i) >= 0 && a.indexOf(i) === p; });
    ids.forEach(function (i) { if (order.indexOf(i) < 0) order.push(i); }); // nová karta se objeví na konci
    return { order: order, hidden: hidden };
  }
  function legacyTheme() { try { return localStorage.getItem("darkMode") === "1" ? "dark" : "light"; } catch (e) { return "light"; } }
  function savedTheme() { try { var t = localStorage.getItem(LS); if (t === "light" || t === "dark" || t === "system") return t; } catch (e) { /* bez uložení */ } return legacyTheme(); }
  function loadLocal() {
    S.theme = savedTheme();
    try { var raw = localStorage.getItem(LSS + ":" + key()); if (raw) S.dashboard = cleanDash(JSON.parse(raw).dashboard); } catch (e) { /* výchozí */ }
  }
  function persist() {
    try { localStorage.setItem(LS, S.theme); localStorage.setItem("darkMode", isDark() ? "1" : "0"); if (key()) localStorage.setItem(LSS + ":" + key(), JSON.stringify({ dashboard: S.dashboard })); } catch (e) { /* bez uložení */ }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      var c = ctx(); if (!c || !c.set || !key() || navigator.onLine === false) return;
      try { Promise.resolve(c.set(c.ref(c.db, "/userActivity/" + key() + "/settings"), { theme: S.theme, dashboard: S.dashboard })).catch(function () { /* zkusí se příště */ }); } catch (e) { /* offline */ }
    }, 600);
  }

  // ── vzhled ──
  function isDark() { return S.theme === "dark" || (S.theme === "system" && !!mq && mq.matches); }
  function applyTheme() {
    var d = isDark();
    document.body.classList.toggle("dark", d); document.documentElement.classList.toggle("dark", d);
    if (window.tenChrome) window.tenChrome(d);
  }
  function setTheme(mode) {
    if (mode !== "light" && mode !== "dark" && mode !== "system") return;
    S.theme = mode; applyTheme(); persist(); refreshPage();
  }
  if (mq) (mq.addEventListener ? mq.addEventListener.bind(mq, "change") : mq.addListener.bind(mq))(function () { if (S.theme === "system") applyTheme(); });

  // ── karty Přehledu ──
  function dashboardCards() { return S.dashboard.order.filter(function (i) { return S.dashboard.hidden.indexOf(i) < 0; }); }
  function setDash(next) { S.dashboard = cleanDash(next); persist(); refreshPage(); }
  function move(id, dir) {
    var vis = dashboardCards(), i = vis.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= vis.length) return;
    var order = S.dashboard.order.slice(), a = order.indexOf(vis[i]), b = order.indexOf(vis[j]);
    order[a] = vis[j]; order[b] = vis[i]; setDash({ order: order, hidden: S.dashboard.hidden });
  }
  function hide(id) { setDash({ order: S.dashboard.order, hidden: S.dashboard.hidden.concat(id) }); }
  function show(id) { setDash({ order: S.dashboard.order.filter(function (i) { return i !== id; }).concat(id), hidden: S.dashboard.hidden.filter(function (i) { return i !== id; }) }); }

  // ── stránka ──
  var area = null;
  var ICON = {
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 15 12 9 18 15"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
    minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
    grip: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>',
    sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/></svg>',
    grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>',
    tool: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.1-.6-.6-2.1z"/></svg>',
    dl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 20h14"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
  };
  var isAdminUser = function () { var u = ctx() && ctx().user; return !!u && (u.role === "ADMIN" || u.role === "Owner"); };
  var VIEW = null, VIEWS = { vzhled: "Vzhled", prehled: "Přehled", sprava: "Správa" };
  function cz(n, a, b, c) { return n === 1 ? a : n >= 2 && n <= 4 ? b : c; }
  function navRow(go, icon, color, label, value) {
    return '<button type="button" class="st-nav" data-go="' + go + '"><span class="st-nic" style="background:' + color + '" aria-hidden="true">' + ICON[icon] + '</span><span class="st-nl">' + esc(label) + (value ? '<span class="st-nsub">' + esc(value) + "</span>" : "") + "</span>" +
      (value ? '<span class="st-nv" aria-hidden="true">' + esc(value) + "</span>" : "") + '<span class="st-nchev" aria-hidden="true">' + ICON.chev + "</span></button>";
  }
  function hubHtml() {
    var u = (ctx() && ctx().user) || {}, vis = dashboardCards(), nTheme = (THEMES.filter(function (t) { return t[0] === S.theme; })[0] || THEMES[2])[1];
    var ini = String(u.name || u.email || "?").trim().split(/\s+/).filter(Boolean).map(function (w) { return w[0]; }).filter(function (c, k, a) { return k === 0 || k === a.length - 1; }).join("").toUpperCase() || "?";
    var photo = u.photoURL ? '<img src="' + esc(u.photoURL) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : "";
    var V = globalThis.TEN_VERSION || {}, date = V.date ? V.date.split("-").reverse().map(Number).join(". ") : "";
    return '<div class="dashboard-card st-grp st-prof"><span class="st-av" aria-hidden="true">' + esc(ini) + photo + '</span><span class="st-nl"><b>' + esc(u.name || u.email || "Můj profil") + "</b>" + (u.role ? '<span class="st-nsub" style="display:block">' + esc(u.role) + "</span>" : "") + "</span></div>" +
      '<h2 class="st-sec">Přizpůsobit</h2><div class="dashboard-card st-grp">' + navRow("vzhled", "sun", "#5856d6", "Vzhled", nTheme) + navRow("prehled", "grid", "#007aff", "Přehled", vis.length + " " + cz(vis.length, "karta", "karty", "karet")) + "</div>" +
      (isAdminUser() ? '<h2 class="st-sec">Správa</h2><div class="dashboard-card st-grp">' + navRow("sprava", "tool", "#ff9500", "Správa", "Převod poznámek, čísla na Disku") + "</div>" : "") +
      '<h2 class="st-sec">O aplikaci</h2><div class="dashboard-card st-grp"><div class="st-nav st-static"><span class="st-nic" style="background:#EE220C" aria-hidden="true">' + ICON.dl + '</span><span class="st-nl">10space ' + esc(V.version || "") + '<span class="st-nsub" style="display:block">Vydáno ' + esc(date) + '</span></span><button type="button" class="drive-toolbar-btn" data-check-update="1"><span id="st-upd-label">Zkontrolovat</span></button></div></div>';
  }
  function viewHtml(v) {
    if (v === "vzhled") {
      var seg = THEMES.map(function (t) { return '<button type="button" role="radio" aria-checked="' + (S.theme === t[0]) + '" class="' + (S.theme === t[0] ? "on" : "") + '" data-theme="' + t[0] + '">' + t[1] + "</button>"; }).join("");
      return '<div class="dashboard-card st-card"><div class="st-row st-row-seg"><div class="st-t"><div class="st-name">Výchozí režim</div><div class="st-desc">Světlý, tmavý, nebo podle nastavení telefonu či počítače. Platí na všech tvých zařízeních.</div></div><div class="st-seg" role="radiogroup" aria-label="Výchozí režim">' + seg + "</div></div></div>";
    }
    if (v === "sprava") {
      return '<div class="dashboard-card st-card"><div class="st-row st-row-seg"><div class="st-t"><div class="st-name">Převést poznámky na verze souborů</div><div class="st-desc">Jednorázově přiřadí dosavadní poznámky k aktuální verzi každého souboru. Původní data se nemažou a opakované spuštění nic nezdvojí.</div></div>' +
        '<div class="st-acts"><button type="button" class="drive-toolbar-btn" data-migrate-ann="1"><span id="st-mig-label">Převést poznámky</span></button></div></div></div>' +
        '<div class="dashboard-card st-card"><div class="st-row st-row-seg"><div class="st-t"><div class="st-name">Zapsat evidenční čísla na Disk</div><div class="st-desc">Zapíše evidenční číslo (i číslo skladby z repertoáru) ke každému souboru na Google Disku. Číslo pak přežije přepočet stromu i přesun souboru. Nic se nemaže a opakované spuštění doplní jen to, co chybí.</div></div>' +
        '<div class="st-acts"><button type="button" class="drive-toolbar-btn" data-backfill-evid="1"><span id="st-evid-label">Zapsat čísla</span></button></div></div></div>';
    }
    var vis = dashboardCards(), hidden = S.dashboard.hidden;
    var shown = vis.map(function (id) {
      var c = card(id);
      return '<div class="st-row" data-card="' + id + '"><button type="button" class="st-grip" data-grip="' + id + '" aria-label="Přesunout kartu ' + esc(c.title) + ' (šipky nahoru a dolů)" title="Přetáhni">' + ICON.grip + '</button>' +
        '<div class="st-t"><div class="st-name">' + esc(c.title) + '</div><div class="st-desc">' + esc(c.desc) + '</div></div><div class="st-acts">' +
        '<button type="button" class="st-ic" data-hide="' + id + '" aria-label="Odebrat z Přehledu: ' + esc(c.title) + '" title="Odebrat">' + ICON.minus + "</button></div></div>";
    }).join("");
    shown = shown ? '<div class="st-list" id="st-list">' + shown + "</div>" : '<div class="st-empty">Přehled je prázdný. Přidej karty níže.</div>';
    var more = hidden.map(function (id) {
      var c = card(id);
      return '<div class="st-row" data-card="' + id + '"><div class="st-t"><div class="st-name">' + esc(c.title) + '</div><div class="st-desc">' + esc(c.desc) + '</div></div><div class="st-acts"><button type="button" class="drive-toolbar-btn" data-show="' + id + '">' + ICON.plus + "<span>Přidat</span></button></div></div>";
    }).join("");
    var isDefault = JSON.stringify(S.dashboard) === JSON.stringify(cleanDash(null));
    return '<p class="st-hint st-lead">Vyber, které karty se na Přehledu zobrazují, a nastav jejich pořadí.</p><h2 class="st-sec">Zobrazené karty</h2><div class="dashboard-card st-card">' + shown + "</div>" +
      (more ? '<h2 class="st-sec">Skryté karty</h2><div class="dashboard-card st-card">' + more + "</div>" : "") +
      '<div class="st-foot"><button type="button" class="drive-toolbar-btn" data-reset="1"' + (isDefault ? " disabled" : "") + "><span>Obnovit výchozí Přehled</span></button></div>";
  }
  function pageHtml() {
    if (VIEW === "sprava" && !isAdminUser()) VIEW = null;
    if (document.body.classList.contains("fl-split")) { // počítač: kategorie vlevo, obsah vpravo (jako Nastavení ve Windows)
      var cur = VIEW && VIEWS[VIEW] ? VIEW : "vzhled"; VIEW = cur;
      return '<div class="st-two"><div class="cal-bar"><button type="button" class="drive-toolbar-btn st-back" data-back="1">' + ICON.back + "<span>Zpět</span></button><h2 class=\"view-h\">Nastavení</h2></div>" +
        '<div class="st-two-body"><nav class="st-two-nav" aria-label="Nastavení">' + hubHtml().replace('data-go="' + cur + '"', 'data-go="' + cur + '" data-sel="1"') + "</nav>" +
        '<section class="st-two-pane"><h2 class="st-ptitle" tabindex="-1">' + esc(VIEWS[cur]) + "</h2>" + viewHtml(cur) + "</section></div></div>";
    }
    var sub = VIEW && VIEWS[VIEW];
    return '<div class="st-wrap' + (sub ? " st-sub-view" : "") + '"><button type="button" class="drive-toolbar-btn st-back" data-back="1">' + ICON.back + "<span>" + (sub ? "Nastavení" : "Zpět") + "</span></button>" +
      (sub ? '<h1 class="st-ptitle" tabindex="-1">' + esc(VIEWS[VIEW]) + "</h1>" + viewHtml(VIEW) : '<h1 class="st-title">Nastavení</h1>' + hubHtml()) + "</div>";
  }
  function go(v, push) { // rozcestník ↔ podstránka; podstránka se zapisuje do historie, ať tlačítko Zpět (i na Androidu) vrací na rozcestník
    VIEW = v && VIEWS[v] ? v : null;
    if (push && VIEW && !document.body.classList.contains("fl-split")) { try { history.pushState({ stView: VIEW }, ""); } catch (e) { /* bez historie */ } }
    if (!area || !area.isConnected) return;
    area.innerHTML = pageHtml(); area.scrollTop = 0; if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
    var w = area.querySelector(".st-wrap"); if (w) w.classList.add("st-anim");
    var h = area.querySelector(".st-ptitle"); if (h) h.focus({ preventScroll: true });
  }
  window.addEventListener("popstate", function (e) {
    if (!area || !area.isConnected || !area.querySelector(".st-wrap")) return;
    var v = (e.state && e.state.stView) || null; if (v === VIEW) return;
    go(v, false);
  });
  function refreshPage() {
    if (!area || !area.isConnected || !area.querySelector(".st-wrap")) return;
    var top = document.scrollingElement ? document.scrollingElement.scrollTop : 0, mt = area.scrollTop;
    area.innerHTML = pageHtml(); area.scrollTop = mt; if (document.scrollingElement) document.scrollingElement.scrollTop = top;
  }
  function onClick(e) {
    var t = e.target.closest && e.target.closest("[data-theme],[data-hide],[data-show],[data-reset],[data-back],[data-check-update],[data-migrate-ann],[data-backfill-evid],[data-go]");
    if (!t || !area || !area.contains(t)) return;
    if (t.dataset.theme) return setTheme(t.dataset.theme);
    if (t.dataset.checkUpdate) {
      var lb = document.getElementById("st-upd-label"); if (lb) lb.textContent = "Kontroluji…";
      return (window.tenVersionCheck ? window.tenVersionCheck(true) : Promise.resolve(null)).then(function (r) { var l2 = document.getElementById("st-upd-label"); if (l2) l2.textContent = r === false ? "Máte nejnovější verzi" : r === null ? "Nepodařilo se zjistit" : "Nová verze " + r; });
    }
    if (t.dataset.migrateAnn) return migrateAnnotations();
    if (t.dataset.backfillEvid) return backfillEvid();
    if (t.dataset.go) return go(t.dataset.go, true);
    if (t.dataset.back) { if (!VIEW) return back(); if (history.state && history.state.stView) return history.back(); return go(null, false); }
    if (t.dataset.hide) return hide(t.dataset.hide);
    if (t.dataset.show) return show(t.dataset.show);
    if (t.dataset.reset) return setDash(null);
  }

  // ── přetahování karet (myš, dotyk i pero) a klávesnice (šipky na úchytu) ──
  var D = null;
  function dragStart(e) {
    var g = e.target.closest && e.target.closest(".st-grip"); if (!g || (e.button && e.button !== 0)) return;
    var row = g.closest(".st-row"), list = row && row.parentNode; if (!list) return;
    e.preventDefault();
    D = { row: row, list: list, startY: e.clientY, id: g.dataset.grip, pid: e.pointerId, grip: g };
    try { g.setPointerCapture(e.pointerId); } catch (x) { /* bez zachycení */ }
    row.classList.add("dragging"); list.classList.add("is-dragging");
  }
  function relayout(fn) { // přesun v DOM bez skoku: řádek zůstane pod prstem
    var r = D.row; r.style.transform = "none"; var t0 = r.getBoundingClientRect().top; fn(); var t1 = r.getBoundingClientRect().top; D.startY += t1 - t0;
  }
  function dragMove(e) {
    if (!D || e.pointerId !== D.pid) return;
    D.row.style.transform = "translateY(" + (e.clientY - D.startY) + "px)";
    for (var k = 0; k < 4; k++) {
      var rr = D.row.getBoundingClientRect(), c = rr.top + rr.height / 2, prev = D.row.previousElementSibling, next = D.row.nextElementSibling;
      if (prev && c < prev.getBoundingClientRect().top + prev.offsetHeight / 2) relayout(function () { D.list.insertBefore(D.row, prev); });
      else if (next && c > next.getBoundingClientRect().top + next.offsetHeight / 2) relayout(function () { D.list.insertBefore(next, D.row); });
      else break;
      D.row.style.transform = "translateY(" + (e.clientY - D.startY) + "px)";
    }
  }
  function dragEnd(e) {
    if (!D || (e && e.pointerId !== D.pid)) return;
    var d = D; D = null;
    try { d.grip.releasePointerCapture(d.pid); } catch (x) { /* už uvolněno */ }
    d.row.style.transform = ""; d.row.classList.remove("dragging"); d.list.classList.remove("is-dragging");
    var order = [].map.call(d.list.querySelectorAll(".st-row"), function (r) { return r.dataset.card; });
    if (order.join() !== dashboardCards().join()) setDash({ order: order.concat(S.dashboard.order.filter(function (i) { return order.indexOf(i) < 0; })), hidden: S.dashboard.hidden });
  }
  function onKey(e) {
    var g = e.target.closest && e.target.closest(".st-grip"); if (!g || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault(); var id = g.dataset.grip; move(id, e.key === "ArrowUp" ? -1 : 1);
    var again = area && area.querySelector('.st-grip[data-grip="' + id + '"]'); if (again) again.focus();
  }
  async function migrateAnnotations() {
    var c = ctx(), call = function (apply) { return c.auth.currentUser.getIdToken().then(function (tok) { return fetch(c.FUNCTIONS.migrateAnnotationsToRevisions, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify({ apply: apply }) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "Chyba"); return j; }); }); }); };
    var lb = document.getElementById("st-mig-label"); if (lb) lb.textContent = "Zjišťuji…";
    try {
      var plan = await call(false);
      if (lb) lb.textContent = "Převést poznámky";
      if (!plan.plan.length) return window.tenDialog.alert("Není co převádět" + (plan.skipped.length ? " (" + plan.skipped.length + " položek už je převedeno nebo bez aktuální verze)." : "."), { title: "Převod poznámek" });
      if (!(await window.tenDialog.confirm("K převodu je " + plan.plan.length + " vrstev poznámek u " + plan.files + " souborů. Převést?", { title: "Převod poznámek", ok: "Převést" }))) return;
      if (lb) lb.textContent = "Převádím…";
      var done = await call(true);
      if (lb) lb.textContent = "Převést poznámky";
      window.tenDialog.alert("Převedeno vrstev: " + done.copied + ".", { title: "Převod poznámek" });
    } catch (e) { if (lb) lb.textContent = "Převést poznámky"; window.tenDialog.alert(e.message || "Převod se nepodařil.", { title: "Převod poznámek" }); }
  }
  // Evidenční čísla ke stávajícím souborům na Disku (funkce backfillEvidProps, jen správce): nejdřív spočítá, po potvrzení zapisuje po dávkách
  async function backfillEvid() {
    var c = ctx(), call = function (body) { return c.auth.currentUser.getIdToken().then(function (tok) { return fetch(c.FUNCTIONS.backfillEvidProps, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify(body) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "Chyba"); return j; }); }); }); };
    var lb = document.getElementById("st-evid-label"), T = "Evidenční čísla na Disku", idle = function () { var l = document.getElementById("st-evid-label"); if (l) l.textContent = "Zapsat čísla"; };
    if (lb) lb.textContent = "Zjišťuji…";
    try {
      var plan = await call({});
      idle();
      if (!plan.total) return window.tenDialog.alert("Není co zapisovat, všechny soubory s číslem už ho mají na Disku.", { title: T });
      if (!(await window.tenDialog.confirm("K zapsání je " + plan.total + " souborů. Zapsat evidenční čísla na Disk?", { title: T, ok: "Zapsat" }))) return;
      var done = 0, failed = 0, left = plan.total;
      for (var i = 0; i < 40 && left > 0; i++) {
        var l2 = document.getElementById("st-evid-label"); if (l2) l2.textContent = "Zapisuji… " + done + " z " + plan.total;
        var r = await call({ apply: true, limit: 400 });
        done += r.done; failed += r.failed; left = r.remaining;
        if (!r.done) break;   // nic se nezapsalo (např. chyba Disku): neopakovat naprázdno
      }
      idle();
      window.tenDialog.alert("Zapsáno: " + done + (failed ? ". Nepovedlo se: " + failed + " (zkuste to později znovu)." : ".") + (left > 0 && !failed ? " Zbývá: " + left + ", spusťte znovu." : ""), { title: T });
    } catch (e) { idle(); window.tenDialog.alert(e.message || "Zápis se nepodařil.", { title: T }); }
  }
  function back() { var t = window.__tenSettingsBack; if (typeof t === "function") t(); }
  function render(el) {
    area = el; VIEW = null; area.innerHTML = pageHtml();
    if (!area.__stBound) {
      area.__stBound = true; area.addEventListener("click", onClick); area.addEventListener("keydown", onKey);
      area.addEventListener("pointerdown", dragStart); area.addEventListener("pointermove", dragMove); area.addEventListener("pointerup", dragEnd); area.addEventListener("pointercancel", dragEnd);
    }
  }

  // ── start ──
  function boot() { loadLocal(); applyTheme(); }
  function start() {
    if (started) return; var c = ctx(); if (!c || !c.get || !key()) return; started = true;
    loadLocal(); applyTheme();
    Promise.resolve(c.get(c.ref(c.db, "/userActivity/" + key() + "/settings"))).then(function (snap) {
      var v = snap && snap.val && snap.val(); if (!v) { persist(); return; }
      if (v.theme === "light" || v.theme === "dark" || v.theme === "system") S.theme = v.theme;
      if (v.dashboard) S.dashboard = cleanDash(v.dashboard);
      applyTheme();
      try { localStorage.setItem(LS, S.theme); localStorage.setItem(LSS + ":" + key(), JSON.stringify({ dashboard: S.dashboard })); } catch (e) { /* bez uložení */ }
      refreshPage();
      if (typeof window.__tenSettingsChanged === "function") window.__tenSettingsChanged();
    }).catch(function () { /* bez připojení platí místní nastavení */ });
  }

  window.tenSettings = { boot: boot, start: start, render: render, setTheme: setTheme, dashboardCards: dashboardCards, theme: function () { return S.theme; }, isDark: isDark, _state: function () { return S; } };
})();
