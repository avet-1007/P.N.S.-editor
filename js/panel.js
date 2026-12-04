/* panel.js — левая панель: описание проекта, редактор объектов, словарь, снимки, настройки. */
(function (PNS) {
  'use strict';
  var U = PNS.util, G = PNS.geom, T = PNS.T;

  var scroll, headerEl, resizer, panelEl;
  var viewMode = 'text';          // 'text' | 'view' — для markdown-редактора
  var mdTimer = null;

  function project() { return PNS.state.project; }

  function sec(title, inner, extra) {
    return '<div class="p-sec"><div class="p-sec-h">' + U.esc(title) +
      (extra || '') + '</div>' + inner + '</div>';
  }
  function tokensChip(n, withAll) {
    var limit = PNS.tokens.ctxLimit(project().settings.ctx);
    var over = limit && n > limit;
    return '<span class="tok-chip' + (over ? ' over' : '') + '">~' + n + ' ' +
      T(withAll ? 'tok. with all inside' : 'tok.') + '</span>';
  }

  /* ---------- блоки ---------- */
  function projectSection() {
    var p = project();
    var total = PNS.export.tokens(PNS.export.all(p));
    var limit = PNS.tokens.ctxLimit(p.settings.ctx);
    var warn = limit && total > limit
      ? '<div class="hint" style="color:#e08a8a">' + T("⚠ Doesn't fit in context ") + p.settings.ctx +
        T(' (limit ') + limit + T(').') + '</div>' : '';
    var h = '';
    h += '<div class="p-label">' + T('Project description') + ' <span class="tok" id="projTok"></span></div>';
    h += '<div class="seg" style="margin-bottom:6px" id="projSeg">' +
      '<button data-mode="text" class="' + (viewMode === 'text' ? 'on' : '') + '">' + T('Text') + '</button>' +
      '<button data-mode="view" class="' + (viewMode === 'view' ? 'on' : '') + '">' + T('View') + '</button></div>';
    if (viewMode === 'text') {
      h += '<textarea class="p-ta big" data-fk="project" placeholder="' +
        T('What is the project? Goals, constraints, tone... Goes to the start of the prompt.') + '">' + U.esc(p.projectMd) + '</textarea>';
    } else {
      h += '<div class="md-view" style="min-height:120px">' + (PNS.md.render(p.projectMd) || '<span class="md-empty">' + T('empty') + '</span>') + '</div>';
    }
    h += '<div class="p-row" style="justify-content:space-between">' + tokensChip(total) +
      '<span class="hint" style="margin:0">' + T('prompt ctx: ') + (p.settings.ctx) + '</span></div>';
    h += warn;
    return h;
  }

  function glossarySection() {
    var p = project();
    var h = '<div id="glossList">';
    p.glossary.forEach(function (g, i) {
      h += '<div class="gloss-row" data-i="' + i + '">' +
        '<input class="p-input term" value="' + U.esc(g.term) + '" placeholder="' + T('Term') + '">' +
        '<input class="p-input def" value="' + U.esc(g.def) + '" placeholder="' + T('Definition') + '">' +
        '<button class="mini-btn" data-pa="gloss-del" data-i="' + i + '" title="' + T('Delete') + '">' + PNS.icon('close') + '</button>' +
        '</div>';
    });
    h += '</div>';
    h += '<button class="btn sm" data-pa="gloss-add" style="margin-top:6px">' + PNS.icon('plus') + ' ' + T('Term') + '</button>';
    h += '<div class="hint">' + T('A term is defined once, highlighted in all nodes and goes into GLOSSARY.') + '</div>';
    return sec(T('Glossary'), h);
  }

  function snapshotsSection() {
    var p = project();
    var h = '<button class="btn sm" data-pa="snap-add">' + PNS.icon('camera') + ' ' + T('Save snapshot') + '</button>';
    if (p.snapshots.length) {
      h += '<div style="margin-top:8px">';
      p.snapshots.forEach(function (s, i) {
        h += '<div class="link-list-item" data-i="' + i + '">' +
          '<span class="grow">' + U.esc(s.name) + '</span>' +
          '<button class="btn sm btn-ghost" data-pa="snap-cmp" data-i="' + i + '">' + T('Compare') + '</button>' +
          '<button class="btn sm btn-ghost" data-pa="snap-restore" data-i="' + i + '">' + T('Restore') + '</button>' +
          '<button class="btn sm btn-ghost" data-pa="snap-del" data-i="' + i + '" title="' + T('Delete') + '">×</button>' +
          '</div>';
      });
      h += '</div>';
    } else h += '<div class="hint">' + T('A snapshot saves the project state: you can compare it with the current one and restore it.') + '</div>';
    return sec(T('Version snapshots'), h);
  }

  function settingsSection() {
    var p = project(), s = p.settings;
    var h = '';
    h += '<label class="switch"><input type="checkbox" data-pa="set-snap" ' + (s.snap ? 'checked' : '') + '><span class="track"></span>' + T('Snap to grid') + '</label>';
    h += '<div class="p-label">' + T('Model context size') + '</div>';
    h += '<select class="p-select" data-pa="set-ctx">' +
      PNS.tokens.ctxOptions.map(function (o) {
        return '<option value="' + o.id + '" ' + (s.ctx === o.id ? 'selected' : '') + '>' + o.id + '</option>';
      }).join('') +
      '<option value="custom" ' + (s.ctx === 'custom' ? 'selected' : '') + '>' + T('custom') + '</option></select>';
    if (s.ctx === 'custom') {
      h += '<input class="p-input" type="number" data-pa="set-ctxn" value="' + (s.ctxCustom || 50000) + '" style="margin-top:6px" placeholder="' + T('Tokens') + '">';
    }
    h += '<div class="p-label">' + T('Long node threshold (tokens)') + '</div>';
    h += '<input class="p-input" type="number" data-pa="set-tok" value="' + (s.tokLimit || 800) + '">';
    h += '<div class="p-label">' + T('Focus mode depth') + '</div>';
    h += '<select class="p-select" data-pa="set-depth">' +
      [1, 2, 3].map(function (d) { return '<option value="' + d + '" ' + (s.focusDepth === d ? 'selected' : '') + '>' + T('neighborhood ') + d + '</option>'; }).join('') +
      '</select>';
    return sec(T('Settings'), h);
  }

  function editorSection(o) {
    var p = project();
    var h = '';
    var isNote = o.k === 'note', isWin = o.k === 'window';

    // заголовок
    if (!isNote) {
      h += '<div class="p-label">' + (isWin ? T('Window title') : T('Name')) + '</div>';
      h += '<input class="p-input" data-fk="title:' + o.id + '" data-pa="title" value="' + U.esc(o.title || '') + '" placeholder="' +
        (isWin ? T('Plain string without markdown') : T('Section name in the prompt')) + '">';
    }
    // статус и теги — только нод
    if (o.k === 'node') {
      h += '<div class="p-label">' + T('Status') + '</div>';
      h += '<select class="p-select" data-pa="status"><option value="">' + T('— none —') + '</option>' +
        PNS.STATUSES.map(function (st) {
          return '<option value="' + st.id + '" ' + (o.status === st.id ? 'selected' : '') + '>' + T(st.id) + '</option>';
        }).join('') + '</select>';
      h += '<div class="p-label">' + T('Tags') + '</div>';
      h += '<div class="chips" id="tagChips">' + (o.tags || []).map(function (t, i) {
        return '<span class="chip' + (PNS.state.tagFilter === t ? ' on' : '') + '" data-pa="tag-toggle" data-t="' + U.esc(t) + '">' +
          U.esc(t) + '<span class="x" data-pa="tag-del" data-i="' + i + '">×</span></span>';
      }).join('') + '</div>';
      h += '<input class="p-input" data-pa="tag-add" placeholder="' + T('Add a tag, press Enter') + '" style="margin-top:5px">';
      h += '<div class="p-label">' + T('Color') + '</div>';
      h += '<div class="chips">' + PNS.NODE_COLORS.map(function (c) {
        return '<span class="chip" data-pa="color" data-c="' + c + '" style="' +
          (c ? 'background:' + c + '33; border-color:' + c : '') + ';width:22px; height:18px; padding:0"></span>';
      }).join('') + '</div>';
    }

    h += '<label class="switch"><input type="checkbox" data-pa="inPrompt" ' + (o.inPrompt !== false ? 'checked' : '') + '><span class="track"></span>' + T('Included in AI prompt') + '</label>';
    h += '<label class="switch"><input type="checkbox" data-pa="locked" ' + (o.locked ? 'checked' : '') + '><span class="track"></span>' + T('Locked from edits') + '</label>';
    if (o.k !== 'note') {
      h += '<label class="switch"><input type="checkbox" data-pa="collapsed" ' + (o.collapsed ? 'checked' : '') + '><span class="track"></span>' + T('Collapsed (content stays in the prompt)') + '</label>';
    }

    // markdown
    if (isWin) {
      h += '<div class="hint">' + T('A window has no .md of its own — only the title line. Nodes and their links live inside the window.') + '</div>';
      var kids = G.childrenOf(p, o.id).filter(function (x) { return x.k === 'node'; }).length;
      h += '<div class="p-row">' + tokensChip(PNS.tokens.forGroup(p, o.id)) + '<span class="hint" style="margin:0">' + kids + ' ' + T('nodes inside') + '</span></div>';
    } else if (isNote) {
      h += '<div class="p-label">' + T('Sticky note text') + ' <span class="tok" id="noteTok"></span></div>';
      h += '<textarea class="p-ta" data-fk="md:' + o.id + '" data-pa="md" placeholder="' + T('A note for AI...') + '">' + U.esc(o.md || '') + '</textarea>';
      h += '<div class="hint">' + (o.inPrompt === false
        ? T('Without the checkmark the sticky note is dim and does NOT go into the prompt.')
        : T('With the checkmark it goes into the prompt as NOTE, attachment: ') +
          (o.attachTo ? '(' + o.attachTo + ')' : T('none — to the object under the sticky note'))) + '</div>';
    } else {
      h += '<div class="p-label">' + T('Content (markdown)') + ' <span class="tok" id="mdTok"></span></div>';
      h += '<div class="seg" style="margin-bottom:6px" id="mdSeg">' +
        '<button data-mode="text" class="' + (viewMode === 'text' ? 'on' : '') + '">' + T('Text') + '</button>' +
        '<button data-mode="view" class="' + (viewMode === 'view' ? 'on' : '') + '">' + T('View') + '</button></div>';
      if (viewMode === 'text') {
        h += '<textarea class="p-ta big" data-fk="md:' + o.id + '" data-pa="md" placeholder="' +
          T('## Heading, lists, **bold**, [[link]] to a node...') + '">' + U.esc(o.md || '') + '</textarea>';
      } else {
        h += '<div class="md-view" style="min-height:110px">' +
          (PNS.md.render(o.md, { terms: p.glossary, wiki: wikiExists }) || '<span class="md-empty">' + T('empty') + '</span>') + '</div>';
      }
      h += '<div class="p-row">';
      h += '<button class="btn sm" data-pa="insert-answer">' + PNS.icon('paste') + ' ' + T('Paste AI answer') + '</button>';
      h += '</div>';
    }

    // ссылки на объект
    if (o.k === 'node') {
      var incoming = backlinksOf(o);
      if (incoming.length) {
        h += '<div class="p-label">' + T('Backlinks to here') + '</div>';
        incoming.forEach(function (l) {
          var other = G.find(p, l.from === o.id ? l.to : l.from);
          if (!other) return;
          h += '<div class="backlink" data-pa="goto" data-id="' + other.id + '">' +
            '<span style="font-family:var(--mono); color:var(--accent)">' + l.type + '</span> ' +
            U.esc(other.title || other.id) + (l.label ? ' — ' + U.esc(l.label) : '') + '</div>';
        });
      }
    }
    return h;
  }

  function wikiExists(title) {
    var t = String(title || '').trim().toLowerCase();
    return project().nodes.some(function (n) { return (n.title || '').trim().toLowerCase() === t; });
  }
  function backlinksOf(o) {
    return project().links.filter(function (l) { return l.from === o.id || l.to === o.id; });
  }

  function linkSection(l) {
    var p = project();
    var a = G.find(p, l.from), b = G.find(p, l.to);
    var h = '';
    h += '<div class="p-label">' + T('Link type') + '</div>';
    h += '<select class="p-select" data-pa="ltype">' +
      PNS.LINK_TYPES.map(function (t) {
        return '<option value="' + t.id + '" ' + (l.type === t.id ? 'selected' : '') + '>' + t.id + ' — ' + T(t.name) + '</option>';
      }).join('') + '</select>';
    h += '<div class="p-label">' + T('Label (important clarification)') + '</div>';
    h += '<input class="p-input" data-fk="label:' + l.id + '" data-pa="llabel" value="' + U.esc(l.label || '') + '" placeholder="' + T('e.g.: processed every frame') + '">';
    h += '<div class="p-row">';
    h += '<button class="btn sm" data-pa="lreverse">' + PNS.icon('reverse') + ' ' + T('Reverse direction') + '</button>';
    h += '<button class="btn sm btn-danger" data-pa="ldel">' + PNS.icon('trash') + ' ' + T('Delete') + '</button>';
    h += '</div>';
    h += '<div class="hint">' + U.esc(a ? (a.title || a.id) : l.from) + ' <b style="color:var(--accent)">' + l.type + '</b> ' +
      U.esc(b ? (b.title || b.id) : l.to) + '<br>' + T('Reroute points: ') + (l.points || []).length +
      ' ' + T('(double-click a line to label it; drag a point on the selected link)') + ' ' + tokensChip(PNS.tokens.forObject(l)) + '</div>';
    return h;
  }

  function bulkSection() {
    var p = project();
    var ids = PNS.state.selection;
    var objs = ids.map(function (id) { return G.find(p, id); }).filter(Boolean);
    var h = '<div class="hint">' + T('Selected objects: ') + objs.length + '</div>';
    h += '<div class="p-row">';
    h += '<button class="btn sm" data-pa="bulk-status">' + T('Status: ') + T('IN PROGRESS') + '</button>';
    h += '<button class="btn sm" data-pa="bulk-eye">' + T('Included in AI prompt') + '</button>';
    h += '<button class="btn sm" data-pa="bulk-lock">' + T('Lock') + '</button>';
    h += '</div>';
    if (objs.filter(function (o) { return o.k !== 'link'; }).length >= 2) {
      h += '<div class="p-label">' + T('Alignment') + '</div><div class="p-row">';
      [['left', T('Left')], ['hcenter', T('Center')], ['right', T('Right')],
       ['top', T('Top')], ['vcenter', T('Middle')], ['bottom', T('Bottom')]].forEach(function (pair) {
        h += '<button class="btn sm" data-pa="align" data-m="' + pair[0] + '">' + pair[1] + '</button>';
      });
      h += '</div><div class="p-row">';
      h += '<button class="btn sm" data-pa="dist" data-m="h">' + T('Distribute horizontally') + '</button>';
      h += '<button class="btn sm" data-pa="dist" data-m="v">' + T('Distribute vertically') + '</button>';
      h += '</div>';
    }
    h += '<div class="p-row"><button class="btn sm btn-danger" data-pa="bulk-del">' + PNS.icon('trash') + ' ' + T('Delete selection') + '</button></div>';
    return sec(T('Bulk actions'), h);
  }

  /* ---------- сборка ---------- */
  function currentTarget() {
    var sel = PNS.state.selection;
    if (!sel.length) return { kind: 'project' };
    if (sel.length === 1) {
      var o = G.find(project(), sel[0]);
      if (!o) return { kind: 'project' };
      return { kind: o.k === 'link' ? 'link' : 'obj', obj: o };
    }
    // несколько: один контейнер + его содержимое → редактор контейнера
    var p = project();
    var containers = sel.filter(function (id) {
      var o = G.find(p, id); return o && (o.k === 'frame' || o.k === 'window');
    });
    if (containers.length === 1) {
      var desc = G.descendants(p, containers[0]).map(function (d) { return d.id; });
      var rest = sel.filter(function (id) { return id !== containers[0] && desc.indexOf(id) < 0; });
      if (!rest.length) return { kind: 'obj', obj: G.find(p, containers[0]) };
    }
    return { kind: 'bulk' };
  }

  var TITLES = {
    project: 'Project description', node: 'Node', frame: 'Frame', window: 'Window',
    note: 'Sticky note', link: 'Link', bulk: 'Selection'
  };

  function render() {
    if (!scroll) return;
    // запоминаем, где фокус (чтобы не рвать ввод)
    var act = document.activeElement;
    var fk = act && act.getAttribute && act.getAttribute('data-fk');
    var pa = act && act.getAttribute && act.getAttribute('data-pa');
    var caret = null;
    if (fk && (act.tagName === 'TEXTAREA' || act.tagName === 'INPUT')) {
      try { caret = { s: act.selectionStart, e: act.selectionEnd }; } catch (err) { caret = null; }
    }

    var t = currentTarget();
    var title = t.kind === 'project' ? T(TITLES.project) :
      t.kind === 'bulk' ? T(TITLES.bulk) :
      t.kind === 'link' ? T(TITLES.link) : (T(TITLES[t.obj.k] || 'Object'));
    var sub = t.kind === 'obj' ? (t.obj.title || t.obj.id) : '';
    headerEl.innerHTML =
      '<span class="ph-title">' + U.esc(title) + (sub && sub !== title ? ' · ' + U.esc(sub) : '') + '</span>' +
      '<button class="tb-btn" data-pa="collapse-panel" data-tip="' + T('Collapse panel') + '">' + PNS.icon('panel') + '</button>';

    var html = '';
    if (t.kind === 'project') html = projectSection() + glossarySection() + snapshotsSection() + settingsSection();
    else if (t.kind === 'link') html = sec(T('Link'), linkSection(t.obj));
    else if (t.kind === 'bulk') html = bulkSection();
    else html = sec(title + (t.obj.title ? ' · ' + t.obj.title : ''), editorSection(t.obj)) +
      (t.obj.k === 'node' || t.obj.k === 'frame' || t.obj.k === 'note'
        ? sec(T('Tokens'), '<div class="p-row">' + tokensChip(PNS.tokens.forObject(t.obj)) +
          (t.obj.k !== 'note' ? tokensChip(PNS.tokens.forGroup(project(), t.obj.id)).replace(T('tok.'), T('tok. with all inside')) : '') + '</div>')
        : '');

    scroll.innerHTML = html;
    bind(t);
    updateTokCounters();
    // вернуть фокус (и курсор) в поле, где шла правка
    if (fk || pa) {
      var again = fk ? scroll.querySelector('[data-fk="' + fk + '"]')
        : scroll.querySelector('[data-pa="' + pa + '"]');
      if (again && (again.tagName === 'TEXTAREA' || again.tagName === 'INPUT' ||
          again.tagName === 'SELECT' || again.tagName === 'BUTTON')) {
        again.focus();
        if (caret && again.setSelectionRange) {
          try { again.setSelectionRange(caret.s, caret.e); } catch (err) { /* не поддерживает */ }
        }
      }
    }
  }

  function updateTokCounters() {
    var p = project();
    var mdTa = scroll.querySelector('[data-pa="md"]');
    var mdTok = scroll.querySelector('#mdTok');
    if (mdTa && mdTok) mdTok.textContent = '~' + PNS.tokens.estimate(mdTa.value) + ' ' + T('tok.');
    var noteTa = scroll.querySelector('[data-pa="md"]');
    var projTa = scroll.querySelector('[data-fk="project"]');
    var projTok = scroll.querySelector('#projTok');
    if (projTa && projTok) projTok.textContent = '~' + PNS.tokens.estimate(projTa.value) + ' ' + T('tok.');
  }

  /* ---------- обработчики ---------- */
  function bind(t) {
    // поля ввода с data-fk: живое обновление + коммит по blur
    scroll.querySelectorAll('[data-fk]').forEach(function (el) {
      var fk = el.getAttribute('data-fk');
      var parts = fk.split(':');
      if (parts[0] === 'project') {
        el.addEventListener('input', function () {
          project().projectMd = el.value;
          PNS.state.saveQuiet();
          updateTokCounters();
        });
        el.addEventListener('change', function () { PNS.state.commit(T('Project description')); });
      } else if (parts[0] === 'title') {
        var o = G.find(project(), parts[1]);
        if (!o) return;
        el.addEventListener('input', function () {
          o.title = el.value;
          PNS.state.saveQuiet();
          PNS.nodes.renderOne(o.id);
        });
        el.addEventListener('change', function () { PNS.state.commit(T('Rename')); render(); });
      } else if (parts[0] === 'md') {
        var o2 = G.find(project(), parts[1]);
        if (!o2) return;
        el.addEventListener('input', function () {
          o2.md = el.value;
          PNS.state.saveQuiet();
          updateTokCounters();
          if (mdTimer) clearTimeout(mdTimer);
          mdTimer = setTimeout(function () {
            PNS.nodes.renderOne(o2.id);
            PNS.features.autoSync(o2.id);      // [[ссылки]] → связи
            PNS.select.applyFilters();
          }, 220);
        });
        el.addEventListener('change', function () {
          PNS.state.commit(T('Text'));
          PNS.nodes.renderOne(o2.id);
        });
        PNS.features.attachWikiAc(el);
      } else if (parts[0] === 'label') {
        var l = G.find(project(), parts[1]);
        if (!l) return;
        el.addEventListener('input', function () {
          l.label = el.value;
          PNS.state.saveQuiet();
          PNS.links.renderOne(l.id);
        });
        el.addEventListener('change', function () { PNS.state.commit(T('Link label')); });
      }
    });

    // сегменты «Текст / Вид»
    scroll.querySelectorAll('.seg').forEach(function (seg) {
      seg.querySelectorAll('button[data-mode]').forEach(function (b) {
        b.addEventListener('click', function () {
          viewMode = b.getAttribute('data-mode');
          render();
        });
      });
    });

    // кнопки и контролы
    scroll.querySelectorAll('[data-pa]').forEach(function (el) {
      var pa = el.getAttribute('data-pa');
      if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') {
        bindControl(el, pa, t);
        return;
      }
      el.addEventListener('click', function (e) { action(pa, el, e, t); });
    });
    headerEl.querySelectorAll('[data-pa]').forEach(function (el) {
      el.addEventListener('click', function () { PNS.main.togglePanel(); });
    });
  }

  function bindControl(el, pa, t) {
    var p = project();
    if (pa === 'status') {
      el.addEventListener('change', function () {
        PNS.state.mutate(function () { t.obj.status = el.value; }, T('Status'));
        PNS.nodes.renderOne(t.obj.id);
      });
    } else if (pa === 'inPrompt') {
      el.addEventListener('change', function () {
        PNS.state.mutate(function () { t.obj.inPrompt = el.checked; }, T('Include in AI prompt'));
        PNS.nodes.renderOne(t.obj.id);
      });
    } else if (pa === 'locked') {
      el.addEventListener('change', function () {
        PNS.state.mutate(function () { t.obj.locked = el.checked; }, T('Lock'));
        PNS.nodes.renderOne(t.obj.id);
      });
    } else if (pa === 'collapsed') {
      el.addEventListener('change', function () {
        PNS.state.mutate(function () { t.obj.collapsed = el.checked; }, T('Collapse'));
        PNS.nodes.setCollapsed(t.obj.id, el.checked);
      });
    } else if (pa === 'ltype') {
      el.addEventListener('change', function () {
        PNS.state.mutate(function () { t.obj.type = el.value; }, T('Link type'));
        PNS.links.renderOne(t.obj.id);
      });
    } else if (pa === 'set-snap') {
      el.addEventListener('change', function () { PNS.state.mutate(function () { p.settings.snap = el.checked; }, T('Grid')); PNS.toolbar.render(); });
    } else if (pa === 'set-ctx') {
      el.addEventListener('change', function () {
        PNS.state.mutate(function () { p.settings.ctx = el.value; }, T('Context'));
        render();
      });
    } else if (pa === 'set-ctxn') {
      el.addEventListener('change', function () {
        PNS.state.mutate(function () { p.settings.ctxCustom = Math.max(1000, +el.value || 50000); }, T('Context'));
      });
    } else if (pa === 'set-tok') {
      el.addEventListener('change', function () {
        PNS.state.mutate(function () { p.settings.tokLimit = Math.max(50, +el.value || 800); }, T('Token threshold'));
      });
    } else if (pa === 'set-depth') {
      el.addEventListener('change', function () {
        PNS.state.mutate(function () { p.settings.focusDepth = +el.value || 2; }, T('Focus'));
        PNS.select.applyFilters();
      });
    } else if (pa === 'tag-add') {
      el.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (e.key !== 'Enter') return;
        var v = el.value.trim();
        if (!v) return;
        PNS.state.mutate(function () {
          if (t.obj.tags.indexOf(v) < 0) t.obj.tags.push(v);
        }, T('Tag'));
        render();
      });
    }
  }

  function action(pa, el, e, t) {
    var p = project();
    var i = +el.getAttribute('data-i');
    switch (pa) {
      case 'gloss-add':
        PNS.state.mutate(function () { p.glossary.push({ term: '', def: '' }); }, T('Glossary'));
        render();
        setTimeout(function () {
          var rows = scroll.querySelectorAll('.gloss-row .term');
          if (rows.length) rows[rows.length - 1].focus();
        }, 20);
        break;
      case 'gloss-del':
        PNS.state.mutate(function () { p.glossary.splice(i, 1); }, T('Glossary'));
        render();
        break;
      case 'snap-add':
        PNS.features.addSnapshot();
        render();
        break;
      case 'snap-cmp':
        PNS.features.compareSnapshot(i);
        break;
      case 'snap-restore':
        PNS.features.restoreSnapshot(i).then(function () { render(); });
        break;
      case 'snap-del':
        PNS.state.mutate(function () { p.snapshots.splice(i, 1); }, T('Snapshot'));
        render();
        break;
      case 'tag-toggle': {
        var tag = el.getAttribute('data-t');
        if (e.target && e.target.getAttribute('data-pa') === 'tag-del') break;
        PNS.state.tagFilter = PNS.state.tagFilter === tag ? null : tag;
        PNS.select.applyFilters();
        render();
        break;
      }
      case 'tag-del':
        e.stopPropagation();
        PNS.state.mutate(function () { t.obj.tags.splice(i, 1); }, T('Tag'));
        render();
        break;
      case 'color':
        PNS.state.mutate(function () { t.obj.color = el.getAttribute('data-c'); }, T('Color'));
        PNS.nodes.renderOne(t.obj.id);
        render();
        break;
      case 'goto': {
        var id = el.getAttribute('data-id');
        PNS.state.select([id]);
        var o = G.find(p, id);
        if (o) { var r = G.rect(p, o); PNS.canvas.flyTo(r.x + r.w / 2, r.y + r.h / 2); PNS.nodes.flash(id); }
        break;
      }
      case 'insert-answer':
        PNS.features.insertAnswer(t.obj);
        break;
      case 'lreverse':
        PNS.state.mutate(function () {
          var tmp = t.obj.from; t.obj.from = t.obj.to; t.obj.to = tmp;
          if (t.obj.type === '→') t.obj.type = '←';
          else if (t.obj.type === '←') t.obj.type = '→';
        }, T('Reverse direction'));
        PNS.links.renderOne(t.obj.id);
        render();
        break;
      case 'ldel':
        PNS.state.mutate(function () {
          p.links = p.links.filter(function (l) { return l.id !== t.obj.id; });
        }, T('Delete link'));
        PNS.state.clearSelection();
        PNS.links.renderAll();
        break;
      case 'bulk-status':
        PNS.state.mutate(function () {
          p.nodes.forEach(function (n) { if (PNS.state.isSelected(n.id)) n.status = 'В РАБОТЕ'; });
        }, T('Status'));
        PNS.state.selection.forEach(function (id) { PNS.nodes.renderOne(id); });
        break;
      case 'bulk-eye':
        PNS.state.mutate(function () {
          G.all(p).forEach(function (o) { if (PNS.state.isSelected(o.id)) o.inPrompt = false; });
        }, T('Include in AI prompt'));
        PNS.state.selection.forEach(function (id) { PNS.nodes.renderOne(id); });
        break;
      case 'bulk-lock':
        PNS.state.mutate(function () {
          G.all(p).forEach(function (o) { if (PNS.state.isSelected(o.id)) o.locked = true; });
        }, T('Lock'));
        PNS.state.selection.forEach(function (id) { PNS.nodes.renderOne(id); });
        break;
      case 'align':
        PNS.state.mutate(function () { PNS.layout.align(p, PNS.state.selection, el.getAttribute('data-m')); }, T('Alignment'));
        refreshMoved();
        break;
      case 'dist':
        PNS.state.mutate(function () { PNS.layout.distribute(p, PNS.state.selection, el.getAttribute('data-m')); }, T('Distribute'));
        refreshMoved();
        break;
      case 'bulk-del':
        PNS.state.deleteSelection();
        PNS.nodes.renderAll(); PNS.links.renderAll();
        break;
    }
  }
  function refreshMoved() {
    PNS.state.selection.forEach(function (id) {
      PNS.nodes.updatePositions([id]);
      PNS.links.updateFor(id);
    });
    if (PNS.minimap) PNS.minimap.render();
  }

  /* ---------- публичное API ---------- */
  var api = PNS.panel = {
    render: render,
    init: function () {
      panelEl = document.getElementById('leftPanel');
      scroll = document.getElementById('panelScroll');
      headerEl = document.getElementById('panelHeader');
      resizer = document.getElementById('panelResizer');

      // ширина из настроек
      var w = project().settings.panelW || 340;
      panelEl.style.width = w + 'px';

      // перетаскивание границы
      resizer.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        var startX = e.clientX, startW = panelEl.offsetWidth;
        function mv(ev) {
          var nw = U.clamp(startW + ev.clientX - startX, 260, 560);
          panelEl.style.width = nw + 'px';
        }
        function up() {
          window.removeEventListener('pointermove', mv);
          window.removeEventListener('pointerup', up);
          project().settings.panelW = panelEl.offsetWidth;
          PNS.state.saveQuiet();
        }
        window.addEventListener('pointermove', mv);
        window.addEventListener('pointerup', up);
      });

      PNS.bus.on('selection', function () { render(); PNS.select.applyFilters(); });
      PNS.bus.on('project', function () { render(); });
      PNS.bus.on('lang', function () { render(); });
      render();
    },
    focusEditor: function () {
      var el = scroll.querySelector('[data-pa="md"]') || scroll.querySelector('[data-fk^="title"]') ||
        scroll.querySelector('[data-fk="project"]');
      if (el) {
        el.focus();
        if (el.tagName === 'TEXTAREA') {
          try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* ignore */ }
        }
      }
    },
    show: function () { panelEl.classList.remove('collapsed'); },
    hide: function () { panelEl.classList.add('collapsed'); },
    toggle: function () { panelEl.classList.toggle('collapsed'); },
    isCollapsed: function () { return panelEl.classList.contains('collapsed'); }
  };
})(window.PNS);
