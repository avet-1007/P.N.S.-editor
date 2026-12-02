/* select.js — выделение, перемещение, рамка выделения, направляющие, фильтры вида. */
(function (PNS) {
  'use strict';
  var U = PNS.util, G = PNS.geom;
  var T = PNS.T;

  var canvasEl, marqueeEl, guideV, guideH;
  var mode = null;             // 'maybe-move' | 'move' | 'marquee'
  var downScreen = null, downWorld = null, button = 0;
  var dragIds = [], origins = [], staticRects = [];
  var marqueeBase = [];
  var moved = false;

  function project() { return PNS.state.project; }

  function distToRect(r, pt) {
    var dx = Math.max(r.x - pt.x, 0, pt.x - (r.x + r.w));
    var dy = Math.max(r.y - pt.y, 0, pt.y - (r.y + r.h));
    if (dx === 0 && dy === 0) {
      return Math.min(pt.x - r.x, r.x + r.w - pt.x, pt.y - r.y, r.y + r.h - pt.y);
    }
    return Math.sqrt(dx * dx + dy * dy);
  }

  /* попадание по DOM-цели (z-порядок слоёв) */
  function hitAt(e) {
    var t = e.target;
    if (!t || !t.closest) return null;
    var idEl = t.closest('[data-id]');
    if (!idEl) return null;
    var id = idEl.getAttribute('data-id');
    var o = G.find(project(), id);
    if (!o) return null;
    var w = PNS.canvas.toWorld(e.clientX, e.clientY);
    // уголок изменения размера — в приоритете
    if (o.k !== 'link' && t.closest('[data-role="resize"]')) return { obj: o, zone: 'resize', world: w };
    if (o.k === 'link') return { obj: o, zone: 'link', el: idEl };
    if (o.k === 'note') return { obj: o, zone: 'body', world: w };
    if (o.k === 'node') {
      var port = t.closest('[data-port]');
      var near = distToRect(G.rect(project(), o), w) <= 10;
      return { obj: o, zone: near ? 'edge' : 'body', port: port ? port.getAttribute('data-port') : null, world: w };
    }
    if (o.k === 'window') {
      if (t.closest('.win-bar')) return { obj: o, zone: 'bar', world: w };
      if (distToRect(G.rect(project(), o), w) <= 8) return { obj: o, zone: 'edge', world: w };
      return null;                       // пустое место внутри окна — как фон
    }
    if (o.k === 'frame') {
      if (t.closest('.frame-title') || t.closest('.frame-bar-actions') || o.collapsed) {
        return { obj: o, zone: 'title', world: w };
      }
      if (distToRect(G.rect(project(), o), w) <= 8) return { obj: o, zone: 'edge', world: w };
      return null;                       // пустое место внутри рамки — как фон
    }
    return null;
  }

  /* выделение объекта с учётом правил групп */
  function selectObject(hit, shift) {
    var o = hit.obj;
    if (o.k === 'link') {
      PNS.state.select([o.id], shift);
      return;
    }
    var ids = [o.id];
    if (o.k === 'frame' || o.k === 'window') {
      // клик по заголовку/краю — рамка вместе со всем содержимым
      G.descendants(project(), o.id).forEach(function (d) { ids.push(d.id); });
    }
    if (shift) {
      var sel = PNS.state.selection.slice();
      ids.forEach(function (id) {
        var i = sel.indexOf(id);
        if (i >= 0) sel.splice(i, 1); else sel.push(id);
      });
      PNS.state.select(sel);
    } else {
      PNS.state.select(ids);
    }
  }

  /* ---------- фильтры вида: поиск, теги, фокус ---------- */
  function applyFilters() {
    var p = project();
    var st = PNS.state;
    var dim = {};
    var search = (st.search || '').trim().toLowerCase();
    var tag = st.tagFilter;

    if (st.focusMode && st.selection.length) {
      var focus = {};
      var frontier = st.selection.slice();
      frontier.forEach(function (id) { focus[id] = 1; });
      var depth = (p.settings && p.settings.focusDepth) || 2;
      for (var d = 0; d < depth; d++) {
        var next = [];
        frontier.forEach(function (id) {
          G.linksOf(p, id).forEach(function (l) {
            var other = l.from === id ? l.to : l.from;
            if (!focus[other] && G.find(p, other)) { focus[other] = 1; next.push(other); }
          });
        });
        frontier = next;
        if (!frontier.length) break;
      }
      // группы-предки включённого тоже не затемняем
      Object.keys(focus).forEach(function (id) {
        G.chain(p, id).forEach(function (pid) { focus[pid] = 1; });
      });
      G.all(p).forEach(function (o) { if (!focus[o.id]) dim[o.id] = 1; });
      canvasEl.classList.add('focus-mode');
    } else {
      canvasEl.classList.remove('focus-mode');
      if (search) {
        p.nodes.forEach(function (n) {
          var hay = (n.title + ' ' + n.md + ' ' + (n.tags || []).join(' ')).toLowerCase();
          if (hay.indexOf(search) < 0) dim[n.id] = 1;
        });
      }
      if (tag) {
        p.nodes.forEach(function (n) {
          if ((n.tags || []).indexOf(tag) < 0) dim[n.id] = 1;
        });
      }
    }
    PNS.nodes.setDim(dim);
    PNS.links.setDim(dim);
  }

  /* ---------- направляющие ---------- */
  function hideGuides() {
    guideV.style.display = 'none';
    guideH.style.display = 'none';
  }
  function snapMove(dx, dy) {
    var p = project();
    var thr = 8 / PNS.canvas.camera().z;
    var bestX = null, bestY = null;
    if (p.settings && p.settings.snap) {
      // привязка к сетке
      var gx = Math.round((origins[0].x + dx) / 20) * 20 - origins[0].x;
      var gy = Math.round((origins[0].y + dy) / 20) * 20 - origins[0].y;
      if (Math.abs(gx - dx) < thr) dx = gx;
      if (Math.abs(gy - dy) < thr) dy = gy;
    }
    // направляющие к соседям
    for (var i = 0; i < dragIds.length; i++) {
      var o = origins[i];
      var moving = { x: o.x + dx, y: o.y + dy, w: o.w, h: o.h };
      var edgesX = [moving.x, moving.x + moving.w / 2, moving.x + moving.w];
      var edgesY = [moving.y, moving.y + moving.h / 2, moving.y + moving.h];
      for (var j = 0; j < staticRects.length; j++) {
        var s = staticRects[j];
        var sx = [s.x, s.x + s.w / 2, s.x + s.w];
        var sy = [s.y, s.y + s.h / 2, s.y + s.h];
        for (var a = 0; a < 3; a++) for (var b = 0; b < 3; b++) {
          var diff = sx[b] - edgesX[a];
          if (Math.abs(diff) <= thr && (bestX === null || Math.abs(diff) < Math.abs(bestX.diff))) {
            bestX = { diff: diff, at: sx[b], moving: edgesX[a] };
          }
          var diff2 = sy[b] - edgesY[a];
          if (Math.abs(diff2) <= thr && (bestY === null || Math.abs(diff2) < Math.abs(bestY.diff))) {
            bestY = { diff: diff2, at: sy[b], moving: edgesY[a] };
          }
        }
      }
    }
    if (bestX) { dx += bestX.diff; guideV.style.left = bestX.at + 'px'; guideV.style.display = 'block'; }
    else guideV.style.display = 'none';
    if (bestY) { dy += bestY.diff; guideH.style.top = bestY.at + 'px'; guideH.style.display = 'block'; }
    else guideH.style.display = 'none';
    return { dx: dx, dy: dy };
  }

  function beginMove() {
    var p = project();
    mode = 'move';
    moved = false;
    var ids = {};
    PNS.state.selection.forEach(function (id) {
      var o = G.find(p, id);
      if (!o || o.k === 'link') return;
      if (o.locked) return;
      ids[id] = true;
      if (o.k === 'frame' || o.k === 'window') {
        G.descendants(p, id).forEach(function (d) { if (!d.locked) ids[d.id] = true; });
      }
    });
    dragIds = Object.keys(ids);
    origins = dragIds.map(function (id) {
      var o = G.find(p, id);
      return { x: o.x, y: o.y, w: o.w, h: o.h };
    });
    // неподвижные объекты — для направляющих
    var moving = {};
    dragIds.forEach(function (id) { moving[id] = 1; });
    staticRects = G.all(p).filter(function (o) { return !moving[o.id]; })
      .map(function (o) { return G.fullRect(o); });
    if (!dragIds.length) mode = null;
  }

  function doMove(w) {
    var dx = Math.round(w.x - downWorld.x), dy = Math.round(w.y - downWorld.y);
    if (dx !== 0 || dy !== 0) moved = true;
    var adj = snapMove(dx, dy);
    dx = adj.dx; dy = adj.dy;
    var p = project();
    dragIds.forEach(function (id, i) {
      var o = G.find(p, id);
      o.x = Math.round(origins[i].x + dx);
      o.y = Math.round(origins[i].y + dy);
    });
    PNS.nodes.updatePositions(dragIds);
    PNS.links.updateMany(dragIds);
  }

  function endMove() {
    hideGuides();
    if (moved) {
      // привязка владельцев (куда попали ноды) — визуально уже учитывается в экспорте
      PNS.state.commit('Перемещение');
      if (PNS.minimap) PNS.minimap.render();
    }
    mode = null;
  }

  /* ---------- изменение размера (уголок справа снизу) ---------- */
  var resizeOrig = null, resizeMoved = false;
  function beginResize(obj) {
    mode = 'resize';
    resizeMoved = false;
    resizeOrig = { id: obj.id, w: obj.w, h: obj.h };
  }
  function doResize(e) {
    var p = project();
    var o = G.find(p, resizeOrig.id);
    if (!o) { mode = null; return; }
    var w = PNS.canvas.toWorld(e.clientX, e.clientY);
    var nw = Math.round(resizeOrig.w + (w.x - downWorld.x));
    var nh = Math.round(resizeOrig.h + (w.y - downWorld.y));
    if (p.settings && p.settings.snap) {
      nw = PNS.layout.snapVal(nw);
      nh = PNS.layout.snapVal(nh);
    }
    var minW = o.k === 'note' ? 90 : o.k === 'window' ? 220 : 150;
    var minH = o.k === 'note' ? 60 : o.k === 'window' ? PNS.BAR_H + 50 : 70;
    nw = Math.max(minW, nw);
    nh = Math.max(minH, nh);
    if (nw === o.w && nh === o.h) return;
    resizeMoved = true;
    if (o.k === 'node') o.autoH = false;   // ручной размер — авто-мера высоты больше не мешает
    o.w = nw;
    o.h = nh;
    PNS.nodes.renderOne(o.id);
    PNS.links.updateFor(o.id);
  }
  function endResize() {
    if (resizeMoved) {
      PNS.state.commit('Изменение размера');
      if (PNS.minimap) PNS.minimap.render();
    }
    resizeOrig = null;
    mode = null;
  }
  function cancelResize() {
    if (!resizeOrig) return;
    var o = G.find(project(), resizeOrig.id);
    if (o && (o.w !== resizeOrig.w || o.h !== resizeOrig.h)) {
      o.w = resizeOrig.w;
      o.h = resizeOrig.h;
      PNS.nodes.renderOne(o.id);
      PNS.links.updateFor(o.id);
    }
    resizeOrig = null;
  }

  /* ---------- перемещение стрелки: цепляться можно в любом месте линии ---------- */
  var linkDrag = null;
  function beginLinkMove(obj) {
    mode = 'maybe-link';
    linkDrag = {
      id: obj.id,
      w0: downWorld,
      orig: (obj.points || []).map(function (pt) { return { x: pt.x, y: pt.y }; }),
      started: false
    };
  }
  function doLinkMove(e) {
    var l = G.find(project(), linkDrag.id);
    if (!l) { linkDrag = null; mode = null; return; }
    var w = PNS.canvas.toWorld(e.clientX, e.clientY);
    var dx = Math.round(w.x - linkDrag.w0.x), dy = Math.round(w.y - linkDrag.w0.y);
    if (Math.abs(dx) + Math.abs(dy) === 0) return;
    linkDrag.started = true;
    if (linkDrag.orig.length) {
      // есть reroute-точки — двигаем все сразу за мышью
      l.points = linkDrag.orig.map(function (pt) { return { x: pt.x + dx, y: pt.y + dy }; });
    } else {
      // у прямой связи точек нет — кладём одну, она ведёт линию за курсором
      l.points = [{ x: Math.round(linkDrag.w0.x + dx), y: Math.round(linkDrag.w0.y + dy) }];
    }
    PNS.links.renderOne(l.id);
  }
  function endLinkMove() {
    if (linkDrag && linkDrag.started) {
      PNS.state.commit('Перемещение связи');
      if (PNS.minimap) PNS.minimap.render();
    }
    linkDrag = null;
  }
  function cancelLinkMove() {
    if (linkDrag) {
      var l = G.find(project(), linkDrag.id);
      if (l && linkDrag.started) {
        l.points = linkDrag.orig;
        PNS.links.renderOne(l.id);
      }
    }
    linkDrag = null;
  }

  /* ---------- рамка выделения ---------- */
  function marqueeRect() {
    var a = downScreen, b = lastScreen;
    return {
      left: Math.min(a.x, b.x), top: Math.min(a.y, b.y),
      w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y)
    };
  }
  function marqueeApply() {
    var p = project();
    var r = marqueeRect();
    var a = PNS.canvas.toWorld(
      PNS.canvas.rect().left + r.left,
      PNS.canvas.rect().top + r.top);
    var b = PNS.canvas.toWorld(
      PNS.canvas.rect().left + r.left + r.w,
      PNS.canvas.rect().top + r.top + r.h);
    var wr = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    var ids = [];
    G.all(p).forEach(function (o) {
      if (G.overlap(G.rect(p, o), wr)) ids.push(o.id);
    });
    if (PNS.state.selection.length && marqueeShift) {
      var merged = marqueeBase.slice();
      ids.forEach(function (id) { if (merged.indexOf(id) < 0) merged.push(id); });
      ids = merged;
    }
    PNS.state.select(ids);
  }
  var lastScreen = null, marqueeShift = false;

  var api = PNS.select = {
    init: function () {
      canvasEl = document.getElementById('canvas');
      marqueeEl = document.getElementById('marquee');
      var fx = document.getElementById('layerFx');
      guideV = PNS.el('div', 'guide v');
      guideH = PNS.el('div', 'guide h');
      guideV.style.display = 'none';
      guideH.style.display = 'none';
      fx.appendChild(guideV);
      fx.appendChild(guideH);
    },

    hitAt: hitAt,
    selectObject: selectObject,
    applyFilters: applyFilters,
    distToRect: distToRect,

    /* нажатие при инструменте «Выделение» */
    onDown: function (e) {
      var hit = hitAt(e);
      button = e.button;
      downScreen = { x: e.clientX, y: e.clientY };
      downWorld = PNS.canvas.toWorld(e.clientX, e.clientY);
      lastScreen = downScreen;
      moved = false;

      if (e.button === 0) {
        // уголок изменения размера
        if (hit && hit.zone === 'resize' && !hit.obj.locked) {
          if (!PNS.state.isSelected(hit.obj.id)) selectObject(hit, false);
          beginResize(hit.obj);
          return true;
        }
        // протяжка от края нода — создание связи
        if (hit && hit.zone === 'edge' && hit.obj.k === 'node' && !hit.obj.locked) {
          PNS.tools.startLinkDrag(e, hit.obj, hit.port);
          return true;
        }
        if (hit) {
          if (hit.zone === 'link') {
            PNS.state.select([hit.obj.id], e.shiftKey);
            // зажали в любом месте стрелки — тянем её (концы держатся за ноды)
            if (!e.shiftKey) beginLinkMove(hit.obj);
            return true;
          }
          if (!PNS.state.isSelected(hit.obj.id) || e.shiftKey) selectObject(hit, e.shiftKey);
          mode = 'maybe-move';
          return true;
        }
        // пустое место — рамка выделения
        if (!e.shiftKey) PNS.state.clearSelection();
        marqueeBase = PNS.state.selection.slice();
        marqueeShift = e.shiftKey;
        mode = 'marquee';
        marqueeEl.style.display = 'block';
        marqueeEl.style.left = (downScreen.x - PNS.canvas.rect().left) + 'px';
        marqueeEl.style.top = (downScreen.y - PNS.canvas.rect().top) + 'px';
        marqueeEl.style.width = '0px';
        marqueeEl.style.height = '0px';
        return true;
      }

      if (e.button === 2) {
        // правая кнопка — перемещение выделенного
        if (hit && hit.obj.k !== 'link' && !PNS.state.isSelected(hit.obj.id)) {
          selectObject(hit, false);
        }
        if (PNS.state.selection.length) beginMove();
        return true;
      }
      return false;
    },

    onMove: function (e) {
      if (!mode) return;
      lastScreen = { x: e.clientX, y: e.clientY };
      var dxs = lastScreen.x - downScreen.x, dys = lastScreen.y - downScreen.y;
      if (!moved && Math.abs(dxs) + Math.abs(dys) > 4) moved = true;

      if (mode === 'maybe-link') {
        if (moved) mode = 'link-move';
        else return;
      }
      if (mode === 'link-move') {
        doLinkMove(e);
        return;
      }
      if (mode === 'maybe-move') {
        if (moved && button === 0) beginMove();
        else return;
      }
      if (mode === 'move') {
        var w = PNS.canvas.toWorld(e.clientX, e.clientY);
        doMove(w);
      } else if (mode === 'resize') {
        doResize(e);
      } else if (mode === 'marquee') {
        var r = marqueeRect();
        var cr = PNS.canvas.rect();
        marqueeEl.style.left = (r.left - cr.left) + 'px';
        marqueeEl.style.top = (r.top - cr.top) + 'px';
        marqueeEl.style.width = r.w + 'px';
        marqueeEl.style.height = r.h + 'px';
        if (r.w > 4 || r.h > 4) marqueeApply();
      }
    },

    onUp: function (e) {
      if (!mode) return;
      if (mode === 'move') endMove();
      else if (mode === 'resize') endResize();
      else if (mode === 'link-move') { endLinkMove(); mode = null; }
      else if (mode === 'marquee') {
        marqueeEl.style.display = 'none';
        mode = null;
      } else mode = null;
    },

    cancel: function () {
      if (mode === 'move') endMove();
      if (mode === 'resize') cancelResize();
      if (mode === 'link-move' || mode === 'maybe-link') cancelLinkMove();
      marqueeEl.style.display = 'none';
      hideGuides();
      mode = null;
    },

    isDragging: function () { return mode === 'move'; }
  };
})(window.PNS);
