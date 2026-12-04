/* features.js — [[ссылки]]→связи, автодополнение, шаблоны, снимки версий, вставка ответа. */
(function (PNS) {
  'use strict';
  var U = PNS.util, G = PNS.geom;
  var T = PNS.T;

  var acPop = null, acTa = null, acItems = [], acIdx = -1, acHideTimer = null;

  /* ---------- [[ссылки]] → связи ---------- */
  function autoSync(nodeId) {
    var p = PNS.state.project;
    var n = G.find(p, nodeId);
    if (!n || n.k !== 'node') return;
    var byTitle = {};
    p.nodes.forEach(function (x) {
      if (x.title) byTitle[String(x.title).trim().toLowerCase()] = x;
    });
    var re = /\[\[([^\]\n]+)\]\]/g, m, added = 0;
    while ((m = re.exec(n.md || '')) !== null) {
      var t = byTitle[m[1].trim().toLowerCase()];
      if (!t || t.id === n.id) continue;
      var exists = p.links.some(function (l) { return l.from === n.id && l.to === t.id; });
      if (exists) continue;
      PNS.state.mutate(function () { p.links.push(PNS.state.newLink(p, n.id, t.id, '→')); }, T('Link [[...]]'));
      added++;
    }
    if (added) {
      PNS.links.renderAll();
      if (PNS.minimap) PNS.minimap.render();
    }
  }

  /* ---------- автодополнение [[...]] в редакторе ---------- */
  function acShow(ta) {
    if (!acPop) return;
    var caret = ta.selectionStart;
    var before = ta.value.slice(0, caret);
    var m = before.match(/\[\[([^\]\n]*)$/);
    if (!m) { acHide(); return; }
    var q = m[1].trim().toLowerCase();
    var p = PNS.state.project;
    acItems = p.nodes.filter(function (n) {
      return n.title && (!q || String(n.title).toLowerCase().indexOf(q) >= 0);
    }).slice(0, 8);
    if (!acItems.length) { acHide(); return; }
    acIdx = 0;
    var rect = ta.getBoundingClientRect();
    acPop.style.left = rect.left + 'px';
    acPop.style.top = (rect.bottom + 4) + 'px';
    acPop.style.minWidth = rect.width + 'px';
    acPop.innerHTML = acItems.map(function (n, i) {
      return '<div class="ac-item' + (i === 0 ? ' on' : '') + '" data-i="' + i + '">' +
        '<span class="k">' + n.id + '</span>' + U.esc(n.title) + '</div>';
    }).join('');
    acPop.classList.add('on');
    acTa = ta;
  }
  function acHide() {
    if (acPop) acPop.classList.remove('on');
    acTa = null; acItems = []; acIdx = -1;
  }
  function acMove(delta) {
    if (!acItems.length) return;
    acIdx = (acIdx + delta + acItems.length) % acItems.length;
    var els = acPop.querySelectorAll('.ac-item');
    for (var i = 0; i < els.length; i++) els[i].classList.toggle('on', i === acIdx);
  }
  function acAccept(i) {
    var ta = acTa;
    var item = acItems[i];
    if (!ta || !item) { acHide(); return; }
    var caret = ta.selectionStart;
    var before = ta.value.slice(0, caret);
    var m = before.match(/\[\[([^\]\n]*)$/);
    if (!m) { acHide(); return; }
    var ins = '[[' + item.title + ']]';
    var head = before.slice(0, before.length - m[0].length);
    ta.value = head + ins + ta.value.slice(caret);
    var pos = head.length + ins.length;
    try { ta.setSelectionRange(pos, pos); } catch (e) { /* не поддерживает */ }
    acHide();
    ta.focus();
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function attachWikiAc(ta) {
    ta.addEventListener('input', function () {
      clearTimeout(acHideTimer);
      acShow(ta);
    });
    ta.addEventListener('keydown', function (e) {
      if (!acPop || !acPop.classList.contains('on')) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); acMove(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); acMove(-1); }
      else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault(); e.stopPropagation(); acAccept(acIdx);
      } else if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation(); acHide();
      }
    });
    ta.addEventListener('blur', function () {
      acHideTimer = setTimeout(acHide, 160);
    });
  }

  /* ---------- шаблоны нод ---------- */
  /* name/title — английские ключи перевода (title оборачивается при вставке),
     md — канонический русский текст, уходит в промпт нейросети без перевода */
  var TEMPLATES = [
    { name: 'Task', title: 'Task', md: '## Цель\nЧто должно получиться.\n\n## Критерии\n- [ ] ...\n\n## Ограничения\n- ' },
    { name: 'Context', title: 'Context', md: '## Что уже известно\n- \n\n## Связанные материалы\n- ' },
    { name: 'Rules', title: 'Rules', md: '## Правила\n1. Всегда ...\n2. Никогда ...' },
    { name: 'Answer format', title: 'Answer format', md: '## Как отвечать\n- Сначала вывод, потом детали\n- Без воды\n- Примеры кода — в блоках' },
    { name: 'Checklist', title: 'Checklist', md: '## Проверка\n- [ ] п.1\n- [ ] п.2\n- [ ] п.3' },
    { name: 'Known errors', title: 'Known errors', md: '## Известные ошибки\n- ' }
  ];

  function applyTemplate(t) {
    var p = PNS.state.project;
    var vp = PNS.canvas.viewport();
    var n = null;
    PNS.state.mutate(function () {
      n = PNS.state.newNode(p, Math.round(vp.x + vp.w / 2 - 130), Math.round(vp.y + vp.h / 2 - 80),
        260, 170, T(t.title), t.md);
      p.nodes.push(n);
    }, T('Template') + ' «' + T(t.name) + '»');
    PNS.nodes.renderOne(n.id);
    PNS.nodes.measure();
    PNS.state.select([n.id]);
    if (PNS.minimap) PNS.minimap.render();
    PNS.panel.focusEditor();
  }

  /* ---------- снимки версий ---------- */
  function snapData() {
    var p = PNS.state.project;
    return {
      projectMd: p.projectMd,
      glossary: U.clone(p.glossary),
      nodes: U.clone(p.nodes),
      groups: U.clone(p.groups),
      notes: U.clone(p.notes),
      links: U.clone(p.links)
    };
  }

  function addSnapshot() {
    var p = PNS.state.project;
    var def = T('Snapshot ') + (p.snapshots.length + 1) + ' · ' + U.timeStr(Date.now());
    PNS.ui.ask(T('Snapshot name'), T('e.g.: before refactor'), def).then(function (name) {
      if (name == null) return;
      PNS.state.mutate(function () {
        p.snapshots.push({ name: name.trim() || def, date: Date.now(), data: snapData() });
      }, T('Version snapshot'));
      PNS.ui.toast(T('Snapshot saved'), 'ok');
      PNS.panel.render();
    });
  }

  function diffBlock(label, nowArr, wasArr) {
    var now = {}, was = {};
    nowArr.forEach(function (o) { now[o.id] = o; });
    wasArr.forEach(function (o) { was[o.id] = o; });
    var added = nowArr.filter(function (o) { return !was[o.id]; });
    var removed = wasArr.filter(function (o) { return !now[o.id]; });
    var changed = nowArr.filter(function (o) {
      return was[o.id] && JSON.stringify(was[o.id]) !== JSON.stringify(o);
    });
    function names(arr) {
      return arr.slice(0, 12).map(function (o) { return o.title || o.id; })
        .join(', ') + (arr.length > 12 ? '…' : '');
    }
    var h = '<div style="margin-bottom:8px"><b>' + U.esc(label) + '</b>: +' + added.length +
      ' ' + T('added') + ', −' + removed.length + ' ' + T('removed') + ', ~' + changed.length + ' ' + T('changed');
    if (added.length) h += '<div class="hint">' + T('new: ') + U.esc(names(added)) + '</div>';
    if (removed.length) h += '<div class="hint">' + T('deleted: ') + U.esc(names(removed)) + '</div>';
    if (changed.length) h += '<div class="hint">' + T('edited: ') + U.esc(names(changed)) + '</div>';
    return h + '</div>';
  }

  function compareSnapshot(i) {
    var p = PNS.state.project;
    var s = p.snapshots[i];
    if (!s) return;
    var d = s.data;
    var body = '<div class="hint" style="margin-bottom:10px">' + T('Snapshot from ') +
      U.timeStr(s.date) + ' · ' + T('compared with the current state.') + '</div>';
    body += diffBlock(T('Nodes'), p.nodes, d.nodes || []);
    body += diffBlock(T('Frames and windows'), p.groups, d.groups || []);
    body += diffBlock(T('Sticky notes'), p.notes, d.notes || []);
    body += diffBlock(T('Links'), p.links, d.links || []);
    body += '<div class="hint">' + T('Project description: ') +
      (p.projectMd === d.projectMd ? T('unchanged') : T('changed')) + '. ' + T('Glossary: ') +
      (JSON.stringify(p.glossary) === JSON.stringify(d.glossary) ? T('unchanged') : T('modified')) + '.</div>';
    PNS.ui.modal({ title: T('Comparison — ') + s.name, body: body, buttons: [{ label: T('Close') }] });
  }

  function restoreSnapshot(i) {
    var p = PNS.state.project;
    var s = p.snapshots[i];
    if (!s) return Promise.resolve(false);
    return PNS.ui.confirm(
      T('Restore state') + ' «' + s.name + '»? ' +
      T('Current changes will be replaced (undo — Ctrl+Z).'),
      T('Restore snapshot')
    ).then(function (ok) {
      if (!ok) return false;
      var d = s.data;
      PNS.state.mutate(function () {
        p.projectMd = d.projectMd;
        p.glossary = U.clone(d.glossary || []);
        p.nodes = U.clone(d.nodes || []);
        p.groups = U.clone(d.groups || []);
        p.notes = U.clone(d.notes || []);
        p.links = U.clone(d.links || []);
      }, T('Snapshot restore'));
      PNS.nodes.renderAll();
      PNS.links.renderAll();
      if (PNS.minimap) PNS.minimap.render();
      PNS.ui.toast(T('Snapshot restored'), 'ok');
      return true;
    });
  }

  /* ---------- вставка ответа нейросети ---------- */
  function appendText(obj, text) {
    text = String(text || '').trim();
    if (!text) { PNS.ui.toast(T('Text is empty')); return; }
    PNS.state.mutate(function () {
      obj.md = (obj.md ? String(obj.md).replace(/\s+$/, '') + '\n\n' : '') + text;
    }, T('Answer insertion'));
    PNS.nodes.renderOne(obj.id);
    PNS.panel.render();
    PNS.ui.toast(T('Answer added to ') + '«' + (obj.title || obj.id) + '»', 'ok');
  }

  function insertAsNode(obj, text) {
    text = String(text || '').trim();
    if (!text) { PNS.ui.toast(T('Text is empty')); return; }
    var p = PNS.state.project;
    var first = text.split('\n')[0].replace(/^#+\s*/, '').trim();
    var title = first.slice(0, 60) || T('AI answer');
    var n = null, link = null;
    PNS.state.mutate(function () {
      n = PNS.state.newNode(p, obj.x, obj.y + (obj.collapsed ? PNS.HEAD_H : obj.h) + 50, 320, 180, title, text);
      p.nodes.push(n);
      link = PNS.state.newLink(p, obj.id, n.id, '→');
      p.links.push(link);
    }, T('Node from answer'));
    PNS.nodes.renderOne(n.id);
    PNS.nodes.measure();
    PNS.links.renderOne(link.id);
    PNS.state.select([n.id]);
    if (PNS.minimap) PNS.minimap.render();
    PNS.panel.focusEditor();
  }

  function insertAnswer(obj) {
    if (!obj) return;
    var ta = PNS.el('textarea', 'p-ta big');
    ta.placeholder = T('Paste the AI answer…');
    ta.style.minHeight = '240px';
    var wrap = PNS.el('div');
    wrap.appendChild(ta);
    wrap.appendChild(PNS.el('div', 'hint',
      T('«Insert» appends the text to the end of object') + ' «' + U.esc(obj.title || obj.id) +
      '», ' + T('«Create node» turns it into a new node with a link.')));
    var m = PNS.ui.modal({
      title: T('Insert AI answer'),
      body: wrap,
      buttons: [
        { label: T('Cancel') },
        { label: T('Create node'), onClick: function (a) { a.close(); insertAsNode(obj, ta.value); } },
        { label: T('Insert'), kind: 'primary', onClick: function (a) { a.close(); appendText(obj, ta.value); } }
      ],
      onOpen: function () { setTimeout(function () { ta.focus(); }, 30); }
    });
    ta.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { m.close(); appendText(obj, ta.value); }
    });
  }

  PNS.features = {
    init: function () {
      // автодополнение живёт поверх всего: переносим выпадашку из hud на body
      acPop = document.getElementById('acPop');
      if (acPop) {
        document.body.appendChild(acPop);
        acPop.style.position = 'fixed';
        acPop.style.zIndex = '130';
        acPop.addEventListener('mousedown', function (e) {
          var it = e.target.closest && e.target.closest('[data-i]');
          if (!it) return;
          e.preventDefault();
          acAccept(+it.getAttribute('data-i'));
        });
      }
    },
    autoSync: autoSync,
    attachWikiAc: attachWikiAc,
    applyTemplate: applyTemplate,
    TEMPLATES: TEMPLATES,
    addSnapshot: addSnapshot,
    compareSnapshot: compareSnapshot,
    restoreSnapshot: restoreSnapshot,
    insertAnswer: insertAnswer
  };
})(window.PNS);
