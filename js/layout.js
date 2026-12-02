/* layout.js — автораскладка деревом, выравнивание и распределение (чистый модуль). */
(function (root) {
  'use strict';
  var PNS = root.PNS = root.PNS || {};
  var G = PNS.geom;

  var DIR_IN = { '→': 1, '⊂': 1, '⇢': 1, '⇒': 1 };

  function directedEdges(project) {
    var edges = [];
    project.links.forEach(function (l) {
      var u = null, v = null;
      if (DIR_IN[l.type]) { u = l.from; v = l.to; }
      else if (l.type === '←') { u = l.to; v = l.from; }
      if (u && v && u !== v) edges.push([u, v]);
    });
    return edges;
  }

  /* послойная раскладка по направленным связям */
  function computeLayers(project) {
    var isNode = {};
    project.nodes.forEach(function (n) { isNode[n.id] = 1; });
    var adj = {}, indeg = {};
    project.nodes.forEach(function (n) { indeg[n.id] = 0; });
    directedEdges(project).forEach(function (e) {
      if (!isNode[e[0]] || !isNode[e[1]]) return;
      (adj[e[0]] = adj[e[0]] || []).push(e[1]);
      indeg[e[1]]++;
    });

    // узлы без направленных связей — «свободные», их уберём в конец
    var connected = {};
    Object.keys(adj).forEach(function (k) { connected[k] = 1; adj[k].forEach(function (v) { connected[v] = 1; }); });

    var layer = {}, queue = [];
    project.nodes.forEach(function (n) {
      if (connected[n.id] && indeg[n.id] === 0) { layer[n.id] = 0; queue.push(n.id); }
    });
    while (queue.length) {
      var u = queue.shift();
      (adj[u] || []).forEach(function (v) {
        var l = layer[u] + 1;
        if (l > (layer[v] == null ? -1 : layer[v])) {
          layer[v] = l;
          if (queue.indexOf(v) < 0) queue.push(v);
        }
      });
    }
    // оставшиеся (циклы) — в конец
    var extra = 0;
    project.nodes.forEach(function (n) { if (layer[n.id] != null) extra = Math.max(extra, layer[n.id]); });
    var changed = true, guard = 0;
    while (changed && guard++ < 30) {
      changed = false;
      project.nodes.forEach(function (n) {
        if (layer[n.id] != null) return;
        layer[n.id] = extra + 1;
        changed = true;
      });
      if (changed) {
        // повторно пропустить волну, чтобы цепочки после цикла встали дальше
        queue = project.nodes.filter(function (n) { return connected[n.id] && indeg[n.id] === 0 && layer[n.id] === 0; });
        var seen = {};
        while (queue.length) {
          var u2 = queue.shift();
          if (seen[u2]) continue;
          seen[u2] = 1;
          (adj[u2] || []).forEach(function (v) {
            if (layer[v] < layer[u2] + 1) { layer[v] = layer[u2] + 1; if (!seen[v]) queue.push(v); }
          });
        }
      }
    }
    return { layer: layer, connected: connected };
  }

  /* раскладка вокруг групп: сгруппировать детей, обвести рамки */
  function fitGroups(project) {
    var containers = G.containers(project).slice().sort(function (a, b) {
      return G.depth(project, b.id) - G.depth(project, a.id);   // сначала глубокие
    });
    containers.forEach(function (g) {
      var kids = G.childrenOf(project, g.id);
      if (!kids.length) return;
      var minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
      kids.forEach(function (o) {
        var r = G.fullRect(o);
        minx = Math.min(minx, r.x); miny = Math.min(miny, r.y);
        maxx = Math.max(maxx, r.x + r.w); maxy = Math.max(maxy, r.y + r.h);
      });
      g.x = Math.round(minx - 24);
      g.y = Math.round(miny - 52);
      g.w = Math.round(Math.max(280, maxx - minx + 48));
      g.h = Math.round(Math.max(140, maxy - miny + 76));
    });
  }

  /* автораскладка: слои по связям + сетка для свободных нодов */
  function autolayout(project) {
    var res = computeLayers(project);
    var layer = res.layer, connected = res.connected;
    var maxLayer = 0;
    Object.keys(layer).forEach(function (id) { if (connected[id]) maxLayer = Math.max(maxLayer, layer[id]); });

    var byLayer = {};
    project.nodes.forEach(function (n) {
      if (!connected[n.id]) return;
      (byLayer[layer[n.id]] = byLayer[layer[n.id]] || []).push(n);
    });
    var COL = 380, GAPY = 44;
    Object.keys(byLayer).forEach(function (li) {
      var arr = byLayer[li].sort(function (a, b) { return a.y - b.y; });
      var y = 0;
      arr.forEach(function (n) {
        n.x = li * COL;
        n.y = y;
        y += (n.h || 150) + GAPY;
      });
    });
    // свободные ноды — сеткой после последнего слоя
    var free = project.nodes.filter(function (n) { return !connected[n.id]; })
      .sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    if (free.length) {
      var baseX = (maxLayer + 1) * COL, perRow = 3, rowH = 230, colW = 330;
      free.forEach(function (n, i) {
        n.x = baseX + (i % perRow) * colW;
        n.y = Math.floor(i / perRow) * rowH;
      });
    }
    fitGroups(project);
  }

  /* запасная раскладка по иерархии документа (когда LAYOUT отсутствует) */
  function autolayoutFromTree(project, parents) {
    parents = parents || {};
    var kids = {};
    var roots = [];
    G.all(project).forEach(function (o) {
      var p = parents[o.id];
      if (p && G.find(project, p)) (kids[p] = kids[p] || []).push(o.id);
      else roots.push(o.id);
    });
    var yCur = 0, COL = 380;
    function walk(id, depth) {
      var o = G.find(project, id);
      if (!o) return;
      var isC = o.k === 'frame' || o.k === 'window';
      o.x = depth * COL;
      if (!isC) {
        o.y = yCur;
        yCur += (o.h || 150) + 40;
        return;
      }
      var y0 = yCur;
      yCur += 56;                     // место под заголовок
      var arr = kids[id] || [];
      arr.forEach(function (k) { walk(k, depth + 1); });
      var minx = Infinity, maxx = -Infinity, maxy = -Infinity;
      arr.forEach(function (k) {
        var c = G.find(k); if (!c) return;
        var r = G.fullRect(c);
        minx = Math.min(minx, r.x); maxx = Math.max(maxx, r.x + r.w); maxy = Math.max(maxy, r.y + r.h);
      });
      o.y = y0;
      if (arr.length) {
        o.w = Math.max(300, maxx - o.x + 30);
        o.h = Math.max(160, maxy - y0 + 30);
        yCur = y0 + o.h + 50;
      } else {
        o.h = 220;
        yCur = y0 + 270;
      }
    }
    roots.forEach(function (r) { walk(r, 0); });
    // одиночные ноды без родителя в иерархии уже в roots
    fitGroups(project);
  }

  /* выравнивание выделенных */
  function align(project, ids, mode) {
    var objs = ids.map(function (id) { return G.find(project, id); })
      .filter(function (o) { return o && o.k !== 'link' && !o.locked; });
    if (objs.length < 2) return false;
    var rects = objs.map(function (o) { return G.fullRect(o); });
    var minx = Math.min.apply(null, rects.map(function (r) { return r.x; }));
    var miny = Math.min.apply(null, rects.map(function (r) { return r.y; }));
    var maxx = Math.max.apply(null, rects.map(function (r) { return r.x + r.w; }));
    var maxy = Math.max.apply(null, rects.map(function (r) { return r.y + r.h; }));
    objs.forEach(function (o, i) {
      var r = rects[i];
      if (mode === 'left') o.x = minx;
      else if (mode === 'hcenter') o.x = Math.round((minx + maxx) / 2 - r.w / 2);
      else if (mode === 'right') o.x = maxx - r.w;
      else if (mode === 'top') o.y = miny;
      else if (mode === 'vcenter') o.y = Math.round((miny + maxy) / 2 - r.h / 2);
      else if (mode === 'bottom') o.y = maxy - r.h;
      o.x = Math.round(o.x); o.y = Math.round(o.y);
    });
    return true;
  }

  /* распределение с равными промежутками */
  function distribute(project, ids, axis) {
    var objs = ids.map(function (id) { return G.find(project, id); })
      .filter(function (o) { return o && o.k !== 'link' && !o.locked; });
    if (objs.length < 3) return false;
    var horiz = axis === 'h';
    objs.sort(function (a, b) { return horiz ? a.x - b.x : a.y - b.y; });
    var first = horiz ? objs[0].x : objs[0].y;
    var lastO = objs[objs.length - 1];
    var last = horiz ? lastO.x + lastO.w : lastO.y + lastO.h;
    var total = 0;
    objs.forEach(function (o) { total += horiz ? o.w : o.h; });
    var gap = (last - first - total) / (objs.length - 1);
    var cur = first;
    objs.forEach(function (o) {
      if (horiz) o.x = Math.round(cur);
      else o.y = Math.round(cur);
      cur += (horiz ? o.w : o.h) + gap;
    });
    return true;
  }

  function snapVal(v, grid) {
    grid = grid || 20;
    return Math.round(v / grid) * grid;
  }

  PNS.layout = {
    autolayout: autolayout,
    autolayoutFromTree: autolayoutFromTree,
    fitGroups: fitGroups,
    align: align,
    distribute: distribute,
    snapVal: snapVal
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PNS.layout;
})(typeof window !== 'undefined' ? window : globalThis);
