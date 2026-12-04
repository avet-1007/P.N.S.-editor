/* review.js — правая панель: проверка схемы, предпросмотр промпта, «ревизор» (советы). */
(function (PNS) {
  'use strict';
  var U = PNS.util, G = PNS.geom, T = PNS.T;

  var panel = null, tabsEl = null, bodyEl = null;
  var cur = null;                 // 'validate' | 'preview' | 'review'
  var pmode = 'all';              // режим предпросмотра
  var taskText = '';              // текст задачи для режима задачи

  var TABS = [
    { id: 'validate', name: 'Check' },
    { id: 'preview', name: 'Preview' },
    { id: 'review', name: 'Inspector' }
  ];

  function isOpen() { return !!panel && panel.classList.contains('on'); }
  function singleNode() {
    var sel = PNS.state.selection;
    if (sel.length !== 1) return null;
    var o = G.find(PNS.state.project, sel[0]);
    return o && o.k === 'node' ? o : null;
  }

  /* ---------- вкладка «Проверка» ---------- */
  function validateBody() {
    var p = PNS.state.project;
    var res = PNS.validate.validate(p);

    // подсветка проблем прямо при открытии вкладки
    var idSet = {};
    res.issues.forEach(function (it) {
      if (it.objId && G.find(p, it.objId)) idSet[it.objId] = 1;
    });
    PNS.nodes.setIssues(idSet);
    PNS.links.setIssues({});

    var h = '<div class="risk-badge risk-' + res.risk + '">' +
      (res.risk === 'high' ? T('Risk: high') : res.risk === 'mid' ? T('Risk: medium') : T('Risk: low')) +
      T(' · errors: ') + res.errors +
      T(' · warnings: ') + res.warnings + '</div>';
    h += '<div class="rp-actions">' +
      '<button class="btn sm" data-ra="recheck">' + T('Recheck') + '</button>' +
      '<button class="btn sm btn-ghost" data-ra="unhighlight">' + T('Remove highlight') + '</button>' +
      '</div>';
    if (!res.issues.length) {
      return h + '<div class="issue-item ok"><div class="ii-msg">' + T('No problems found — the diagram is consistent.') + '</div></div>';
    }
    res.issues.forEach(function (it) {
      h += '<div class="issue-item' + (it.sev === 'err' ? ' err' : '') + '">' +
        '<div class="ii-msg">' + U.esc(it.msg) + '</div>' +
        '<div class="ii-obj">' + U.esc(it.title || '—') + (it.objId ? ' · ' + it.objId : '') + '</div>' +
        (it.objId ? '<div class="ii-act"><button class="btn sm btn-ghost" data-ra="goto" data-id="' +
          it.objId + '">' + T('Show') + '</button></div>' : '') +
        '</div>';
    });
    return h;
  }

  /* ---------- вкладка «Предпросмотр» ---------- */
  function previewBody() {
    var p = PNS.state.project;
    var text = null, hint = '';

    if (pmode === 'selection') {
      if (!PNS.state.selection.length) {
        hint = T('Nothing selected — showing the whole project. Select objects to narrow the prompt.');
        text = PNS.export.all(p);
      } else text = PNS.export.selection(p, PNS.state.selection);
    } else if (pmode === 'task') {
      var n = singleNode();
      if (!taskText) hint = T('Specify the task text — it goes into the «## ЗАДАЧА» block.');
      else if (!n) hint = T('Select exactly one node — the task is built around it.');
      else text = PNS.export.task(p, n.id, taskText, 2);
    } else text = PNS.export.all(p);

    var h = '<div class="rp-actions"><div class="seg" style="flex:1">' +
      '<button data-pm="all" class="' + (pmode === 'all' ? 'on' : '') + '">' + T('Whole project') + '</button>' +
      '<button data-pm="selection" class="' + (pmode === 'selection' ? 'on' : '') + '">' + T('Selection') + '</button>' +
      '<button data-pm="task" class="' + (pmode === 'task' ? 'on' : '') + '">' + T('Task') + '</button>' +
      '</div></div>';
    h += '<div class="rp-actions">' +
      '<button class="btn sm btn-primary" data-ra="copy-prompt">' + T('Copy prompt') + '</button>' +
      '<button class="btn sm" data-ra="copy-file">' + T('Copy .pns.md') + '</button>' +
      '<button class="btn sm" data-ra="download">' + T('Download file') + '</button>' +
      (pmode === 'task' ? '<button class="btn sm btn-ghost" data-ra="set-task">' + T('Task text…') + '</button>' : '') +
      '</div>';
    if (hint) h += '<div class="hint" style="margin-bottom:8px">' + U.esc(hint) + '</div>';
    if (text == null) return h;
    h += '<div class="rp-actions"><span class="tok-chip">~' +
      PNS.export.tokens(text) + T(' tok. · ') + text.length + T(' chars.') + '</span></div>';
    h += '<div class="rp-doc">' + U.esc(text) + '</div>';
    return h;
  }

  /* ---------- вкладка «Ревизор» ---------- */
  function reviewBody() {
    var p = PNS.state.project;
    var res = PNS.validate.validate(p);
    var total = PNS.export.tokens(PNS.export.all(p));
    var limit = PNS.tokens.ctxLimit(p.settings.ctx);

    var h = '<div class="rp-actions">' +
      '<span class="tok-chip' + (limit && total > limit ? ' over' : '') + '">~' + total + T(' tok.') + '</span>' +
      '<span class="tok-chip">' + p.nodes.length + T(' nodes') + '</span>' +
      '<span class="tok-chip">' + p.links.length + T(' links') + '</span>' +
      '<span class="tok-chip">' + p.groups.length + T(' groups') + '</span>' +
      '<span class="tok-chip">' + p.notes.length + T(' sticky notes') + '</span>' +
      '</div>';
    h += '<div class="rp-actions">' +
      '<button class="btn sm" data-ra="tab-validate">' + T('Open check') + '</button>' +
      '<button class="btn sm" data-ra="tab-preview">' + T('Preview') + '</button>' +
      '</div>';

    var tips = [];
    function count(code) {
      return res.issues.filter(function (i) { return i.code === code; }).length;
    }
    if (!String(p.projectMd || '').trim()) {
      tips.push(['err', T('No PROJECT description: the AI does not know the goals, constraints and tone. Write a couple of sentences in the left panel.')]);
    }
    if (limit && total > limit) {
      tips.push(['err', T('The prompt does not fit the ') + p.settings.ctx + T(' context (~') + total + T(' of ') + limit + T('). Split the project or disable extra branches.')]);
    } else if (limit && total > limit * 0.75) {
      tips.push(['', T('Prompt takes ~') + Math.round(total / limit * 100) + T('% of the context — keep headroom for the answer.')]);
    }
    if (res.errors) {
      tips.push(['err', T('Validation found ') + res.errors + T(' errors — fix them first, otherwise the diagram reads badly.')]);
    }
    var noOrder = p.nodes.filter(function (n) { return n.readOrder == null; }).length;
    if (p.nodes.length > 4 && noOrder) {
      tips.push(['', noOrder + T(' nodes without read order: assign numbers (tool 7) so the AI reads them in the right sequence.')]);
    }
    if (count('ambiguousLink')) {
      tips.push(['', count('ambiguousLink') + T(' ambiguous links (≈, ⇢, ⊥) without labels — add clarification of what is meant.')]);
    }
    if (count('duplicateTitle')) {
      tips.push(['', T('Duplicate node titles break [[...]] links — rename the duplicates.')]);
    }
    if (count('badWiki')) {
      tips.push(['', T('There are [[...]] links to missing nodes — either create the node or remove the link.')]);
    }
    if (count('isolated')) {
      tips.push(['', count('isolated') + T(' lonely nodes without links and frames — attach them to the diagram or delete them.')]);
    }
    if (count('longNode')) {
      tips.push(['', count('longNode') + T(' long nodes — split them, otherwise the AI will start losing the middle.')]);
    }
    var hidden = G.all(p).filter(function (o) { return o.inPrompt === false; }).length;
    if (hidden) {
      tips.push(['ok', hidden + T(' objects hidden from the prompt (PRIVATE) — make sure this is intentional.')]);
    }
    if (!p.glossary.length && p.nodes.length > 8) {
      tips.push(['ok', T('The glossary is empty. If the project has terms, define them once in GLOSSARY.')]);
    }
    if (res.risk === 'low' && !res.errors) {
      tips.push(['ok', T('The diagram is fine: no errors, the structure reads well. You can copy the prompt.')]);
    }

    h += tips.map(function (t) {
      var cls = t[0] === 'err' ? ' err' : t[0] === 'ok' ? ' ok' : '';
      return '<div class="issue-item' + cls + '"><div class="ii-msg">' + U.esc(t[1]) + '</div></div>';
    }).join('');
    return h;
  }

  /* ---------- сборка ---------- */
  function render() {
    if (!isOpen()) return;
    tabsEl.innerHTML = TABS.map(function (t) {
      return '<button class="rp-tab' + (cur === t.id ? ' on' : '') + '" data-tab="' + t.id + '">' +
        T(t.name) + '</button>';
    }).join('');
    bodyEl.innerHTML = cur === 'validate' ? validateBody()
      : cur === 'preview' ? previewBody()
      : reviewBody();
  }

  function goto(id) {
    PNS.state.select([id]);
    var o = G.find(PNS.state.project, id);
    if (o) {
      var r = G.rect(PNS.state.project, o);
      PNS.canvas.flyTo(r.x + r.w / 2, r.y + r.h / 2);
      PNS.nodes.flash(id);
    }
  }

  function askTask() {
    PNS.ui.ask(T('Task text'), T('What should the AI do?'), taskText).then(function (v) {
      if (v == null) return;
      taskText = v;
      render();
    });
  }

  function onBodyClick(e) {
    var pm = e.target.closest && e.target.closest('[data-pm]');
    if (pm) {
      pmode = pm.getAttribute('data-pm');
      if (pmode === 'task' && !taskText) { askTask(); return; }
      render();
      return;
    }
    var b = e.target.closest && e.target.closest('[data-ra]');
    if (!b) return;
    var a = b.getAttribute('data-ra');
    if (a === 'recheck') render();
    else if (a === 'unhighlight') { PNS.nodes.setIssues({}); PNS.links.setIssues({}); }
    else if (a === 'goto') goto(b.getAttribute('data-id'));
    else if (a === 'copy-prompt') PNS.main.copyPrompt(pmode);
    else if (a === 'copy-file') PNS.main.copyFile();
    else if (a === 'download') PNS.main.saveFile();
    else if (a === 'set-task') askTask();
    else if (a === 'tab-validate') { cur = 'validate'; render(); }
    else if (a === 'tab-preview') { cur = 'preview'; render(); }
  }

  var api = PNS.rightPanel = {
    isOpen: isOpen,
    open: function (tab) {
      if (!panel) return;
      if (tab) cur = tab;
      if (!cur) cur = 'validate';
      panel.classList.add('on');
      render();
    },
    close: function () {
      if (!panel) return;
      panel.classList.remove('on');
      PNS.nodes.setIssues({});
      PNS.links.setIssues({});
      cur = null;
    },
    toggle: function (tab) {
      if (isOpen() && (!tab || tab === cur)) api.close();
      else api.open(tab);
    },
    init: function () {
      panel = document.getElementById('rightPanel');
      tabsEl = panel.querySelector('.rp-tabs');
      bodyEl = panel.querySelector('.rp-body');
      panel.querySelector('[data-act="close-right"]').addEventListener('click', function () {
        api.close();
      });
      tabsEl.addEventListener('click', function (e) {
        var t = e.target.closest('[data-tab]');
        if (t) { cur = t.getAttribute('data-tab'); render(); }
      });
      bodyEl.addEventListener('click', onBodyClick);
      PNS.bus.on('project', function () { if (isOpen()) render(); });
      PNS.bus.on('selection', function () { if (isOpen()) render(); });
      // смена языка — пересобрать открытую панель
      PNS.bus.on('lang', function () { if (isOpen()) render(); });
    }
  };
})(window.PNS);
