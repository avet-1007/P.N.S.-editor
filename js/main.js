/* main.js — загрузка проекта, шина событий, статус-бар, поиск, файлы, публичный PNS.main. */
(function (PNS) {
  'use strict';
  var T = PNS.T;
  var U = PNS.util, G = PNS.geom;

  var AUTO_NAME = 'project.pns.md';
  var bar = null, sInput = null, sCnt = null;
  var searchIdx = -1, searchHits = [];

  function p() { return PNS.state.project; }

  /* ================= статус-бар ================= */
  function buildStatus() {
    document.getElementById('statusbar').innerHTML =
      '<span class="sb-tool" data-s="tool"></span>' +
      '<span data-s="sel"></span>' +
      '<span data-s="cnt"></span>' +
      '<span class="grow"></span>' +
      '<span data-s="tok"></span>' +
      '<span class="sb-click" data-s="risk"></span>' +
      '<span data-s="zoom"></span>' +
      '<span data-s="save"></span>';
    document.getElementById('statusbar').addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-s="risk"]');
      if (t) PNS.rightPanel.open('validate');
    });
  }
  function setS(k, txt) {
    var el = document.querySelector('#statusbar [data-s="' + k + '"]');
    if (el) el.textContent = txt;
  }
  // дешёвые показатели: инструмент, счётчики, зум, автосохранение
  function renderStatus() {
    if (!p()) return;
    var proj = p();
    setS('tool', (T(PNS.tools.toolInfo(PNS.state.tool).name) || '') + (PNS.state.tool === 'select' ? '' : ' · ' + PNS.state.linkType));
    setS('sel', PNS.state.selection.length ? T('selected') + ': ' + PNS.state.selection.length : '');
    setS('cnt', proj.nodes.length + ' ' + T('nodes') + ' · ' + proj.links.length + ' ' + T('links') + ' · ' +
      proj.groups.length + ' ' + T('groups') + ' · ' + proj.notes.length + ' ' + T('sticky notes'));
    setS('zoom', Math.round(PNS.canvas.camera().z * 100) + '%');
    var st = PNS.state.saveStatus;
    setS('save', st === 'dirty' ? '● ' + T('not saved') : st === 'err' ? '● ' + T('save error') :
      PNS.state.saveTime ? T('saved') + ' ' + U.timeStr(PNS.state.saveTime) : T('autosave on'));
  }
  // тяжёлые показатели: токены и риск (только при изменении проекта)
  function renderInfo() {
    if (!p()) return;
    var proj = p();
    var total = PNS.export.tokens(PNS.export.all(proj));
    var limit = PNS.tokens.ctxLimit(proj.settings.ctx);
    setS('tok', '~' + total + ' ' + T('tok.') + (limit && total > limit ? ' ⚠ ' + T('limit') + ' ' + limit : ''));
    var res = PNS.validate.validate(proj);
    var el = document.querySelector('#statusbar [data-s="risk"]');
    if (el) {
      el.textContent = T('risk') + ': ' + T(PNS.validate.RISK[res.risk]) +
        (res.errors ? ' · ' + T('errors') + ': ' + res.errors : '') +
        (res.warnings ? ' · ' + T('warnings') + ': ' + res.warnings : '');
      el.style.color = res.risk === 'high' ? '#e08a8a' : res.risk === 'mid' ? 'var(--amber)' : '';
    }
  }

  /* ================= поиск ================= */
  function collectHits() {
    var q = (PNS.state.search || '').trim().toLowerCase();
    searchHits = [];
    if (!q) { updateCnt(); return; }
    var pool = G.all(p());
    pool.forEach(function (o) {
      var hay = ((o.title || '') + ' ' + (o.md || '') + ' ' + (o.tags || []).join(' ')).toLowerCase();
      if (hay.indexOf(q) >= 0) searchHits.push(o.id);
    });
    searchIdx = -1;
    updateCnt();
  }
  function updateCnt() {
    if (!sCnt) return;
    var q = (PNS.state.search || '').trim();
    sCnt.textContent = !q ? '' : searchHits.length ? (searchIdx + 1 || 1) + '/' + searchHits.length : T('no matches');
  }
  function searchApply() {
    PNS.select.applyFilters();
    collectHits();
  }
  function gotoHit() {
    if (!searchHits.length) return;
    searchIdx = (searchIdx + 1) % searchHits.length;
    var o = G.find(p(), searchHits[searchIdx]);
    if (!o) return;
    var r = G.rect(p(), o), c = G.center(r);
    PNS.canvas.flyTo(c.x, c.y);
    PNS.nodes.flash(o.id);
    updateCnt();
  }
  function closeSearch() {
    var barEl = document.getElementById('searchBar');
    if (barEl) barEl.classList.remove('on');
    PNS.state.search = '';
    if (sInput) sInput.value = '';
    PNS.select.applyFilters();
    updateCnt();
  }
  function openSearch() {
    var barEl = document.getElementById('searchBar');
    if (!barEl) return;
    barEl.classList.add('on');
    if (sInput) { sInput.focus(); sInput.select(); }
    searchApply();
  }
  function bindSearch() {
    var barEl = document.getElementById('searchBar');
    if (!barEl) return;
    sInput = barEl.querySelector('input');
    sCnt = barEl.querySelector('.cnt');
    PNS.state.search = '';
    sInput.addEventListener('input', function () {
      PNS.state.search = sInput.value;
      searchApply();
    });
    sInput.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); gotoHit(); }
      else if (e.key === 'Escape') { e.preventDefault(); closeSearch(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); gotoHit(); }
    });
    barEl.querySelector('[data-act="close"]').addEventListener('click', closeSearch);
  }

  /* ================= файлы ================= */
  function download(text, name) {
    var blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name || AUTO_NAME;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
    return true;
  }
  function openText(text, name) {
    var res = PNS.fmt.parse(text);
    if (res.error) { PNS.ui.toast(res.error, 'err', 4200); return false; }
    PNS.state.setProject(res.project);
    PNS.nodes.renderAll(); PNS.links.renderAll();
    PNS.canvas.setCamera(res.project.camera || { x: 0, y: 0, z: 1 });
    PNS.minimap.render();
    renderInfo(); renderStatus();
    if (res.warnings && res.warnings.length) res.warnings.forEach(function (w) { PNS.ui.toast(w, 'err', 4200); });
    PNS.ui.toast(T('Opened') + (name ? ': ' + name : '') + ' · ' +
      res.project.nodes.length + ' ' + T('nodes'), 'ok');
    return true;
  }
  function openFile() {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.markdown,text/markdown';
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () { openText(String(r.result || ''), f.name); };
      r.onerror = function () { PNS.ui.toast(T('Could not read the file'), 'err'); };
      r.readAsText(f, 'utf-8');
    });
    input.click();
  }
  function promptText(mode) {
    var proj = p();
    if (mode === 'selection') return PNS.export.selection(proj, PNS.state.selection);
    return PNS.export.all(proj);
  }
  function copyTextTo(text) {
    if (text == null) { PNS.ui.toast(T('Nothing to copy'), 'err'); return; }
    PNS.copyText(text).then(function (ok) {
      var tok = PNS.export.tokens(text);
      PNS.ui.toast(ok ? T('Prompt copied') + ' · ~' + tok + ' ' + T('tok.') : T('Clipboard unavailable — copy from Preview'),
        ok ? 'ok' : 'err', 3200);
    });
  }

  /* ================= PNS.main ================= */
  var main = PNS.main = {
    /* вставка объектов (или текста новым нодом) из системного буфера */
    pasteFromClipboard: function () {
      function pasteObjects(text) {
        var data = PNS.state.parseClip(text);
        if (!data) { PNS.ui.toast(T('Clipboard is corrupted'), 'err'); return; }
        var vp = PNS.canvas.viewport();
        PNS.state.pasteClip(data, Math.round(vp.x + vp.w / 2), Math.round(vp.y + vp.h / 2));
        PNS.nodes.renderAll(); PNS.links.renderAll(); PNS.minimap.render();
      }
      PNS.readClipboard().then(function (text) {
        if (text == null || !String(text).trim()) {
          // системный буфер пуст или недоступен — пробуем запасной (окно → окно)
          var local = PNS.state.loadLocalClip();
          if (local && PNS.state.isClipText(local)) { pasteObjects(local); return; }
          PNS.ui.toast(T('Clipboard is empty or unavailable'), 'err'); return;
        }
        if (PNS.state.isClipText(text)) { pasteObjects(text); return; }
        // похоже на нашу копию, но парсится неаккуратно — не плодим огромный нод
        if (/^\s*PNS-CLIP:/.test(String(text))) { PNS.ui.toast(T('Clipboard is corrupted'), 'err'); return; }
        // обычный текст — новым нодом в центре экрана
        var proj = p(), vp2 = PNS.canvas.viewport(), n = null;
        var body = String(text).replace(/\r\n?/g, '\n').trim();
        PNS.state.mutate(function () {
          n = PNS.state.newNode(proj, Math.round(vp2.x + vp2.w / 2 - 130), Math.round(vp2.y + vp2.h / 2 - 70), 260, 140, '', body);
          proj.nodes.push(n);
        }, T('Paste from clipboard'));
        PNS.nodes.renderOne(n.id); PNS.nodes.measure();
        PNS.state.select([n.id]);
        PNS.minimap.render();
        PNS.ui.toast(T('Text from clipboard added as a node'), 'ok');
      });
    },

    selectAll: function () {
      var proj = p();
      var ids = G.all(proj).map(function (o) { return o.id; })
        .concat(proj.links.map(function (l) { return l.id; }));
      PNS.state.select(ids);
    },

    /* mode: 'all' | 'selection' | 'task' */
    copyPrompt: function (mode) {
      if (mode === 'task') {
        var sel = PNS.state.selection;
        var n = sel.length === 1 ? G.find(p(), sel[0]) : null;
        if (!n || n.k !== 'node') {
          PNS.ui.toast(T('Task mode: select exactly one node'), 'err', 3200);
          PNS.rightPanel.open('preview');
          return;
        }
        PNS.ui.ask(T('Task text'), T('What should the agent do?'), '').then(function (task) {
          if (task == null) return;
          copyTextTo(PNS.export.task(p(), n.id, task, 2));
        });
        return;
      }
      copyTextTo(promptText(mode));
    },

    /* сохранить: в открытый файл/папку, иначе скачать */
    saveFile: function () {
      if (PNS.folder.canWrite()) {
        PNS.folder.writeCurrent().then(function () { renderStatus(); });
        return;
      }
      download(PNS.export.file(p()), AUTO_NAME);
      PNS.ui.toast(T('File') + ' ' + AUTO_NAME + ' ' + T('downloaded') + ' ' + T('(File System Access unavailable)'), 'ok');
    },
    saveFileAs: function () {
      var text = PNS.export.file(p());
      PNS.folder.pickSave(text, AUTO_NAME).then(function () { renderStatus(); });
    },
    copyFile: function () {
      PNS.copyText(PNS.export.file(p())).then(function (ok) {
        PNS.ui.toast(ok ? T('.pns.md copied in full') : T('Clipboard unavailable'), ok ? 'ok' : 'err');
      });
    },
    openFile: openFile,
    download: download,

    openSearch: openSearch,
    closeSearch: closeSearch,

    /* Ctrl+G: обернуть выделенное в рамку */
    groupSelection: function () {
      var proj = p();
      var objs = PNS.state.selectedObjects().filter(function (o) { return o.k !== 'link'; });
      if (!objs.length) { PNS.ui.toast(T('Select objects first')); return; }
      var minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
      objs.forEach(function (o) {
        var r = G.fullRect(o);
        minx = Math.min(minx, r.x); miny = Math.min(miny, r.y);
        maxx = Math.max(maxx, r.x + r.w); maxy = Math.max(maxy, r.y + r.h);
      });
      var pad = 34, g = null;
      PNS.state.mutate(function () {
        g = PNS.state.newGroup(proj, 'frame', minx - pad, miny - pad,
          (maxx - minx) + pad * 2, (maxy - miny) + pad * 2, T('Group'));
        proj.groups.push(g);
      }, T('Frame around selection'));
      PNS.nodes.renderAll(); PNS.links.renderAll(); PNS.minimap.render();
      PNS.state.select([g.id]);
      PNS.ui.toast(T('Frame created — Ctrl+Z to undo'), 'ok');
    },

    /* Esc: закрыть меню → голос → поиск → правую панель */
    closeTop: function () {
      var menuRoot = document.getElementById('menuRoot');
      if (menuRoot && menuRoot.children.length) { PNS.ui.closeMenus(); return true; }
      if (PNS.voice && PNS.voice.isOpen()) { PNS.voice.close(); return true; }
      var sb = document.getElementById('searchBar');
      if (sb && sb.classList.contains('on')) { closeSearch(); return true; }
      if (PNS.rightPanel && PNS.rightPanel.isOpen()) { PNS.rightPanel.close(); return true; }
      return false;
    },

    togglePanel: function () {
      PNS.panel.toggle();
      PNS.toolbar.render();
      PNS.canvas.render();
    }
  };

  /* ================= шина событий ================= */
  function wireBus() {
    PNS.bus.on('project', function () {
      PNS.nodes.renderAll();
      PNS.links.renderAll();
      PNS.minimap.render();
      PNS.select.applyFilters();
      if (PNS.state.search) collectHits();
      renderInfo();
      renderStatus();
    });
    PNS.bus.on('selection', function () {
      PNS.nodes.renderSelection();
      PNS.links.renderSelection();
      PNS.select.applyFilters();
      renderStatus();
    });
    PNS.bus.on('history', renderStatus);
    PNS.bus.on('save', renderStatus);
    PNS.bus.on('camera', renderStatus);
    PNS.bus.on('tool', renderStatus);
    PNS.bus.on('view', renderStatus);
    PNS.bus.on('linktype', renderStatus);
    /* смена языка: перерисовать постоянные надписи модуля */
    PNS.bus.on('lang', function () { renderInfo(); renderStatus(); updateCnt(); });
  }

  /* ================= самотест ================= */
  function runSelftest() {
    var res = PNS.selftest.run();
    if (res.failed) {
      console.error('[selftest] провалено: ' + res.failed + ' из ' + res.total);
      res.lines.forEach(function (l) { if (l.indexOf('FAIL') === 0) console.error(l); });
    } else {
      console.log('[selftest] OK: ' + res.passed + '/' + res.total);
    }
    PNS.ui.toast(T('Self-test') + ': ' + res.passed + '/' + res.total + (res.failed ? ' — ' + T('has errors') : ' — ' + T('all ok')),
      res.failed ? 'err' : 'ok', res.failed ? 8000 : 3500);
    return res;
  }

  /* ================= старт ================= */
  function boot() {
    PNS.state.search = '';
    var saved = PNS.state.loadAutosave();
    PNS.state.project = (saved && saved.project) ? saved.project : PNS.state.newProject();
    PNS.state.resetHistory();

    PNS.ui.initTooltips();
    buildStatus();
    bindSearch();

    PNS.canvas.init();
    PNS.nodes.init();
    PNS.links.init();
    PNS.select.init();
    PNS.tools.init();
    PNS.panel.init();
    PNS.toolbar.init();
    PNS.features.init();
    PNS.minimap.init();
    PNS.voice.init();
    PNS.rightPanel.init();
    PNS.folder.init();

    wireBus();

    PNS.nodes.renderAll();
    PNS.links.renderAll();
    PNS.select.applyFilters();
    PNS.minimap.render();
    renderInfo();
    renderStatus();

    // не дать уйти в сеть с потерей данных при закрытии вкладки
    window.addEventListener('beforeunload', function () {
      if (PNS.state.saveStatus !== 'ok') PNS.state.save();
    });

    if (location.hash === '#selftest' && PNS.selftest) runSelftest();
    else if (!saved) PNS.guide.open();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.PNS);
