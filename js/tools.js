/* tools.js — инструменты 0–9, обработка мыши и горячих клавиш. */
(function (PNS) {
  'use strict';
  var U = PNS.util, G = PNS.geom;
  var T = PNS.T;

  /* имена и подсказки — английские ключи перевода (потребители оборачивают в T) */
  var TOOLS = [
    { id: 'select', key: '0', name: 'Select', icon: 'select', hint: 'Click — select, drag from empty space — frame; right-click — move; drag from node edge — link' },
    { id: 'node', key: '1', name: 'Node', icon: 'node', hint: 'Drag a rectangle; click/right-click — default node' },
    { id: 'link', key: '2', name: 'Link', icon: 'link', hint: 'Drag from object to object; the arrow next to the icon — list of types' },
    { id: 'group', key: '3', name: 'Group', icon: 'frame', hint: 'Drag a frame; right-click — default frame; arrow — Window' },
    { id: 'note', key: '4', name: 'Sticky note', icon: 'note', hint: 'Click — place a sticky note (checkmark — AI reads it)' },
    { id: 'voice', key: '5', name: 'Voice', icon: 'mic', hint: 'Speak — the text is copied; paste it into a node' },
    { id: 'status', key: '6', name: 'Status', icon: 'flag', hint: 'Click a node — colored status mark' },
    { id: 'order', key: '7', name: 'Read order', icon: 'order', hint: 'Clicks on nodes set numbers 1, 2, 3…; click a numbered node — remove the number' },
    { id: 'validate', key: '8', name: 'Check', icon: 'check', hint: 'Diagram check: list of problems and highlighting' },
    { id: 'preview', key: '9', name: 'Preview', icon: 'eye', hint: 'The final PNS document in real time' }
  ];
  PNS.TOOLS = TOOLS;

  var canvasEl, hintEl, createRect;
  var spaceDown = false, panState = null;
  var dragState = null;          // текущий жест создания / связи
  var lastScreen = null;

  function toolInfo(id) {
    for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i].id === id) return TOOLS[i];
    return TOOLS[0];
  }
  function isTyping(e) {
    var t = e.target;
    if (!t) return false;
    var tag = (t.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
  }
  function worldOf(e) { return PNS.canvas.toWorld(e.clientX, e.clientY); }
  function snap(v) {
    var p = PNS.state.project;
    return (p.settings && p.settings.snap) ? PNS.layout.snapVal(v) : Math.round(v);
  }

  /* ---------- подсказка инструмента ---------- */
  function setHint() {
    var t = toolInfo(PNS.state.tool);
    if (PNS.state.tool === 'select') { hintEl.classList.remove('on'); return; }
    hintEl.innerHTML = '<b>' + U.esc(T(t.name)) + '</b> — ' + U.esc(T(t.hint));
    hintEl.classList.add('on');
  }

  function setTool(id) {
    if (PNS.state.tool === id) return;
    PNS.state.tool = id;
    canvasEl.className = 'tool-' + id + (canvasEl.classList.contains('focus-mode') ? ' focus-mode' : '');
    setHint();
    PNS.bus.emit('tool');
    if (id === 'validate') PNS.rightPanel.open('validate');
    if (id === 'preview') PNS.rightPanel.open('preview');
    if (id === 'voice') {
      PNS.voice.open();
      setTool('select');
      return;
    }
    if ((id === 'validate' || id === 'preview') && PNS.rightPanel.isOpen()) {
      // панель открыта — вернёмся к выделению
      PNS.state.tool = 'select';
      canvasEl.className = 'tool-select' + (canvasEl.classList.contains('focus-mode') ? ' focus-mode' : '');
      setHint();
      PNS.bus.emit('tool');
    }
  }

  /* ---------- создание объектов ---------- */
  function showCreateRect() {
    createRect.style.display = 'block';
  }
  function updateCreateRect(a, b) {
    var cr = PNS.canvas.rect();
    var sa = PNS.canvas.toScreen(a.x, a.y), sb = PNS.canvas.toScreen(b.x, b.y);
    createRect.style.left = (Math.min(sa.x, sb.x) - cr.left) + 'px';
    createRect.style.top = (Math.min(sa.y, sb.y) - cr.top) + 'px';
    createRect.style.width = Math.abs(sb.x - sa.x) + 'px';
    createRect.style.height = Math.abs(sb.y - sa.y) + 'px';
  }
  function hideCreateRect() { createRect.style.display = 'none'; }

  function createNodeAt(x, y, w, h, pinned) {
    var p = PNS.state.project;
    var n = null;
    PNS.state.mutate(function () {
      n = PNS.state.newNode(p, x, y, w, h);
      if (pinned) n.autoH = false;   // размер задан протяжкой — не подстраивать под текст
      p.nodes.push(n);
    }, T('Node creation'));
    PNS.nodes.renderOne(n.id);
    PNS.nodes.measure();
    PNS.state.select([n.id]);
    if (PNS.minimap) PNS.minimap.render();
    PNS.panel.focusEditor();
    return n;
  }
  function createGroupAt(kind, x, y, w, h) {
    var p = PNS.state.project;
    var g = null;
    PNS.state.mutate(function () {
      g = PNS.state.newGroup(p, kind, x, y, w, h);
      p.groups.push(g);
    }, T(kind === 'window' ? 'Window creation' : 'Frame creation'));
    PNS.nodes.renderOne(g.id);
    PNS.state.select([g.id]);
    if (PNS.minimap) PNS.minimap.render();
    PNS.panel.focusEditor();
    return g;
  }
  function createNoteAt(x, y) {
    var p = PNS.state.project;
    // привязка: объект под точкой
    var attach = null;
    var objs = G.all(p);
    for (var i = objs.length - 1; i >= 0; i--) {
      var o = objs[i];
      if (o.k === 'note') continue;
      if (G.contains(G.fullRect(o), x, y)) { attach = o.id; break; }
    }
    var s = null;
    PNS.state.mutate(function () {
      s = PNS.state.newNote(p, x - 20, y - 20, 210, 130);
      s.attachTo = attach;
      p.notes.push(s);
    }, T('Sticky note creation'));
    PNS.nodes.renderOne(s.id);
    PNS.state.select([s.id]);
    if (PNS.minimap) PNS.minimap.render();
    PNS.panel.focusEditor();
    return s;
  }

  /* ---------- связь: перетаскивание ---------- */
  function startLinkDrag(e, fromObj, port) {
    var p = PNS.state.project;
    var r = G.rect(p, fromObj);
    var w0 = worldOf(e);
    // сторона, из которой выходит связь: порт (центр стороны) или обращённая к мыши
    var side = port || G.facingSide(r, w0);
    var start = G.sidePt(r, side);
    PNS.links.ghost.start(start, side);
    dragState = { kind: 'link', from: fromObj, start: w0, startSx: e.clientX, startSy: e.clientY, side: side };
  }
  function finishLinkDrag(e) {
    var p = PNS.state.project;
    PNS.links.ghost.end();
    var d = dragState;
    dragState = null;
    if (!d) return;
    var hit = PNS.select.hitAt(e);
    if (!hit || hit.obj.k === 'link' || hit.obj.id === d.from.id) {
      // без цели — просто выделить исходный объект (клик по краю)
      if (d.start && Math.abs(e.clientX - d.startSx) + Math.abs(e.clientY - d.startSy) < 6) {
        PNS.select.selectObject({ obj: d.from }, e.shiftKey);
      }
      return;
    }
    var from = d.from, to = hit.obj;
    if (PNS.geom.chain(p, from.id).indexOf(to.id) >= 0 || PNS.geom.chain(p, to.id).indexOf(from.id) >= 0) {
      // цикл вложения запрещён
      PNS.ui.toast(T('Cannot link an object to its own contents'), 'err');
      return;
    }
    var exists = p.links.some(function (l) {
      return l.from === from.id && l.to === to.id && l.type === PNS.state.linkType;
    });
    if (exists) { PNS.ui.toast(T('This link already exists')); return; }
    // запоминаем стороны: концы встанут в центр этой стороны, кривая выйдет по нормали
    var wDrop = PNS.canvas.toWorld(e.clientX, e.clientY);
    var fs = d.side || G.facingSide(G.rect(p, from), d.start);
    var ts = hit.port || G.facingSide(G.rect(p, to), wDrop);
    var link = null;
    PNS.state.mutate(function () {
      link = PNS.state.newLink(p, from.id, to.id, PNS.state.linkType);
      link.fs = fs;
      link.ts = ts;
      p.links.push(link);
    }, T('Link creation'));
    PNS.links.renderOne(link.id);
    PNS.state.select([link.id]);
    if (PNS.minimap) PNS.minimap.render();
  }

  /* ---------- контекстное меню ---------- */
  function showContextMenu(e, hit) {
    var x = e.clientX, y = e.clientY;
    if (!hit) {
      var w = worldOf(e);
      PNS.ui.menu(x, y, [
        { label: T('Create node here'), ic: 'node', key: '1', onClick: function () { createNodeAt(snap(w.x) - 120, snap(w.y) - 70, 240, 140); } },
        { label: T('Paste from clipboard'), ic: 'paste', key: 'Ctrl+V', onClick: function () { PNS.main.pasteFromClipboard(); } },
        { sep: true },
        { label: T('Select all'), ic: 'select', key: 'Ctrl+A', onClick: function () { PNS.main.selectAll(); } },
        { label: T('Fit all'), ic: 'fit', key: 'Home', onClick: function () { PNS.canvas.fitAll(); } }
      ]);
      return;
    }
    var o = hit.obj;
    if (o.k === 'link') {
      PNS.state.select([o.id]);
      var items = [{ header: T('Link') + ' ' + o.from + ' ' + o.type + ' ' + o.to }];
      PNS.LINK_TYPES.forEach(function (t) {
        items.push({
          label: T(t.name), glyph: true, ic: t.id, key: t.id === o.type ? '✓' : '',
          onClick: function () { setLinkType(o, t.id); }
        });
      });
      items.push({ sep: true });
      items.push({ label: T('Label…'), ic: 'doc', onClick: function () { PNS.tools.editLabel(o.id); } });
      items.push({ label: T('Remove reroute points'), ic: 'close', onClick: function () {
        PNS.state.mutate(function () { o.points = []; }, T('Route clearing'));
        PNS.links.renderOne(o.id);
      } });
      items.push({ label: T('Delete link'), ic: 'trash', danger: true, key: 'Del', onClick: function () {
        PNS.state.mutate(function () {
          PNS.state.project.links = PNS.state.project.links.filter(function (l) { return l.id !== o.id; });
        }, T('Link deletion'));
        PNS.links.clear(); PNS.links.renderAll();
        PNS.state.clearSelection();
      } });
      PNS.ui.menu(x, y, items);
      return;
    }
    if (!PNS.state.isSelected(o.id)) PNS.select.selectObject(hit, false);
    var sel = PNS.state.selection;
    var items2 = [];
    if (o.k === 'node') {
      items2.push({ label: T('Edit'), ic: 'doc', key: 'Enter', onClick: function () { PNS.panel.focusEditor(); } });
      items2.push({ label: T('Duplicate selection'), ic: 'copy', key: 'Ctrl+D', onClick: function () { PNS.state.duplicateSelection(); PNS.nodes.renderAll(); PNS.links.renderAll(); } });
      items2.push({ label: T('Child node + link'), ic: 'plus', key: 'Tab', onClick: function () { PNS.tools.createChild(); } });
      items2.push({ sep: true });
      items2.push({ header: T('Status') });
      PNS.STATUSES.forEach(function (st) {
        items2.push({ label: T(st.id), glyph: true, ic: '●', key: o.status === st.id ? '✓' : '', onClick: function () { setStatus(o, st.id); } });
      });
      items2.push({ label: T('Clear status'), ic: 'close', onClick: function () { setStatus(o, ''); } });
      items2.push({ sep: true });
    }
    if (o.k === 'frame' || o.k === 'window') {
      items2.push({ label: o.collapsed ? T('Expand') : T('Collapse'), ic: o.collapsed ? 'chevR' : 'chevD', onClick: function () { toggleCollapse(o); } });
      items2.push({ label: T('Edit'), ic: 'doc', onClick: function () { PNS.panel.focusEditor(); } });
      items2.push({ sep: true });
    }
    items2.push({ label: o.locked ? T('Unlock') : T('Lock'), ic: o.locked ? 'unlock' : 'lock', key: 'L', onClick: function () { toggleLock(o); } });
    items2.push({ label: o.inPrompt === false ? T('Include in prompt') : T('Remove from prompt'), ic: o.inPrompt === false ? 'eye' : 'eye-off', onClick: function () { togglePrompt(o); } });
    items2.push({ label: T('Copy'), ic: 'copy', key: 'Ctrl+C', onClick: function () { PNS.state.copySelection(false); } });
    items2.push({ label: T('Duplicate selection'), ic: 'copy', key: 'Ctrl+D', onClick: function () { PNS.state.duplicateSelection(); PNS.nodes.renderAll(); PNS.links.renderAll(); } });
    items2.push({ sep: true });
    items2.push({ label: T('Remove'), ic: 'trash', danger: true, key: 'Del', onClick: function () { PNS.state.deleteSelection(); PNS.nodes.renderAll(); PNS.links.renderAll(); if (PNS.minimap) PNS.minimap.render(); } });
    PNS.ui.menu(x, y, items2);
  }

  function setLinkType(link, type) {
    PNS.state.mutate(function () { link.type = type; }, T('Link type'));
    PNS.links.renderOne(link.id);
    PNS.panel.render();
  }
  function setStatus(o, st) {
    PNS.state.mutate(function () { o.status = st; }, T('Status'));
    PNS.nodes.renderOne(o.id);
    PNS.panel.render();
  }
  function toggleCollapse(o) {
    PNS.state.mutate(function () { o.collapsed = !o.collapsed; }, T('Collapsing'));
    PNS.nodes.setCollapsed(o.id, o.collapsed);
    PNS.panel.render();
  }
  function toggleLock(o) {
    PNS.state.mutate(function () { o.locked = !o.locked; }, T('Locking'));
    PNS.nodes.renderOne(o.id);
    PNS.panel.render();
  }
  function togglePrompt(o) {
    PNS.state.mutate(function () { o.inPrompt = o.inPrompt === false; }, T('AI reads it'));
    PNS.nodes.renderOne(o.id);
    PNS.panel.render();
  }

  /* ---------- клавиши ---------- */
  function selectedSingle() {
    var sel = PNS.state.selection;
    if (sel.length !== 1) return null;
    return G.find(PNS.state.project, sel[0]);
  }

  function onKeyDown(e) {
    if (isTyping(e)) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    var ctrl = e.ctrlKey || e.metaKey;
    var key = e.key;

    if (ctrl) {
      var k = key.toLowerCase();
      if (k === 'z') { e.preventDefault(); e.shiftKey ? PNS.state.redo() : PNS.state.undo(); return; }
      if (k === 'y') { e.preventDefault(); PNS.state.redo(); return; }
      if (k === 'd') { e.preventDefault(); PNS.state.duplicateSelection(); PNS.nodes.renderAll(); PNS.links.renderAll(); return; }
      if (k === 'c') { e.preventDefault(); PNS.state.copySelection(false); return; }
      if (k === 'x') { e.preventDefault(); PNS.state.copySelection(true).then(function (ok) { if (ok) { PNS.nodes.renderAll(); PNS.links.renderAll(); } }); return; }
      if (k === 'v') { e.preventDefault(); PNS.main.pasteFromClipboard(); return; }
      if (k === 'a') { e.preventDefault(); PNS.main.selectAll(); return; }
      if (k === 's') { e.preventDefault(); e.shiftKey ? PNS.main.saveFileAs() : PNS.main.saveFile(); return; }
      if (k === 'o') { e.preventDefault(); PNS.main.openFile(); return; }
      if (k === 'f') { e.preventDefault(); PNS.main.openSearch(); return; }
      if (k === 'g') { e.preventDefault(); PNS.main.groupSelection(); return; }
      if (k === 'e') { e.preventDefault(); PNS.main.copyPrompt('all'); return; }
      if (k === '0') { e.preventDefault(); PNS.canvas.zoom100(); return; }
      return;
    }

    if (key >= '0' && key <= '9') {
      var t = TOOLS[parseInt(key, 10)];
      if (t) { setTool(t.id); e.preventDefault(); }
      return;
    }
    switch (key) {
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        PNS.state.deleteSelection();
        PNS.nodes.renderAll(); PNS.links.renderAll();
        if (PNS.minimap) PNS.minimap.render();
        break;
      case 'Tab': {
        e.preventDefault();
        var o = selectedSingle();
        if (o && o.k === 'node') PNS.tools.createChild();
        break;
      }
      case 't': case 'T': {
        e.preventDefault();
        var sel = PNS.state.selection;
        var changed = false;
        sel.forEach(function (id) {
          var l = G.find(PNS.state.project, id);
          if (l && l.k === 'link') { l.type = PNS.nextLinkType(l.type); PNS.links.renderOne(l.id); changed = true; }
        });
        if (changed) { PNS.state.commit(T('Link type')); PNS.panel.render(); }
        else {
          PNS.state.linkType = PNS.nextLinkType(PNS.state.linkType);
          PNS.bus.emit('linktype');
          PNS.ui.toast(T('Default link type: ') + PNS.state.linkType);
        }
        break;
      }
      case 'l': case 'L': {
        var o2 = selectedSingle();
        if (o2 && o2.k !== 'link') { e.preventDefault(); toggleLock(o2); }
        break;
      }
      case 'f': case 'F':
        e.preventDefault();
        PNS.state.focusMode = !PNS.state.focusMode;
        PNS.select.applyFilters();
        PNS.bus.emit('view');
        PNS.ui.toast(PNS.state.focusMode ? T('Focus mode on') : T('Focus mode off'));
        break;
      case '?':
        e.preventDefault();
        PNS.guide.open();
        break;
      case 'Escape':
        if (PNS.main.closeTop()) break;
        if (PNS.state.tool !== 'select') setTool('select');
        else PNS.state.clearSelection();
        break;
      case 'Home':
        e.preventDefault(); PNS.canvas.fitAll(); break;
      case '+': case '=':
        e.preventDefault(); PNS.canvas.zoomBy(1.2); break;
      case '-':
        e.preventDefault(); PNS.canvas.zoomBy(1 / 1.2); break;
      case ' ': spaceDown = true; canvasEl.classList.add('tool-hand'); e.preventDefault(); break;
      case 'Enter': {
        var o3 = selectedSingle();
        if (o3 && o3.k !== 'link') { e.preventDefault(); PNS.panel.focusEditor(); }
        break;
      }
    }
  }
  function onKeyUp(e) {
    if (e.key === ' ') {
      spaceDown = false;
      if (!panState) canvasEl.className = 'tool-' + PNS.state.tool;
    }
  }

  /* ---------- дочерний нод (Tab) ---------- */
  function createChild() {
    var p = PNS.state.project;
    var o = selectedSingle();
    if (!o || o.k !== 'node') { PNS.ui.toast(T('Select a single node')); return; }
    var child = null, link = null;
    PNS.state.mutate(function () {
      child = PNS.state.newNode(p, o.x, o.y + (o.collapsed ? PNS.HEAD_H : o.h) + 60, 240, 140);
      p.nodes.push(child);
      link = PNS.state.newLink(p, o.id, child.id, PNS.state.linkType);
      p.links.push(link);
    }, T('Child node'));
    PNS.nodes.renderOne(child.id);
    PNS.nodes.measure();
    PNS.links.renderOne(link.id);
    PNS.state.select([child.id]);
    if (PNS.minimap) PNS.minimap.render();
    PNS.panel.focusEditor();
  }

  /* ---------- редактирование подписи связи ---------- */
  function editLabel(linkId) {
    var link = G.find(PNS.state.project, linkId);
    if (!link || link.k !== 'link') return;
    var input = document.getElementById('labelEdit');
    var pt = PNS.links.pointAt(linkId, 0.5);
    if (!pt) return;
    var sp = PNS.canvas.toScreen(pt.x, pt.y);
    var cr = PNS.canvas.rect();
    input.style.left = (sp.x - 85) + 'px';
    input.style.top = (sp.y - 12) + 'px';
    input.textContent = link.label || '';
    input.classList.add('on');
    input.focus();
    var sel = window.getSelection();
    var range = document.createRange();
    range.selectNodeContents(input);
    sel.removeAllRanges(); sel.addRange(range);
    var done = false;
    function finish(commit) {
      if (done) return;
      done = true;
      input.classList.remove('on');
      input.removeEventListener('keydown', onKey, true);
      if (commit) {
        var val = input.textContent.trim();
        if (val !== link.label) {
          PNS.state.mutate(function () { link.label = val; }, T('Link label'));
          PNS.links.renderOne(link.id);
          PNS.panel.render();
        }
      }
    }
    function onKey(ev) {
      ev.stopPropagation();
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
      if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
    }
    input.addEventListener('keydown', onKey, true);
    input.addEventListener('blur', function () { finish(true); });
  }

  /* ---------- инициализация ---------- */
  var api = PNS.tools = {
    TOOLS: TOOLS,
    setTool: setTool,
    setHint: setHint,
    toolInfo: toolInfo,
    startLinkDrag: startLinkDrag,
    createChild: createChild,
    editLabel: editLabel,
    setStatus: setStatus,
    toggleCollapse: toggleCollapse,
    toggleLock: toggleLock,
    togglePrompt: togglePrompt,
    createNodeAt: createNodeAt,
    createGroupAt: createGroupAt,
    createNoteAt: createNoteAt,

    init: function () {
      canvasEl = document.getElementById('canvas');
      hintEl = document.getElementById('toolHint');
      createRect = PNS.el('div');
      createRect.id = 'createRect';
      createRect.style.cssText = 'position:absolute; display:none; border:1.5px dashed var(--accent); ' +
        'background:rgba(217,119,87,.07); border-radius:8px; pointer-events:none; z-index:7;';
      document.getElementById('layerFx').appendChild(createRect);

      canvasEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

      canvasEl.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);

      canvasEl.addEventListener('dblclick', onDblClick);
      canvasEl.addEventListener('click', onActClick);
      document.addEventListener('keydown', onKeyDown);
      document.addEventListener('keyup', onKeyUp);
      /* смена языка: перерисовать постоянную подсказку инструмента */
      PNS.bus.on('lang', function () { setHint(); });
    }
  };

  function onPointerDown(e) {
    _down = { x: e.clientX, y: e.clientY, button: e.button };
    if (e.target.closest && (e.target.closest('[data-act]') || e.target.closest('.win-title') ||
        e.target.closest('#labelEdit') || e.target.closest('.ac-pop'))) return;
    if (spaceDown || e.button === 1) {
      panState = { x: e.clientX, y: e.clientY };
      canvasEl.classList.add('panning');
      e.preventDefault();
      return;
    }
    if (e.button !== 0 && e.button !== 2) return;
    canvasEl.focus({ preventScroll: true });

    var tool = PNS.state.tool;
    var hit = PNS.select.hitAt(e);
    var w = worldOf(e);

    if (tool === 'select') { PNS.select.onDown(e); return; }

    if (tool === 'link') {
      if (hit && hit.obj.k !== 'link') { startLinkDrag(e, hit.obj); e.preventDefault(); }
      return;
    }
    if (tool === 'node') {
      if (e.button === 2) {
        createNodeAt(snap(w.x) - 120, snap(w.y) - 70, 240, 140);
        return;
      }
      dragState = { kind: 'rect', tool: 'node', a: w };
      showCreateRect();
      return;
    }
    if (tool === 'group') {
      if (e.button === 2) {
        var kind = PNS.state.groupKind;
        if (kind === 'window') createGroupAt('window', snap(w.x) - 320, snap(w.y) - 60, 640, 420);
        else createGroupAt('frame', snap(w.x) - 320, snap(w.y) - 200, 640, 400);
        return;
      }
      dragState = { kind: 'rect', tool: 'group', a: w };
      showCreateRect();
      return;
    }
    if (tool === 'note') {
      if (e.button === 0) createNoteAt(w.x, w.y);
      return;
    }
    if (tool === 'status') {
      if (e.button !== 0) return;
      if (!hit || (hit.obj.k !== 'node')) { PNS.ui.toast(T('Click a node')); return; }
      var o = hit.obj;
      PNS.state.select([o.id]);
      var items = [{ header: T('Status') + ' — ' + (o.title || o.id) }];
      PNS.STATUSES.forEach(function (st) {
        items.push({ label: T(st.id), glyph: true, ic: '●', key: o.status === st.id ? '✓' : '', onClick: function () { setStatus(o, st.id); } });
      });
      items.push({ label: T('Clear status'), ic: 'close', onClick: function () { setStatus(o, ''); } });
      PNS.ui.menu(e.clientX, e.clientY, items);
      return;
    }
    if (tool === 'order') {
      if (e.button !== 0) return;
      if (!hit || hit.obj.k !== 'node') { PNS.ui.toast(T('Click the nodes')); return; }
      var n = hit.obj;
      PNS.state.mutate(function () {
        if (n.readOrder != null) n.readOrder = null;
        else n.readOrder = PNS.state.nextReadOrder();
        PNS.state.compactReadOrder();
      }, T('Read order'));
      PNS.nodes.renderAll();
      PNS.links.renderAll();
      PNS.panel.render();
      return;
    }
    if (tool === 'validate' || tool === 'preview') { setTool('select'); return; }
  }

  function onPointerMove(e) {
    lastScreen = { x: e.clientX, y: e.clientY };
    if (panState) {
      PNS.canvas.panBy(e.clientX - panState.x, e.clientY - panState.y);
      panState = { x: e.clientX, y: e.clientY };
      return;
    }
    if (dragState) {
      var w = worldOf(e);
      if (dragState.kind === 'link') {
        PNS.links.ghost.move(w);
      } else if (dragState.kind === 'rect') {
        updateCreateRect(dragState.a, w);
      }
      return;
    }
    if (PNS.state.tool === 'select') PNS.select.onMove(e);
  }

  function onPointerUp(e) {
    if (panState) {
      panState = null;
      canvasEl.classList.remove('panning');
      canvasEl.className = 'tool-' + PNS.state.tool;
      return;
    }
    if (dragState) {
      var d = dragState;
      var w = worldOf(e);
      hideCreateRect();
      if (d.kind === 'link') {
        finishLinkDrag(e);
        return;
      }
      if (d.kind === 'rect') {
        dragState = null;
        var dx = Math.abs(w.x - d.a.x), dy = Math.abs(w.y - d.a.y);
        if (dx < 10 && dy < 10) {
          // маленький клик — объект по умолчанию
          if (d.tool === 'node') createNodeAt(snap(w.x) - 120, snap(w.y) - 70, 240, 140);
          else if (PNS.state.groupKind === 'window') createGroupAt('window', snap(w.x) - 320, snap(w.y) - 60, 640, 420);
          else createGroupAt('frame', snap(w.x) - 320, snap(w.y) - 200, 640, 400);
          return;
        }
        var x = snap(Math.min(d.a.x, w.x)), y = snap(Math.min(d.a.y, w.y));
        var ww = Math.max(120, snap(dx)), hh = Math.max(60, snap(dy));
        if (d.tool === 'node') createNodeAt(x, y, ww, hh, true);
        else createGroupAt(PNS.state.groupKind, x, y, Math.max(240, ww), Math.max(160, hh));
        return;
      }
    }
    if (PNS.state.tool === 'select') {
      PNS.select.onUp(e);
      // правый клик без протяжки — контекстное меню
      if (e.button === 2 && isRightClick(e)) showContextMenu(e, PNS.select.hitAt(e));
      return;
    }
    // прочие инструменты: правый клик без жеста — меню
    if (e.button === 2 && isRightClick(e) && PNS.state.tool !== 'node' && PNS.state.tool !== 'group') {
      showContextMenu(e, PNS.select.hitAt(e));
    }
  }
  var _down = null;
  function isRightClick(e) {
    return _down && _down.button === 2 &&
      Math.abs(e.clientX - _down.x) + Math.abs(e.clientY - _down.y) < 6;
  }

  function onDblClick(e) {
    if (e.target.closest && e.target.closest('[data-act]')) return;
    // заголовок окна — инлайн-переименование
    var wt = e.target.closest && e.target.closest('.win-title');
    if (wt) { editWinTitle(wt); return; }
    var hit = PNS.select.hitAt(e);
    if (!hit) return;
    var o = hit.obj;
    if (o.k === 'link') { PNS.state.select([o.id]); editLabel(o.id); return; }
    if (!PNS.state.isSelected(o.id)) PNS.select.selectObject(hit, false);
    PNS.panel.focusEditor();
  }

  function editWinTitle(el) {
    var id = el.closest('[data-id]').getAttribute('data-id');
    var w = G.find(PNS.state.project, id);
    if (!w) return;
    el.contentEditable = 'true';
    el.focus();
    var sel = window.getSelection();
    var range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges(); sel.addRange(range);
    var done = false;
    function finish(commit) {
      if (done) return;
      done = true;
      el.contentEditable = 'false';
      el.removeEventListener('keydown', onKey, true);
      var val = el.textContent.trim();
      if (commit && val !== w.title) {
        PNS.state.mutate(function () { w.title = val; }, T('Window rename'));
        PNS.nodes.renderOne(w.id);
        PNS.panel.render();
      } else if (!commit) {
        el.textContent = w.title;
      }
    }
    function onKey(ev) {
      ev.stopPropagation();
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
      if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
    }
    el.addEventListener('keydown', onKey, true);
    el.addEventListener('blur', function () { finish(true); }, { once: true });
  }

  function onActClick(e) {
    var act = e.target.closest && e.target.closest('[data-act]');
    if (!act) return;
    e.stopPropagation();
    e.preventDefault();
    var id = act.getAttribute('data-id');
    var o = id ? G.find(PNS.state.project, id) : null;
    var a = act.getAttribute('data-act');
    if (a === 'note-eye' && o) {
      PNS.state.mutate(function () { o.inPrompt = o.inPrompt === false; }, T('Sticky note: AI reads it'));
      PNS.nodes.renderOne(o.id);
      PNS.panel.render();
    } else if (a === 'eye' && o) {
      PNS.state.mutate(function () { o.inPrompt = o.inPrompt === false; }, T('AI reads it'));
      PNS.nodes.renderOne(o.id);
      PNS.panel.render();
    } else if (a === 'collapse' && o) {
      PNS.state.mutate(function () { o.collapsed = !o.collapsed; }, T('Collapsing'));
      PNS.nodes.setCollapsed(o.id, o.collapsed);
      PNS.panel.render();
    } else if (a === 'w-collapse' && o) {
      PNS.state.mutate(function () { o.collapsed = !o.collapsed; }, T('Window collapsing'));
      PNS.nodes.setCollapsed(o.id, o.collapsed);
      PNS.panel.render();
    } else if (a === 'w-clear' && o) {
      PNS.ui.confirm(T('Delete all nodes, links and sticky notes inside the window') + ' «' + o.title + '»? ' +
        T('The window stays. Undo — Ctrl+Z.'), T('Delete everything inside'))
        .then(function (ok) {
          if (!ok) return;
          PNS.state.mutate(function () {
            var p = PNS.state.project;
            var inside = {};
            G.descendants(p, o.id).forEach(function (d) { inside[d.id] = true; });
            p.nodes = p.nodes.filter(function (n) { return !inside[n.id]; });
            p.notes = p.notes.filter(function (s) { return !inside[s.id]; });
            p.groups = p.groups.filter(function (g) { return !inside[g.id]; });
            p.links = p.links.filter(function (l) { return !inside[l.from] && !inside[l.to]; });
            p.notes.forEach(function (s) { if (s.attachTo && inside[s.attachTo]) s.attachTo = null; });
          }, T('Window clearing'));
          PNS.nodes.renderAll(); PNS.links.renderAll();
          if (PNS.minimap) PNS.minimap.render();
          PNS.ui.toast(T('Window contents deleted (Ctrl+Z to undo)'), 'ok');
        });
    } else if (a === 'w-close' && o) {
      PNS.state.mutate(function () {
        var p = PNS.state.project;
        p.groups = p.groups.filter(function (g) { return g.id !== o.id; });
        p.links = p.links.filter(function (l) { return l.from !== o.id && l.to !== o.id; });
        p.notes.forEach(function (s) { if (s.attachTo === o.id) s.attachTo = null; });
      }, T('Window closing'));
      PNS.state.clearSelection();
      PNS.nodes.renderAll(); PNS.links.renderAll();
      if (PNS.minimap) PNS.minimap.render();
    }
  }
})(window.PNS);
