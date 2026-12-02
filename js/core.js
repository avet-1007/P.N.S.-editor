/* core.js — пространство имён PNS, события, утилиты, геометрия, иконки, базовый UI. */
(function (root) {
  'use strict';
  var PNS = root.PNS = root.PNS || {};
  var T = PNS.T || function (s) { return s; };

  PNS.VERSION = '1.0.0';
  PNS.FORMAT_V = 1;          // версия формата LAYOUT (миграции ниже)
  PNS.HEAD_H = 28;           // высота свёрнутого нода
  PNS.BAR_H = 30;            // высота планки свёрнутого окна/рамки

  /* ---------- События ---------- */
  var handlers = {};
  PNS.bus = {
    on: function (evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); return fn; },
    off: function (evt, fn) {
      var a = handlers[evt]; if (!a) return;
      var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1);
    },
    emit: function (evt, data) {
      var a = handlers[evt]; if (!a) return;
      for (var i = 0; i < a.length; i++) { try { a[i](data); } catch (e) { console.error('[bus ' + evt + ']', e); } }
    }
  };

  /* ---------- Утилиты ---------- */
  var U = PNS.util = {
    clone: function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); },
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    esc: function (s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },
    escRe: function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); },
    debounce: function (fn, ms) {
      var t = null;
      return function () {
        var args = arguments, self = this;
        if (t) clearTimeout(t);
        t = setTimeout(function () { t = null; fn.apply(self, args); }, ms);
      };
    },
    raf: function (fn) {
      var queued = false, lastArgs = null;
      return function () {
        lastArgs = arguments;
        if (queued) return;
        queued = true;
        requestAnimationFrame(function () { queued = false; fn.apply(null, lastArgs); });
      };
    },
    deepEq: function (a, b) { return JSON.stringify(a) === JSON.stringify(b); },
    now: function () { return Date.now(); },
    timeStr: function (ts) {
      var d = new Date(ts || Date.now());
      function p(n) { return n < 10 ? '0' + n : '' + n; }
      return p(d.getHours()) + ':' + p(d.getMinutes());
    },
    norm: function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); },
    pad: function (n) { return n < 10 ? '0' + n : '' + n; },
    // совпадение по подстроке без учёта регистра
    has: function (hay, needle) {
      if (!needle) return false;
      return String(hay || '').toLowerCase().indexOf(String(needle).toLowerCase()) >= 0;
    }
  };

  /* ---------- Типы связей и статусы (единый справочник) ---------- */
  PNS.LINK_TYPES = [
    { id: '→', name: 'A leads to B / produces B', dir: 'fwd' },
    { id: '←', name: 'B leads to A', dir: 'back' },
    { id: '↔', name: 'interact in both directions', dir: 'both' },
    { id: '=', name: 'equal, the same', dir: 'none' },
    { id: '≈', name: 'roughly equal, similar', dir: 'none' },
    { id: '≠', name: 'different, do not confuse', dir: 'none' },
    { id: '⊂', name: 'A is part of B', dir: 'fwd' },
    { id: '⇢', name: 'weak / optional dependency', dir: 'fwd' },
    { id: '⊥', name: 'conflict, do not mix', dir: 'none' },
    { id: '⇒', name: 'A must happen before B', dir: 'fwd' }
  ];
  PNS.linkType = function (id) {
    for (var i = 0; i < PNS.LINK_TYPES.length; i++) if (PNS.LINK_TYPES[i].id === id) return PNS.LINK_TYPES[i];
    return PNS.LINK_TYPES[0];
  };
  PNS.nextLinkType = function (id) {
    var i = PNS.LINK_TYPES.findIndex(function (t) { return t.id === id; });
    return PNS.LINK_TYPES[(i + 1) % PNS.LINK_TYPES.length].id;
  };
  PNS.STATUSES = [
    { id: 'ИДЕЯ', cls: 'st-idea', color: '#7aa2c8' },
    { id: 'В РАБОТЕ', cls: 'st-work', color: '#d9a441' },
    { id: 'ГОТОВО', cls: 'st-done', color: '#7fae7a' },
    { id: 'ОБЯЗАТЕЛЬНО', cls: 'st-must', color: '#d97757' },
    { id: 'НЕ ТРОГАТЬ', cls: 'st-frozen', color: '#c75b5b' }
  ];
  PNS.statusInfo = function (id) {
    for (var i = 0; i < PNS.STATUSES.length; i++) if (PNS.STATUSES[i].id === id) return PNS.STATUSES[i];
    return null;
  };
  PNS.NODE_COLORS = ['', '#d97757', '#7aa2c8', '#7fae7a', '#d9a441', '#b57bd6', '#c75b5b', '#5fb8b8'];

  /* ---------- Идентификаторы ---------- */
  var PREFIX = { node: 'n', frame: 'g', window: 'w', note: 's', link: 'l' };
  PNS.ids = {
    prefixOf: function (k) { return PREFIX[k] || 'o'; },
    kindOf: function (id) {
      var p = String(id || '').charAt(0);
      if (p === 'n') return 'node';
      if (p === 'g') return 'frame';
      if (p === 'w') return 'window';
      if (p === 's') return 'note';
      if (p === 'l') return 'link';
      return null;
    },
    // новый id вида n12 — максимальный существующий суффикс + 1
    next: function (project, kind) {
      var p = PREFIX[kind] || 'o', max = 0;
      function scan(arr) {
        for (var i = 0; i < arr.length; i++) {
          var id = arr[i].id;
          if (id && id.charAt(0) === p) {
            var num = parseInt(id.slice(1), 10);
            if (!isNaN(num) && num > max) max = num;
          }
        }
      }
      scan(project.nodes); scan(project.groups); scan(project.notes); scan(project.links);
      return p + (max + 1);
    }
  };

  /* ---------- Геометрия (чистая, без DOM) ---------- */
  var G = PNS.geom = {
    rect: function (project, obj) {
      if (!obj || obj.k === 'link') return null;
      var h = obj.h;
      if (obj.collapsed) h = (obj.k === 'node') ? PNS.HEAD_H : PNS.BAR_H;
      return { x: obj.x, y: obj.y, w: obj.w, h: h };
    },
    center: function (r) { return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; },
    contains: function (r, x, y) { return x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h; },
    overlap: function (a, b) {
      return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    },
    // точка пересечения от центра прямоугольника к точке toward с его границей
    edgePoint: function (r, toward) {
      var c = G.center(r), dx = toward.x - c.x, dy = toward.y - c.y;
      if (dx === 0 && dy === 0) return { x: r.x + r.w, y: c.y };
      var hw = r.w / 2, hh = r.h / 2;
      var sx = dx !== 0 ? hw / Math.abs(dx) : Infinity;
      var sy = dy !== 0 ? hh / Math.abs(dy) : Infinity;
      var s = Math.min(sx, sy);
      return { x: c.x + dx * s, y: c.y + dy * s };
    },
    // Центр стороны прямоугольника ('n' сверху, 's' снизу, 'w' слева, 'e' справа)
    sidePt: function (r, side) {
      if (side === 'n') return { x: r.x + r.w / 2, y: r.y };
      if (side === 's') return { x: r.x + r.w / 2, y: r.y + r.h };
      if (side === 'w') return { x: r.x, y: r.y + r.h / 2 };
      return { x: r.x + r.w, y: r.y + r.h / 2 };
    },
    // Наружная нормаль стороны (направление выхода кривой из этой стороны)
    sideNormal: function (side) {
      return side === 'n' ? { x: 0, y: -1 } : side === 's' ? { x: 0, y: 1 } :
        side === 'w' ? { x: -1, y: 0 } : { x: 1, y: 0 };
    },
    // Сторона rect, обращённая к точке toward (та же логика, что у edgePoint)
    facingSide: function (r, toward) {
      var c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      var dx = toward.x - c.x, dy = toward.y - c.y;
      if (dx === 0 && dy === 0) return 'e';
      return Math.abs(dx) * r.h >= Math.abs(dy) * r.w
        ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
    },
    all: function (project) {
      return project.nodes.concat(project.groups, project.notes);
    },
    find: function (project, id) {
      var k = PNS.ids.kindOf(id);
      if (k === 'link') {
        // связи лежат в отдельном массиве и не входят в G.all
        for (var j = 0; j < project.links.length; j++) if (project.links[j].id === id) return project.links[j];
        return null;
      }
      var arr = k === 'node' ? project.nodes : k === 'note' ? project.notes :
        (k === 'frame' || k === 'window') ? project.groups : null;
      if (!arr) return null;
      for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
      return null;
    },
    // объекты-контейнеры (рамка/окно)
    containers: function (project) {
      return project.groups.filter(function (g) { return g.k === 'frame' || g.k === 'window'; });
    },
    // полный прямоугольник (без учёта свёрнутости) — для привязки и иерархии
    fullRect: function (obj) { return { x: obj.x, y: obj.y, w: obj.w, h: obj.h }; },
    // внутренний контейнер, содержащий точку (свёрнутые — не в счёте, для кликов)
    containerAt: function (project, x, y, exclude) {
      var best = null, bestArea = Infinity;
      var arr = project.groups;
      for (var i = 0; i < arr.length; i++) {
        var g = arr[i];
        if (g.collapsed) continue;
        if (exclude && exclude.indexOf(g.id) >= 0) continue;
        var r = G.rect(project, g);
        if (G.contains(r, x, y)) {
          var area = r.w * r.h;
          if (area < bestArea) { bestArea = area; best = g; }
        }
      }
      return best;
    },
    // то же, но по полному размеру и с учётом свёрнутых — для иерархии и экспортa
    containerAtFull: function (project, x, y, exclude) {
      var best = null, bestArea = Infinity;
      var arr = project.groups;
      for (var i = 0; i < arr.length; i++) {
        var g = arr[i];
        if (exclude && exclude.indexOf(g.id) >= 0) continue;
        var r = G.fullRect(g);
        if (G.contains(r, x, y)) {
          var area = r.w * r.h;
          if (area < bestArea) { bestArea = area; best = g; }
        }
      }
      return best;
    },
    // привязка объекта к контейнеру — по центру (не вкладываем контейнер в своего потомка)
    ownerOf: function (project, obj) {
      if (!obj || obj.k === 'link') return null;   // у связи нет своего прямоугольника
      var r = G.rect(project, obj), c = G.center(r);
      var exclude = [obj.id], guard = 0;
      while (guard++ < 50) {
        var owner = G.containerAtFull(project, c.x, c.y, exclude);
        if (!owner) return null;
        if (!G.isInside(project, owner.id, obj.id)) return owner.id;
        exclude.push(owner.id);
      }
      return null;
    },
    isInside: function (project, outerId, innerId) {
      var p = G.parentOf(project, outerId);
      while (p) { if (p === innerId) return true; p = G.parentOf(project, p); }
      return false;
    },
    parentOf: function (project, groupId) {
      var g = G.find(project, groupId);
      if (!g) return null;
      var r = G.fullRect(g), c = G.center(r);
      var owner = G.containerAtFull(project, c.x, c.y, [groupId]);
      return owner ? owner.id : null;
    },
    depth: function (project, groupId) {
      var d = 1, p = G.parentOf(project, groupId), guard = 0;
      while (p && guard++ < 50) { d++; p = G.parentOf(project, p); }
      return d;
    },
    // прямые потомки: узлы/контейнеры/заметки, чей центр внутри groupId
    childrenOf: function (project, groupId) {
      var g = G.find(project, groupId);
      if (!g) return [];
      var r = G.fullRect(g);
      return G.all(project).filter(function (o) {
        if (o.id === groupId) return false;
        var c = G.center(G.fullRect(o));
        return G.contains(r, c.x, c.y) && G.ownerOf(project, o) === groupId;
      });
    },
    descendants: function (project, groupId) {
      var out = [], stack = [groupId];
      while (stack.length) {
        var id = stack.pop();
        var kids = G.childrenOf(project, id);
        for (var i = 0; i < kids.length; i++) { out.push(kids[i]); if (kids[i].k === 'frame' || kids[i].k === 'window') stack.push(kids[i].id); }
      }
      return out;
    },
    chain: function (project, objId) {
      // цепочка контейнеров снизу вверх
      var out = [];
      var obj = G.find(project, objId);
      if (!obj || obj.k === 'link') return out;
      var start = obj && (obj.k === 'frame' || obj.k === 'window') ? obj.id : null;
      var cur = start ? G.parentOf(project, start) : G.ownerOf(project, obj);
      var guard = 0;
      while (cur && guard++ < 50) { out.push(cur); cur = G.parentOf(project, cur); }
      return out;
    },
    linksOf: function (project, id) {
      return project.links.filter(function (l) { return l.from === id || l.to === id; });
    },
    // центр-прямая: объекты, входящие в группу вместе с содержимым
    subtreeIds: function (project, ids) {
      var out = {};
      for (var i = 0; i < ids.length; i++) {
        out[ids[i]] = true;
        var k = PNS.ids.kindOf(ids[i]);
        if (k === 'frame' || k === 'window') {
          var desc = G.descendants(project, ids[i]);
          for (var j = 0; j < desc.length; j++) out[desc[j].id] = true;
        }
      }
      return out;
    },
    // сторона планки свёрнутого контейнера для конца связи
    endpointSide: function (link, objId) {
      var dir = PNS.linkType(link.type).dir;
      if (dir === 'fwd') return link.from === objId ? 'right' : 'left';
      if (dir === 'back') return link.to === objId ? 'right' : 'left';
      return 'left';
    }
  };

  /* ---------- DOM-помощники (вызываются только в браузере) ---------- */
  PNS.el = function (tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };

  /* ---------- Иконки (inline SVG, без сети) ---------- */
  var ICONS = {
    select: '<path d="M3.5 2.5 12.5 8l-4 1.1 1.6 4-1.7.7-1.7-4-3.2 2.4z"/>',
    node: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5"/>',
    link: '<path d="M2.5 11.5c4.5 0 3.5-7 8-7h2.5"/><path d="M11 2.5 13.5 4.5 11 6.5"/>',
    frame: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5" stroke-dasharray="3 2"/>',
    win: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5"/><path d="M2.5 6.5h11"/>',
    note: '<path d="M3.5 2.5h6l3 3v8h-9z"/><path d="M9.5 2.5v3h3"/>',
    mic: '<path d="M8 2.5a2 2 0 0 1 2 2v3a2 2 0 0 1-4 0v-3a2 2 0 0 1 2-2z"/><path d="M4.5 7.5a3.5 3.5 0 0 0 7 0"/><path d="M8 11v2.5"/>',
    flag: '<path d="M4 2.5v11"/><path d="M4 3.5h8l-1.6 2.5L12 8.5H4z"/>',
    order: '<path d="M3 13V8.5h2.2V13zM6.9 13V6h2.2v7zM10.8 13V3.5H13V13z"/>',
    check: '<path d="M3 8.5 6.3 12 13 4.5"/>',
    eye: '<path d="M1.8 8s2.6-4.3 6.2-4.3S14.2 8 14.2 8 11.6 12.3 8 12.3 1.8 8 1.8 8z"/><circle cx="8" cy="8" r="1.7"/>',
    'eye-off': '<path d="M2.5 13.5 13.5 2.5"/><path d="M6.3 4.2A6.6 6.6 0 0 1 8 4c3.6 0 6.2 4 6.2 4a11 11 0 0 1-2.2 2.6M4.2 5.5A11.6 11.6 0 0 0 1.8 8s2.6 4 6.2 4c.7 0 1.4-.1 2-.4"/>',
    undo: '<path d="M6.2 3.5 3.2 6.5l3 3"/><path d="M3.5 6.5H9a3.5 3.5 0 1 1 0 7H7"/>',
    redo: '<path d="M9.8 3.5l3 3-3 3"/><path d="M12.5 6.5H7a3.5 3.5 0 1 0 0 7h2"/>',
    save: '<path d="M2.5 3.5h8.5l2.5 2.5v6.5h-11z"/><path d="M5 3.5v3.5h5V3.5"/><path d="M5 12.5v-3h6v3"/>',
    open: '<path d="M2.5 4.5h4l1.5 2h5.5v6h-11z"/>',
    copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.2"/><path d="M3.5 10.5v-7a1 1 0 0 1 1-1h6"/>',
    doc: '<path d="M4 2.5h5.5L12 5v8.5H4z"/><path d="M6 8.5h4M6 11h4"/>',
    search: '<circle cx="7" cy="7" r="4.3"/><path d="M10.3 10.3 13.8 13.8"/>',
    minimap: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.2"/><path d="M9.5 3.5v9M9.5 9h4"/>',
    focus: '<circle cx="8" cy="8" r="4.5"/><circle cx="8" cy="8" r="1.4"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2"/>',
    help: '<text x="8" y="12" font-size="11" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none" font-family="system-ui">?</text>',
    lock: '<path d="M4.8 7.5V5.6a3.2 3.2 0 0 1 6.4 0v1.9"/><rect x="3.5" y="7.5" width="9" height="5.5" rx="1.2"/>',
    unlock: '<path d="M4.8 7.5V5.6a3.2 3.2 0 0 1 6-.9"/><rect x="3.5" y="7.5" width="9" height="5.5" rx="1.2"/>',
    grid: '<path d="M2.5 6h11M2.5 10h11M6 2.5v11M10 2.5v11"/>',
    fit: '<path d="M2.5 5.5v-3h3M13.5 5.5v-3h-3M2.5 10.5v3h3M13.5 10.5v3h-3"/>',
    z100: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M7.4 7.4h1.2v1.2H7.4z" fill="currentColor"/>',
    chevD: '<path d="M4.5 6.5 8 10l3.5-3.5"/>',
    chevR: '<path d="M6.5 4.5 10 8l-3.5 3.5"/>',
    plus: '<path d="M8 3.5v9M3.5 8h9"/>',
    minus: '<path d="M3.5 8h9"/>',
    trash: '<path d="M4.5 5h7l-.6 8H5.1z"/><path d="M6 5V3.5h4V5"/><path d="M2.8 5h10.4"/>',
    close: '<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>',
    template: '<rect x="2.5" y="3" width="11" height="3.5" rx="1"/><rect x="2.5" y="8.5" width="4.5" height="4" rx="1"/><rect x="9" y="8.5" width="4.5" height="4" rx="1"/>',
    camera: '<path d="M2.5 5.5h3l1-1.5h3l1 1.5h3v7h-11z"/><circle cx="8" cy="9" r="2"/>',
    folder: '<path d="M2.5 4h4l1.5 2h5.5v6.5h-11z"/>',
    book: '<path d="M2.5 3.5h4.5A1.5 1.5 0 0 1 8.5 5v8.5A1.5 1.5 0 0 0 7 12H2.5z"/><path d="M13.5 3.5H9a1.5 1.5 0 0 0-1.5 1.5v8.5A1.5 1.5 0 0 1 9 12h4.5z"/>',
    layout: '<rect x="2.5" y="3" width="11" height="10" rx="1.2"/><path d="M2.5 6h11M6.5 6v7"/>',
    download: '<path d="M8 3v7"/><path d="M5 7.5 8 10.5l3-3"/><path d="M3 13h10"/>',
    spark: '<path d="M8 2.2 9.5 6.5 13.8 8 9.5 9.5 8 13.8 6.5 9.5 2.2 8 6.5 6.5z"/>',
    panel: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.2"/><path d="M6 3.5v9"/>',
    reverse: '<path d="M2.5 5.5h9M9.5 3l2.5 2.5L9.5 8"/><path d="M13.5 10.5h-9M6.5 8 4 10.5 6.5 13"/>',
    warn: '<path d="M8 2.5 14.5 13.5h-13z"/><path d="M8 6.5v3.4M8 11.6v.6"/>',
    review: '<rect x="3.5" y="2.5" width="9" height="11" rx="1.2"/><path d="M6 5.5h4M6 8h4M6 10.5h2.5"/>',
    task: '<path d="M2.5 4.5h7M2.5 8h7M2.5 11.5h4"/><path d="M11 9.5 12.5 11 15 8"/>',
    paste: '<rect x="4.5" y="3.5" width="7" height="10" rx="1.2"/><path d="M6.5 3.5V2.5h3v1"/>',
    tag: '<path d="M2.5 8.5 8.5 2.5h5v5l-6 6z"/><circle cx="11" cy="5" r="1"/>',
    alignL: '<path d="M3 2.5v11"/><path d="M5.5 4.5h7M5.5 8h4.5M5.5 11.5h6"/>',
    gear: '<circle cx="8" cy="8" r="2.3"/><path d="M8 1.9v2M8 12.1v2M1.9 8h2M12.1 8h2M3.7 3.7l1.4 1.4M10.9 10.9l1.4 1.4M12.3 3.7l-1.4 1.4M5.1 10.9l-1.4 1.4"/>',
    share: '<circle cx="4" cy="8" r="1.8"/><circle cx="12" cy="4" r="1.8"/><circle cx="12" cy="12" r="1.8"/><path d="M5.6 7.1 10.4 4.9M5.6 8.9l4.8 2.2"/>'
  };
  PNS.icons = ICONS;
  PNS.icon = function (name, cls) {
    var body = ICONS[name] || '';
    return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" ' +
      'stroke-linecap="round" stroke-linejoin="round" class="' + (cls || '') + '" aria-hidden="true">' + body + '</svg>';
  };

  /* ---------- UI: тосты, модалки, меню, тултипы ---------- */
  var ui = PNS.ui = {};

  ui.toast = function (msg, kind, ms) {
    var root = document.getElementById('toastRoot');
    if (!root) return;
    var t = PNS.el('div', 'toast' + (kind ? ' ' + kind : ''));
    t.textContent = msg;
    root.appendChild(t);
    setTimeout(function () {
      t.classList.add('hide');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 350);
    }, ms || 2600);
  };

  ui.modal = function (opts) {
    var veil = PNS.el('div', 'modal-veil');
    var card = PNS.el('div', 'modal-card' + (opts.wide ? ' wide' : ''));
    var head = PNS.el('div', 'modal-head');
    head.innerHTML = '<h3>' + U.esc(opts.title || '') + '</h3>';
    var x = PNS.el('button', 'tb-btn', PNS.icon('close'));
    x.title = T('Close (Esc)');
    head.appendChild(x);
    card.appendChild(head);
    if (opts.tabs) {
      var tabs = PNS.el('div', 'modal-tabs');
      card.appendChild(tabs);
    }
    var body = PNS.el('div', 'modal-body');
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);
    card.appendChild(body);
    var foot = null;
    if (opts.buttons && opts.buttons.length) {
      foot = PNS.el('div', 'modal-foot');
      opts.buttons.forEach(function (b) {
        var btn = PNS.el('button', 'btn' + (b.kind ? ' btn-' + b.kind : ''));
        btn.textContent = b.label;
        btn.addEventListener('click', function () { if (b.onClick) b.onClick(api); else api.close(); });
        foot.appendChild(btn);
      });
      card.appendChild(foot);
    }
    veil.appendChild(card);
    document.getElementById('modalRoot').appendChild(veil);
    function close() {
      document.removeEventListener('keydown', onKey, true);
      if (veil.parentNode) veil.parentNode.removeChild(veil);
      if (opts.onClose) opts.onClose();
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); }
    }
    document.addEventListener('keydown', onKey, true);
    veil.addEventListener('mousedown', function (e) { if (e.target === veil && !opts.sticky) close(); });
    x.addEventListener('click', close);
    var api = { close: close, body: body, card: card, tabs: tabs || null, head: head, foot: foot };
    if (opts.onOpen) opts.onOpen(api);
    return api;
  };

  ui.confirm = function (msg, title) {
    return new Promise(function (resolve) {
      var m = ui.modal({
        title: title || T('Confirmation'),
        body: '<div style="font-size:13.5px; line-height:1.55">' + U.esc(msg) + '</div>',
        buttons: [
          { label: T('Cancel'), onClick: function (a) { a.close(); resolve(false); } },
          { label: T('Yes'), kind: 'danger', onClick: function (a) { a.close(); resolve(true); } }
        ],
        onClose: function () { resolve(false); }
      });
      var btns = m.foot.querySelectorAll('button');
      if (btns[1]) btns[1].focus();
    });
  };

  ui.ask = function (title, placeholder, def) {
    return new Promise(function (resolve) {
      var input = PNS.el('input', 'p-input');
      input.value = def || '';
      input.placeholder = placeholder || '';
      input.style.userSelect = 'text';
      var wrap = PNS.el('div');
      wrap.appendChild(input);
      var m = ui.modal({
        title: title, body: wrap,
        buttons: [
          { label: T('Cancel'), onClick: function (a) { a.close(); resolve(null); } },
          { label: T('OK'), kind: 'primary', onClick: function (a) { a.close(); resolve(input.value); } }
        ],
        onClose: function () { resolve(null); },
        onOpen: function () { setTimeout(function () { input.focus(); input.select(); }, 30); }
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); m.close(); resolve(input.value); }
        e.stopPropagation();
      });
    });
  };

  // контекстное меню: items = [{label, ic, key, danger, onClick} | {sep:true} | {header:'...'}]
  var openMenus = [];
  // закрыть все открытые меню извне (Esc из главного модуля)
  ui.closeMenus = function () {
    var arr = openMenus.slice();
    for (var i = 0; i < arr.length; i++) arr[i]();
  };
  ui.menu = function (x, y, items) {
    var root = document.getElementById('menuRoot');
    var m = PNS.el('div', 'menu');
    items.forEach(function (it) {
      if (it.sep) { m.appendChild(PNS.el('div', 'menu-sep')); return; }
      if (it.header) {
        var h = PNS.el('div', 'menu-h'); h.textContent = it.header; m.appendChild(h); return;
      }
      var d = PNS.el('div', 'menu-item' + (it.danger ? ' danger' : ''));
      d.innerHTML = (it.ic ? '<span class="mi-ic">' + (it.glyph ? U.esc(it.ic) : PNS.icon(it.ic)) + '</span>' : '') +
        '<span>' + U.esc(it.label) + '</span>' + (it.key ? '<span class="mi-key">' + U.esc(it.key) + '</span>' : '');
      d.addEventListener('click', function () { close(); if (it.onClick) it.onClick(); });
      m.appendChild(d);
    });
    root.appendChild(m);
    var mw = m.offsetWidth, mh = m.offsetHeight;
    m.style.left = Math.min(x, window.innerWidth - mw - 8) + 'px';
    m.style.top = Math.min(y, window.innerHeight - mh - 8) + 'px';
    function close() {
      document.removeEventListener('mousedown', onDoc, true);
      document.removeEventListener('keydown', onKey, true);
      if (m.parentNode) m.parentNode.removeChild(m);
      var mi = openMenus.indexOf(close);
      if (mi >= 0) openMenus.splice(mi, 1);
    }
    openMenus.push(close);
    function onDoc(e) { if (!m.contains(e.target)) close(); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    setTimeout(function () {
      document.addEventListener('mousedown', onDoc, true);
      document.addEventListener('keydown', onKey, true);
    }, 0);
    return close;
  };

  // тултипы по data-tip (+ data-key для клавиши)
  var tipEl = null, tipTimer = null;
  ui.initTooltips = function () {
    tipEl = document.getElementById('tooltip');
    document.addEventListener('mouseover', function (e) {
      var t = e.target.closest && e.target.closest('[data-tip]');
      if (!t) return;
      clearTimeout(tipTimer);
      tipTimer = setTimeout(function () {
        tipEl.innerHTML = U.esc(t.getAttribute('data-tip')) +
          (t.getAttribute('data-key') ? '<span class="tk">' + U.esc(t.getAttribute('data-key')) + '</span>' : '');
        tipEl.classList.add('on');
        var r = t.getBoundingClientRect();
        var tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
        var left = U.clamp(r.left + r.width / 2 - tw / 2, 6, window.innerWidth - tw - 6);
        var top = r.bottom + 8;
        if (top + th > window.innerHeight - 6) top = r.top - th - 8;
        tipEl.style.left = left + 'px';
        tipEl.style.top = top + 'px';
      }, 350);
    });
    document.addEventListener('mouseout', function (e) {
      if (e.target.closest && e.target.closest('[data-tip]')) {
        clearTimeout(tipTimer);
        if (tipEl) tipEl.classList.remove('on');
      }
    });
    document.addEventListener('mousedown', function () { clearTimeout(tipTimer); if (tipEl) tipEl.classList.remove('on'); }, true);
  };

  /* ---------- Буфер обмена (file:// дружелюбно) ---------- */
  PNS.copyText = function (text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
      }
    } catch (e) { /* падаем в запасной путь */ }
    return Promise.resolve(legacyCopy(text));
  };
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed; left:-9999px; top:0;';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  PNS.readClipboard = function () {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        return navigator.clipboard.readText().then(function (t) { return t; }).catch(function () { return null; });
      }
    } catch (e) { /* нет API */ }
    return Promise.resolve(null);
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { PNS: PNS, U: U, G: G };
  }
})(typeof window !== 'undefined' ? window : globalThis);
