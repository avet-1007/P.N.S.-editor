/* state.js — модель проекта, выделение, undo/redo, автосохранение, буфер объектов. */
(function (root) {
  'use strict';
  var PNS = root.PNS = root.PNS || {};
  var U = PNS.util;
  // чистый модуль: в Node PNS.T может отсутствовать — тогда ключ возвращается как есть
  var T = PNS.T || function (s) { return s; };
  var STORE_KEY = 'pns.autosave.v1';

  var state = PNS.state = {
    project: null,
    selection: [],          // id объектов и связей
    tool: 'select',
    linkType: '→',
    groupKind: 'frame',
    focusMode: false,
    tagFilter: null,
    saveStatus: 'ok',
    saveTime: 0,
    history: { stack: [], idx: -1, cap: 80 },
    pendingLabel: null
  };

  /* ---------- Фабрика проекта ---------- */
  state.newProject = function () {
    return {
      version: 1,
      projectMd: '',
      glossary: [],          // [{term, def}]
      nodes: [],
      groups: [],            // k: 'frame' | 'window'
      notes: [],
      links: [],
      camera: { x: 0, y: 0, z: 1 },
      settings: { snap: false, ctx: '128k', tokLimit: 800, focusDepth: 2, panelW: 340, minimap: true },
      snapshots: []          // [{name, date, data}]
    };
  };

  state.newNode = function (project, x, y, w, h, title, md) {
    return {
      k: 'node', id: PNS.ids.next(project, 'node'),
      title: title || '', md: md || '',
      x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h),
      color: '', tags: [], status: '', collapsed: false, locked: false,
      inPrompt: true, readOrder: null
    };
  };
  state.newGroup = function (project, kind, x, y, w, h, title, md) {
    var g = {
      k: kind, id: PNS.ids.next(project, kind === 'window' ? 'window' : 'frame'),
      title: title || (kind === 'window' ? T('Window') : T('Frame')),
      x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h),
      collapsed: false, locked: false, inPrompt: true
    };
    if (kind === 'frame') g.md = md || '';
    return g;
  };
  state.newNote = function (project, x, y, w, h, md) {
    return {
      k: 'note', id: PNS.ids.next(project, 'note'), md: md || '',
      x: Math.round(x), y: Math.round(y), w: Math.round(w || 200), h: Math.round(h || 120),
      inPrompt: true, attachTo: null
    };
  };
  state.newLink = function (project, from, to, type) {
    return {
      k: 'link', id: PNS.ids.next(project, 'link'), from: from, to: to,
      type: type || state.linkType, label: '', points: []
    };
  };

  state.byId = function (id) { return PNS.geom.find(state.project, id); };
  state.isContainer = function (o) { return !!o && (o.k === 'frame' || o.k === 'window'); };

  /* ---------- Выделение ---------- */
  state.select = function (ids, additive) {
    var arr = Array.isArray(ids) ? ids : [ids];
    if (additive) {
      for (var i = 0; i < arr.length; i++) {
        var idx = state.selection.indexOf(arr[i]);
        if (idx >= 0) state.selection.splice(idx, 1);
        else state.selection.push(arr[i]);
      }
    } else {
      arr = arr.slice();
      // без лишних событий, если состав не изменился
      if (arr.length === state.selection.length &&
          arr.every(function (id, i) { return state.selection[i] === id; })) return;
      state.selection = arr;
    }
    PNS.bus.emit('selection');
  };
  state.clearSelection = function () { state.select([]); };
  state.isSelected = function (id) { return state.selection.indexOf(id) >= 0; };
  state.selectedObjects = function () {
    return state.selection.map(state.byId).filter(Boolean);
  };
  // выделенное + содержимое выделенных групп
  state.selectionExpanded = function () {
    var map = PNS.geom.subtreeIds(state.project, state.selection);
    return Object.keys(map);
  };

  /* ---------- История ---------- */
  function pushHistory() {
    var h = state.history;
    var snap = JSON.stringify(state.project);
    if (h.stack[h.idx] === snap) return;
    h.stack = h.stack.slice(0, h.idx + 1);
    h.stack.push(snap);
    if (h.stack.length > h.cap) h.stack.shift();
    h.idx = h.stack.length - 1;
    PNS.bus.emit('history');
  }
  function restore(json) {
    state.project = JSON.parse(json);
    state.selection = state.selection.filter(function (id) { return !!PNS.geom.find(state.project, id); });
    PNS.bus.emit('project');
    PNS.bus.emit('selection');
    scheduleSave();
  }
  state.canUndo = function () { return state.history.idx > 0; };
  state.canRedo = function () { return state.history.idx < state.history.stack.length - 1; };
  state.undo = function () {
    var h = state.history;
    if (h.idx <= 0) { PNS.ui.toast(T('Nothing to undo')); return; }
    h.idx--;
    restore(h.stack[h.idx]);
    PNS.bus.emit('history');
    PNS.ui.toast(T('Undone'));
  };
  state.redo = function () {
    var h = state.history;
    if (h.idx >= h.stack.length - 1) { PNS.ui.toast(T('Nothing to redo')); return; }
    h.idx++;
    restore(h.stack[h.idx]);
    PNS.bus.emit('history');
    PNS.ui.toast(T('Redone'));
  };
  state.resetHistory = function () {
    state.history.stack = [JSON.stringify(state.project)];
    state.history.idx = 0;
    PNS.bus.emit('history');
  };

  /* ---------- Изменения ---------- */
  // дискретное изменение: выполняет и пишет в историю
  state.mutate = function (fn, label) {
    fn();
    pushHistory();
    afterChange(label);
  };
  // живое изменение (во время перетаскивания) — без истории
  state.live = function (fn) { fn(); scheduleSave(); };
  // зафиксировать живое изменение
  state.commit = function (label) { pushHistory(); afterChange(label); };

  function afterChange(label) {
    scheduleSave();
    PNS.bus.emit('project', label);
  }

  /* ---------- Автосохранение ---------- */
  var saveTimer = null;
  var quietTimer = null;
  function scheduleSave() {
    state.saveStatus = 'dirty';
    PNS.bus.emit('save');
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { state.save(); }, 700);
  }
  // тихое сохранение (камера, масштаб) — без индикатора «не сохранено»
  state.saveQuiet = function () {
    if (quietTimer) return;
    quietTimer = setTimeout(function () { quietTimer = null; state.save(); }, 1500);
  };
  state.save = function () {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, t: Date.now(), p: state.project }));
      state.saveStatus = 'ok';
      state.saveTime = Date.now();
    } catch (e) {
      state.saveStatus = 'err';
      console.warn('Автосохранение не удалось:', e);
    }
    PNS.bus.emit('save');
  };
  // вернуть {project} или null; {damaged:true} при повреждении
  state.loadAutosave = function () {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.p || typeof data.p !== 'object') return { damaged: true };
      if (data.v && data.v > 1) return { damaged: true, future: true };
      return { project: data.p, time: data.t };
    } catch (e) {
      return { damaged: true };
    }
  };
  state.clearAutosave = function () {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* игнорируем */ }
  };

  // загрузить проект целиком (из файла/автосохранения)
  state.setProject = function (project, opts) {
    state.project = project;
    state.selection = [];
    state.resetHistory();
    PNS.bus.emit('project', 'load');
    PNS.bus.emit('selection');
    if (!(opts && opts.silent)) scheduleSave();
  };

  /* ---------- Синхронизация окон ----------
     Проект открыт в нескольких окнах: чужое автосохранение подхватываем
     молча (без повторной записи — иначе зациклится). Камера у каждого окна
     своя, выделение сохраняем, свои несохранённые правки не затираем. */
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('storage', function (e) {
      if (e.key !== STORE_KEY || !e.newValue) return;
      if (e.storageArea && e.storageArea !== localStorage) return;
      if (state.saveStatus === 'dirty') return; // есть свои правки в очереди — не мешаем
      var data;
      try { data = JSON.parse(e.newValue); } catch (err) { return; }
      if (!data || !data.p || typeof data.p !== 'object') return;
      var incoming = data.p, cur = state.project;
      if (!cur) return;
      // сверяем содержимое без камеры: точка обзора у каждого окна своя
      function contentKey(pr) {
        var copy = {};
        for (var k in pr) if (Object.prototype.hasOwnProperty.call(pr, k)) copy[k] = pr[k];
        copy.camera = null;
        return JSON.stringify(copy);
      }
      if (contentKey(incoming) === contentKey(cur)) return; // менялась только камера
      var keepCam = cur.camera, keepSel = state.selection.slice();
      incoming.camera = keepCam;
      var alive = {};
      (incoming.nodes || []).concat(incoming.groups || [], incoming.notes || [], incoming.links || [])
        .forEach(function (o) { alive[o.id] = true; });
      state.setProject(incoming, { silent: true });
      state.selection = keepSel.filter(function (id) { return alive[id]; });
      PNS.bus.emit('selection');
    });
  }

  /* ---------- Удаление выделенного ---------- */
  state.deleteSelection = function () {
    var ids = state.selectionExpanded();
    if (!ids.length) return;
    var p = state.project;
    var idMap = {};
    ids.forEach(function (id) { idMap[id] = true; });
    state.mutate(function () {
      p.nodes = p.nodes.filter(function (n) { return !idMap[n.id]; });
      p.groups = p.groups.filter(function (g) { return !idMap[g.id]; });
      p.notes = p.notes.filter(function (s) { return !idMap[s.id]; });
      // связи, чьи концы удалены; ссылки заметок на удалённое — сбрасываем
      p.links = p.links.filter(function (l) { return !idMap[l.from] && !idMap[l.to]; });
      p.notes.forEach(function (s) { if (s.attachTo && idMap[s.attachTo]) s.attachTo = null; });
      state.selection = [];
    }, T('Deleted'));
    PNS.bus.emit('selection');
  };

  /* ---------- Дублирование ---------- */
  state.duplicateSelection = function () {
    var ids = state.selectionExpanded();
    if (!ids.length) return;
    var p = state.project;
    var idMap = {}, created = [];
    state.mutate(function () {
      ids.forEach(function (id) {
        var o = PNS.geom.find(p, id);
        if (!o || o.k === 'link') return;
        var c = U.clone(o);
        c.id = PNS.ids.next(p, o.k === 'frame' ? 'frame' : o.k === 'window' ? 'window' : o.k === 'note' ? 'note' : 'node');
        c.x += 28; c.y += 28;
        if (c.readOrder != null) c.readOrder = null;
        idMap[id] = c.id;
        created.push(c.id);
        if (o.k === 'node') p.nodes.push(c);
        else if (o.k === 'note') p.notes.push(c);
        else p.groups.push(c);
      });
      // внутренние связи дублируем
      p.links.slice().forEach(function (l) {
        if (idMap[l.from] && idMap[l.to]) {
          var c = U.clone(l);
          c.id = PNS.ids.next(p, 'link');
          c.from = idMap[l.from]; c.to = idMap[l.to];
          p.links.push(c);
        }
      });
      // привязка заметок
      p.notes.forEach(function (s) { if (s.attachTo && idMap[s.attachTo]) s.attachTo = idMap[s.attachTo]; });
      state.selection = created;
    }, T('Duplicated'));
    PNS.bus.emit('selection');
  };

  /* ---------- Буфер обмена объектами (между проектами) ---------- */
  var CLIP_PREFIX = 'PNS-CLIP:1\n';
  var LS_CLIP = 'pns.clip.v1';
  /* системный буфер отдаёт текст по-разному (CRLF на Windows, BOM, пробелы) —
     приводим к канону, иначе объекты не распознаются и вставляются текстом */
  function normClipText(text) {
    return String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^\s+/, '');
  }
  /* запасной канал окно → окно: копия лежит в localStorage и доступна,
     даже если системный буфер недоступен или его перезаписали другим приложением */
  state.saveLocalClip = function (text) {
    try { localStorage.setItem(LS_CLIP, text); } catch (e) { /* приватный режим */ }
  };
  state.loadLocalClip = function () {
    try { return localStorage.getItem(LS_CLIP); } catch (e) { return null; }
  };
  state.copySelection = function (cut) {
    var ids = state.selectionExpanded();
    if (!ids.length) return Promise.resolve(false);
    var p = state.project;
    var data = { nodes: [], groups: [], notes: [], links: [] };
    var map = {};
    ids.forEach(function (id) {
      var o = PNS.geom.find(p, id);
      if (!o) return;
      map[id] = true;
      if (o.k === 'node') data.nodes.push(U.clone(o));
      else if (o.k === 'note') data.notes.push(U.clone(o));
      else if (o.k === 'link') { /* связи копируем ниже по полным концам */ }
      else data.groups.push(U.clone(o));
    });
    data.links = p.links.filter(function (l) { return map[l.from] && map[l.to]; }).map(U.clone);
    var text = CLIP_PREFIX + JSON.stringify(data);
    // сначала в запасной канал: переживёт сбой системного буфера
    state.saveLocalClip(text);
    return PNS.copyText(text).then(function (ok) {
      if (ok) {
        PNS.ui.toast((cut ? T('Cut: ') : T('Copied: ')) + ids.length + T(' object(s)'), 'ok');
        if (cut) state.deleteSelection();
      } else {
        // раньше молчали — пользователь копировал «в пустоту» и вставлял мусор
        PNS.ui.toast(T('Clipboard unavailable'), 'err');
      }
      return ok;
    });
  };
  state.isClipText = function (text) { return !!text && normClipText(text).indexOf(CLIP_PREFIX) === 0; };
  state.parseClip = function (text) {
    try {
      var s = normClipText(text);
      if (s.indexOf(CLIP_PREFIX) !== 0) return null;
      return JSON.parse(s.slice(CLIP_PREFIX.length));
    } catch (e) { return null; }
  };
  // вставка в позицию (dy — смещение от исходного положения)
  state.pasteClip = function (data, x, y) {
    if (!data) return;
    var p = state.project;
    var idMap = {}, created = [];
    // геометрический центр исходника
    var all = data.nodes.concat(data.groups, data.notes);
    if (!all.length) return;
    var minx = Infinity, miny = Infinity;
    all.forEach(function (o) { minx = Math.min(minx, o.x); miny = Math.min(miny, o.y); });
    var dx = (x != null ? x : 100) - minx, dy = (y != null ? y : 100) - miny;
    state.mutate(function () {
      data.groups.forEach(function (g) {
        var c = U.clone(g);
        c.id = PNS.ids.next(p, g.k === 'window' ? 'window' : 'frame');
        c.x += dx; c.y += dy;
        idMap[g.id] = c.id; created.push(c.id);
        p.groups.push(c);
      });
      data.nodes.forEach(function (n) {
        var c = U.clone(n);
        c.id = PNS.ids.next(p, 'node');
        c.x += dx; c.y += dy; c.readOrder = null;
        idMap[n.id] = c.id; created.push(c.id);
        p.nodes.push(c);
      });
      data.notes.forEach(function (s) {
        var c = U.clone(s);
        c.id = PNS.ids.next(p, 'note');
        c.x += dx; c.y += dy;
        if (c.attachTo) c.attachTo = idMap[c.attachTo] || null;
        idMap[s.id] = c.id; created.push(c.id);
        p.notes.push(c);
      });
      (data.links || []).forEach(function (l) {
        if (!idMap[l.from] || !idMap[l.to]) return;
        var c = U.clone(l);
        c.id = PNS.ids.next(p, 'link');
        c.from = idMap[l.from]; c.to = idMap[l.to];
        c.points = (c.points || []).map(function (pt) { return { x: pt.x + dx, y: pt.y + dy }; });
        p.links.push(c);
      });
      state.selection = created;
    }, T('Pasted'));
    PNS.bus.emit('selection');
  };

  /* ---------- Порядок чтения ---------- */
  state.nextReadOrder = function () {
    var max = 0;
    state.project.nodes.forEach(function (n) { if (n.readOrder != null && n.readOrder > max) max = n.readOrder; });
    return max + 1;
  };
  state.compactReadOrder = function () {
    var withOrder = state.project.nodes.filter(function (n) { return n.readOrder != null; })
      .sort(function (a, b) { return a.readOrder - b.readOrder; });
    withOrder.forEach(function (n, i) { n.readOrder = i + 1; });
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = state;
  }
})(typeof window !== 'undefined' ? window : globalThis);
