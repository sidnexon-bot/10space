/* 10space – pomocné funkce záložky Drive (bez závislosti na stránce, jdou testovat i v Node):
   hledání bez ohledu na diakritiku a velikost písmen (název, složka, evidenční číslo), návrh kategorie podle složky,
   duplicity při nahrávání, rejstřík evidenčních čísel a skládání souborů do ZIP.
   Vypnutí: odebrat <script src="drive-tools.js"> z index.html (aplikace se vrátí k vestavěnému chování). */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.tenDriveTools = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  var EVID_RE = /^[0-9X](TEN|LAM) \d{3}$/;
  var NOTE_KATS = ["1", "2", "3", "4", "X"];
  var KATEGORIE = [
    ["1", "Noty: Lidové, folk, tradicionály"], ["2", "Noty: Pop, jazz, swing, filmová hudba"], ["3", "Noty: Klasika, duchovní, liturgie"],
    ["4", "Noty: Adventní, vánoční"], ["X", "Noty: Nespecifikovaný žánr"], ["5", "Zápisy ze zkoušek a schůzí"],
    ["6", "Akce, plánování, šablony, anotace"], ["7", "Cedule a nápisy"], ["8", "Písemnosti spolku"], ["9", "Tabulky"]
  ];

  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  // bez diakritiky, malá písmena, jedna mezera
  var fold = function (s) { return String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); };
  var codeKey = function (c) { return fold(c).replace(/\s/g, ""); };
  // „—“ a podobné značky znamenají „bez čísla“
  var hasCode = function (c) { return !!c && !/^[\s—–\-]+$/.test(String(c)); };
  var isNoteKat = function (k) { return NOTE_KATS.indexOf(String(k)) >= 0; };

  // Rejstřík souborů → evidenční číslo: číslo skladby z repertoáru má přednost, jinak číslo uložené u souboru.
  function buildCodeIndex(repertoar, files) {
    var map = new Map();
    var songs = Object.values(repertoar || {});
    for (var i = 0; i < songs.length; i++) {
      var s = songs[i]; if (!s || !hasCode(s.code)) continue;
      var m = s.pdf && String(s.pdf).match(/\/file\/d\/([a-zA-Z0-9_-]+)/), id = s.driveFileId || (m && m[1]);
      if (id && !map.has(id)) map.set(id, s.code);
    }
    var ids = Object.keys(files || {});
    for (var j = 0; j < ids.length; j++) { var f = files[ids[j]]; if (f && hasCode(f.evidCislo) && !map.has(ids[j])) map.set(ids[j], f.evidCislo); }
    return map;
  }

  function mimeCategory(mimeType) {
    if (!mimeType) return "other";
    if (mimeType === "application/vnd.google-apps.folder") return "folder";
    if (/pdf|document|spreadsheet|presentation|text|word|excel|powerpoint/.test(mimeType)) return "document";
    if (mimeType.indexOf("image") >= 0) return "image";
    if (mimeType.indexOf("video") >= 0) return "video";
    if (mimeType.indexOf("audio") >= 0) return "audio";
    return "other";
  }

  // Hledání: každé zadané slovo se musí najít v názvu, v názvu nadřazené složky nebo v evidenčním čísle (i bez mezery: „3ten014“).
  function search(o) {
    var tokens = fold(o.query).split(" ").filter(Boolean);
    if (!tokens.length || tokens.join("").length < 2) return [];
    var cat = o.category || "all", maxFiles = o.maxFiles || 30, maxFolders = o.maxFolders || 10;
    var access = o.getAccess || function () { return "write"; }, codeOf = o.codeOf || function () { return ""; };
    var parentName = function (pid) { var p = o.folders && o.folders[pid]; return p ? p.name || "" : ""; };
    var score = function (name, parent, code) {
      var n = fold(name), p = fold(parent), ck = codeKey(code), cs = fold(code), total = 0;
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i], tc = t.replace(/\s/g, ""), s = 0;
        if (n.indexOf(t) === 0 || n.indexOf(" " + t) >= 0) s = 3;
        else if (n.indexOf(t) >= 0) s = 2;
        else if (ck && (ck.indexOf(tc) >= 0 || cs.indexOf(t) >= 0)) s = 2;
        else if (p.indexOf(t) >= 0) s = 1;
        if (!s) return 0;
        total += s;
      }
      return total + (n === tokens.join(" ") ? 5 : 0);
    };
    var out = [], id, f, sc;
    if (cat === "all" || cat === "folder") {
      for (id in o.folders || {}) {
        f = o.folders[id]; if (access(id) === "none" || !f.parentId) continue;
        sc = score(f.name, parentName(f.parentId), ""); if (sc) out.push({ id: id, name: f.name, mimeType: "folder", parent: parentName(f.parentId), code: "", isFolder: true, score: sc });
      }
      out.sort(function (a, b) { return b.score - a.score || a.name.localeCompare(b.name, "cs"); });
      out = out.slice(0, maxFolders);
    }
    var fl = [];
    if (cat !== "folder") {
      for (id in o.files || {}) {
        f = o.files[id]; if (access(id) === "none") continue;
        if (cat !== "all" && mimeCategory(f.mimeType) !== cat) continue;
        var code = codeOf(id);
        sc = score(f.name, parentName(f.parentId), code);
        if (sc) fl.push({ id: id, name: f.name, mimeType: f.mimeType, parent: parentName(f.parentId), code: hasCode(code) ? code : "", isFolder: false, score: sc });
      }
      fl.sort(function (a, b) { return b.score - a.score || a.name.localeCompare(b.name, "cs"); });
    }
    return out.concat(fl.slice(0, maxFiles));
  }

  // Název s vyznačenými nalezenými slovy (bez ohledu na diakritiku), bezpečný pro vložení do HTML.
  function highlight(text, query) {
    text = String(text == null ? "" : text);
    var folded = Array.prototype.map.call(text, function (ch) { return fold(ch).replace(/\s/g, " ") || ch; }).join("").toLowerCase();
    if (folded.length !== text.length) return esc(text);
    var tokens = fold(query).split(" ").filter(Boolean), marks = new Array(text.length);
    tokens.forEach(function (t) { var at = folded.indexOf(t); if (at >= 0) for (var i = at; i < at + t.length; i++) marks[i] = true; });
    var html = "", open = false;
    for (var i = 0; i < text.length; i++) {
      if (!!marks[i] !== open) { html += open ? "</strong>" : "<strong>"; open = !open; }
      html += esc(text[i]);
    }
    return html + (open ? "</strong>" : "");
  }

  // Návrh kategorie podle složky: nejdřív co se v ní naposledy zvolilo, jinak podle názvu složky nebo nadřazených složek.
  var RULES = [
    [/zapis(y)? ze (zkousek|schuzek|schuzi)|zapisy/, "5"], [/cedul|napis/, "7"], [/tabulk/, "9"],
    [/spolek|administrativ/, "8"], [/akce|planovani|sablon|anotac|mustr/, "6"], [/vanoc|advent|koled/, "4"]
  ];
  function ancestors(folderId, folders) { var out = []; for (var id = folderId, i = 0; id && folders[id] && i < 12; i++, id = folders[id].parentId) out.push(folders[id]); return out; }
  function defaultSkupina(folderId, folders) { return ancestors(folderId, folders || {}).some(function (f) { return /lamen/.test(fold(f.name)); }) ? "LAM" : "TEN"; }
  function suggest(folderId, folders, last) {
    folders = folders || {};
    var l = last && last[folderId];
    if (l && l.kat) return { kat: l.kat, sk: l.sk || "TEN", why: "jako naposledy v této složce" };
    var chain = ancestors(folderId, folders);
    for (var i = 0; i < chain.length; i++) {
      var n = fold(chain[i].name);
      for (var r = 0; r < RULES.length; r++) if (RULES[r][0].test(n)) return { kat: RULES[r][1], sk: "TEN", why: "podle složky „" + chain[i].name + "“" };
    }
    return { kat: "", sk: defaultSkupina(folderId, folders), why: "" };
  }

  // Soubor se stejným názvem (bez ohledu na velikost písmen) už ve složce je?
  function findDuplicate(name, folderId, files) {
    var key = fold(name);
    for (var id in files || {}) { var f = files[id]; if (f && (f.parentId || null) === (folderId || null) && fold(f.name) === key) return { id: id, name: f.name }; }
    return null;
  }

  // ZIP: z vybraných souborů a složek (složky se rozbalí do hloubky) vznikne seznam {id, name, path, size}.
  var NATIVE_EXT = { "application/vnd.google-apps.document": ".docx", "application/vnd.google-apps.spreadsheet": ".xlsx", "application/vnd.google-apps.presentation": ".pptx" };
  var safeName = function (s) { return String(s || "soubor").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim() || "soubor"; };
  function collectFiles(ids, folders, files, limit) {
    limit = limit || 5000;
    var out = [], skipped = [];
    var childrenOf = function (fid) {
      var sub = [], fi = [], k;
      for (k in folders) if (folders[k].parentId === fid) sub.push(k);
      for (k in files) if (files[k].parentId === fid) fi.push(k);
      return { sub: sub, fi: fi };
    };
    var addFile = function (id, dir) {
      var f = files[id]; if (!f || out.length >= limit) return;
      var ext = NATIVE_EXT[f.mimeType] || "", nm = safeName(f.name);
      if (ext && !nm.toLowerCase().endsWith(ext)) nm += ext;
      if (f.mimeType && f.mimeType.indexOf("application/vnd.google-apps.") === 0 && !ext) { skipped.push(f.name); return; }   // formuláře, mapy apod. se exportovat nedají
      out.push({ id: id, name: nm, path: dir + nm, size: Number(f.size) || 0 });
    };
    var walk = function (fid, dir, depth) {
      if (depth > 30) return;
      var c = childrenOf(fid);
      c.fi.forEach(function (id) { addFile(id, dir); });
      c.sub.forEach(function (id) { walk(id, dir + safeName(folders[id].name) + "/", depth + 1); });
    };
    ids.forEach(function (id) {
      if (folders[id]) walk(id, safeName(folders[id].name) + "/", 0);
      else addFile(id, "");
    });
    return { entries: uniquePaths(out), skipped: skipped, truncated: out.length >= limit };
  }
  // stejné cesty dostanou příponu „ (2)“, ať se v archivu nepřepíší
  function uniquePaths(entries) {
    var seen = new Map();
    return entries.map(function (e) {
      var key = e.path.toLowerCase(), n = seen.get(key) || 0; seen.set(key, n + 1);
      if (!n) return e;
      var dot = e.path.lastIndexOf("."), slash = e.path.lastIndexOf("/"), has = dot > slash + 1;
      var p = (has ? e.path.slice(0, dot) : e.path) + " (" + (n + 1) + ")" + (has ? e.path.slice(dot) : "");
      return Object.assign({}, e, { path: p, name: p.slice(slash + 1) });
    });
  }
  function zipFileName(ids, folders, files) {
    if (ids.length === 1 && folders[ids[0]]) return safeName(folders[ids[0]].name) + ".zip";
    var d = new Date(), p = function (n) { return String(n).padStart(2, "0"); };
    return "10space-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + ".zip";
  }

  return { EVID_RE: EVID_RE, KATEGORIE: KATEGORIE, NOTE_KATS: NOTE_KATS, esc: esc, fold: fold, codeKey: codeKey, hasCode: hasCode, isNoteKat: isNoteKat,
    buildCodeIndex: buildCodeIndex, mimeCategory: mimeCategory, search: search, highlight: highlight, suggest: suggest, defaultSkupina: defaultSkupina,
    findDuplicate: findDuplicate, collectFiles: collectFiles, uniquePaths: uniquePaths, zipFileName: zipFileName, safeName: safeName };
});
