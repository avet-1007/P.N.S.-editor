/* review.js — правая панель: проверка схемы, предпросмотр промпта, «ревизор» (советы). */
(function (PNS) {
  'use strict';
  var U = PNS.util, G = PNS.geom;

  var panel = null, tabsEl = null, bodyEl = null;
  var cur = null;                 // 'validate' | 'preview' | 'review'
  var pmode = 'all';              // режим предпросмотра
  var taskText = '';              // текст задачи для режима задачи

  var TABS = [
    { id: 'validate', name: 'Проверка' },
    { id: 'preview', name: 'Предпросмотр' },
    { id: 'review', name: 'Ревизор' }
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

    var h = '<div class="risk-badge risk-' + res.risk + '">Риск: ' +
      U.esc(PNS.validate.RISK[res.risk]) + ' · ошибок: ' + res.errors +
      ' · предупреждений: ' + res.warnings + '</div>';
    h += '<div class="rp-actions">' +
      '<button class="btn sm" data-ra="recheck">Перепроверить</button>' +
      '<button class="btn sm btn-ghost" data-ra="unhighlight">Снять подсветку</button>' +
      '</div>';
    if (!res.issues.length) {
      return h + '<div class="issue-item ok"><div class="ii-msg">Проблем не найдено — схема согласована.</div></div>';
    }
    res.issues.forEach(function (it) {
      h += '<div class="issue-item' + (it.sev === 'err' ? ' err' : '') + '">' +
        '<div class="ii-msg">' + U.esc(it.msg) + '</div>' +
        '<div class="ii-obj">' + U.esc(it.title || '—') + (it.objId ? ' · ' + it.objId : '') + '</div>' +
        (it.objId ? '<div class="ii-act"><button class="btn sm btn-ghost" data-ra="goto" data-id="' +
          it.objId + '">Показать</button></div>' : '') +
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
        hint = 'Ничего не выделено — показан весь проект. Выделите объекты, чтобы сузить промпт.';
        text = PNS.export.all(p);
      } else text = PNS.export.selection(p, PNS.state.selection);
    } else if (pmode === 'task') {
      var n = singleNode();
      if (!taskText) hint = 'Укажите текст задачи — он попадёт в блок «## ЗАДАЧА».';
      else if (!n) hint = 'Выберите ровно один нод — задача собирается вокруг него.';
      else text = PNS.export.task(p, n.id, taskText, 2);
    } else text = PNS.export.all(p);

    var h = '<div class="rp-actions"><div class="seg" style="flex:1">' +
      '<button data-pm="all" class="' + (pmode === 'all' ? 'on' : '') + '">Весь проект</button>' +
      '<button data-pm="selection" class="' + (pmode === 'selection' ? 'on' : '') + '">Выделенное</button>' +
      '<button data-pm="task" class="' + (pmode === 'task' ? 'on' : '') + '">Задача</button>' +
      '</div></div>';
    h += '<div class="rp-actions">' +
      '<button class="btn sm btn-primary" data-ra="copy-prompt">Копировать промпт</button>' +
      '<button class="btn sm" data-ra="copy-file">Скопировать .pns.md</button>' +
      '<button class="btn sm" data-ra="download">Скачать файл</button>' +
      (pmode === 'task' ? '<button class="btn sm btn-ghost" data-ra="set-task">Текст задачи…</button>' : '') +
      '</div>';
    if (hint) h += '<div class="hint" style="margin-bottom:8px">' + U.esc(hint) + '</div>';
    if (text == null) return h;
    h += '<div class="rp-actions"><span class="tok-chip">~' +
      PNS.export.tokens(text) + ' ток. · ' + text.length + ' симв.</span></div>';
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
      '<span class="tok-chip' + (limit && total > limit ? ' over' : '') + '">~' + total + ' ток.</span>' +
      '<span class="tok-chip">' + p.nodes.length + ' нодов</span>' +
      '<span class="tok-chip">' + p.links.length + ' связей</span>' +
      '<span class="tok-chip">' + p.groups.length + ' групп</span>' +
      '<span class="tok-chip">' + p.notes.length + ' стикеров</span>' +
      '</div>';
    h += '<div class="rp-actions">' +
      '<button class="btn sm" data-ra="tab-validate">Открыть проверку</button>' +
      '<button class="btn sm" data-ra="tab-preview">Предпросмотр</button>' +
      '</div>';

    var tips = [];
    function count(code) {
      return res.issues.filter(function (i) { return i.code === code; }).length;
    }
    if (!String(p.projectMd || '').trim()) {
      tips.push(['err', 'Нет описания PROJECT: нейросеть не знает целей, ограничения и тон. Напишите пару предложений в левой панели.']);
    }
    if (limit && total > limit) {
      tips.push(['err', 'Промпт не влезает в контекст ' + p.settings.ctx + ' (~' + total + ' из ' + limit + '). Разбейте проект или отключите лишние ветки.']);
    } else if (limit && total > limit * 0.75) {
      tips.push(['', 'Промпт занимает ~' + Math.round(total / limit * 100) + '% контекста — держите запас на ответ.']);
    }
    if (res.errors) {
      tips.push(['err', 'Проверка нашла ' + res.errors + ' ошибок — исправьте их в первую очередь, иначе схема читается криво.']);
    }
    var noOrder = p.nodes.filter(function (n) { return n.readOrder == null; }).length;
    if (p.nodes.length > 4 && noOrder) {
      tips.push(['', noOrder + ' нодов без порядка чтения: задайте номера (инструмент 7), чтобы нейросеть читала в нужной последовательности.']);
    }
    if (count('ambiguousLink')) {
      tips.push(['', count('ambiguousLink') + ' неоднозначных связей (≈, ⇢, ⊥) без подписи — добавьте уточнение, что именно имеется в виду.']);
    }
    if (count('duplicateTitle')) {
      tips.push(['', 'Одинаковые названия нодов ломают ссылки [[...]] — переименуйте дубликаты.']);
    }
    if (count('badWiki')) {
      tips.push(['', 'Есть ссылки [[...]] на несуществующие ноды — либо создайте нод, либо уберите ссылку.']);
    }
    if (count('isolated')) {
      tips.push(['', count('isolated') + ' одиноких нодов без связей и рамок — привяжите их к схеме или удалите.']);
    }
    if (count('longNode')) {
      tips.push(['', count('longNode') + ' длинных нодов — разбейте, иначе нейросеть начнёт терять середину.']);
    }
    var hidden = G.all(p).filter(function (o) { return o.inPrompt === false; }).length;
    if (hidden) {
      tips.push(['ok', hidden + ' объект(ов) скрыты от промпта (PRIVATE) — убедитесь, что это намеренно.']);
    }
    if (!p.glossary.length && p.nodes.length > 8) {
      tips.push(['ok', 'Словарь пуст. Если в проекте есть термины — определите их один раз в GLOSSARY.']);
    }
    if (res.risk === 'low' && !res.errors) {
      tips.push(['ok', 'Схема в порядке: ошибок нет, структура читается. Можно копировать промпт.']);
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
        t.name + '</button>';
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
    PNS.ui.ask('Текст задачи', 'Что должна сделать нейросеть?', taskText).then(function (v) {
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
    }
  };
})(window.PNS);
