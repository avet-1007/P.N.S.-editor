/* links.js — связи: кривые, типы, стрелки, подписи, reroute, свёрнутые окна. */
(function (PNS) {
  'use strict';
  var U = PNS.util, G = PNS.geom;
  var T = PNS.T;
  var linkRoot, defs;
  var recs = {};            // id -> {g, hit, path, path2, glyph, label, labelText, pts}
  var issueSet = {};
  var GLYPH = { '≈': '≈', '≠': '≠', '⊂': '⊂', '⊥': '⊥' };
  var COLORS = { def: '#9a938c', sel: '#d97757', iss: '#c75b5b' };

  function r(v) { return Math.round(v * 10) / 10; }

  /* разбор SVG-разметки в узел: HTML-парсер сам применяет пространство имён SVG,
     поэтому литералы URL не нужны (и это не сетевые адреса) */
  function svgNode(html) {
    var d = document.createElement('div');
    d.innerHTML = '<svg>' + html + '</svg>';
    return d.firstChild.firstChild;
  }

  /* ---------- маркеры-стрелки ---------- */
  function marker(id, color, open) {
    return '<marker id="' + id + '" viewBox="0 0 10 10" refX="8.6" refY="5" ' +
      'markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">' +
      (open
        ? '<path d="M1.5 1.5 8.5 5 1.5 8.5" fill="none" stroke="' + color + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'
        : '<path d="M0.8 0.8 9.2 5 0.8 9.2Z" fill="' + color + '"/>') +
      '</marker>';
  }
  function buildDefs() {
    var html = '';
    ['def', 'sel', 'iss'].forEach(function (k) {
      html += marker('a-' + k, COLORS[k], false);
      html += marker('o-' + k, COLORS[k], true);
    });
    defs.innerHTML = html;
  }

  /* ---------- геометрия ---------- */
  function collapsedAnc(p, obj) {
    if ((obj.k === 'frame' || obj.k === 'window') && obj.collapsed) return obj;
    var chain = G.chain(p, obj.id);
    for (var i = 0; i < chain.length; i++) {
      var g = G.find(p, chain[i]);
      if (g && g.collapsed) return g;
    }
    return null;
  }
  function barPoint(barR, side) {
    return side === 'right'
      ? { x: barR.x + barR.w, y: barR.y + barR.h / 2 }
      : { x: barR.x, y: barR.y + barR.h / 2 };
  }

  function linkGeom(link) {
    var p = PNS.state.project;
    var A = G.find(p, link.from), B = G.find(p, link.to);
    if (!A || !B) return { hidden: true };
    var ca = collapsedAnc(p, A), cb = collapsedAnc(p, B);
    if (ca && cb && ca.id === cb.id) return { hidden: true };   // оба внутри одного свёрнутого окна
    var ra = G.rect(p, A), rb = G.rect(p, B);
    // стороны выбираем: явная (fs/ts — откуда протянули) либо обращённая к паре концов;
    // концы всегда в ЦЕНТРЕ стороны — кривая выходит и входит строго по нормали к ребру
    var sa = link.fs || G.facingSide(ra, G.center(rb));
    var sb = link.ts || G.facingSide(rb, G.center(ra));
    var a = ca ? barPoint(G.rect(p, ca), G.endpointSide(link, A.id)) : G.sidePt(ra, sa);
    var b = cb ? barPoint(G.rect(p, cb), G.endpointSide(link, B.id)) : G.sidePt(rb, sb);
    if (ca) sa = G.endpointSide(link, A.id) === 'left' ? 'w' : 'e';
    if (cb) sb = G.endpointSide(link, B.id) === 'left' ? 'w' : 'e';
    if (ca && cb && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2) return { hidden: true };
    return { hidden: false, a: a, b: b, sa: sa, sb: sb };
  }

  /* Контрольные точки вдоль нормалей сторон: выходим из центра стороны a
     наружу по её нормали и входим в центр стороны b снаружи по её нормали —
     стрелка всегда смотрит точно в ребро, как в вертикальных, так и в
     горизонтальных и «обратных» соединениях. */
  function ctrlOf(a, b, sa, sb) {
    var d = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
    var k = Math.max(46, Math.min(150, d * 0.42));
    var na = G.sideNormal(sa || 'e'), nb = G.sideNormal(sb || 'w');
    return { x: a.x + na.x * k, y: a.y + na.y * k, xx: b.x + nb.x * k, xy: b.y + nb.y * k };
  }
  function baseD(a, b, points, sa, sb) {
    if (points && points.length) return null;   // через reroute-точки
    var c = ctrlOf(a, b, sa, sb);
    return 'M' + r(a.x) + ',' + r(a.y) + ' C' + r(c.x) + ',' + r(c.y) + ' ' + r(c.xx) + ',' + r(c.xy) + ' ' + r(b.x) + ',' + r(b.y);
  }
  function bezierSamples(a, b, points, n, sa, sb) {
    n = n || 20;
    if (points && points.length) return smoothSamples([a].concat(points, [b]), 6);
    var c = ctrlOf(a, b, sa, sb);
    var p1 = { x: c.x, y: c.y }, p2 = { x: c.xx, y: c.xy };
    var out = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n, mt = 1 - t;
      out.push({
        x: mt * mt * mt * a.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * b.x,
        y: mt * mt * mt * a.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * b.y
      });
    }
    return out;
  }
  function smoothSamples(pts, perSeg) {
    var out = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || pts[i + 1];
      for (var s = 0; s < perSeg; s++) {
        var t = s / perSeg, t2 = t * t, t3 = t2 * t;
        out.push({
          x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
        });
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function smoothThrough(pts) {
    if (pts.length < 2) return '';
    var d = 'M' + r(pts[0].x) + ',' + r(pts[0].y);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || pts[i + 1];
      var c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
      var c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
      d += ' C' + r(c1x) + ',' + r(c1y) + ' ' + r(c2x) + ',' + r(c2y) + ' ' + r(p2.x) + ',' + r(p2.y);
    }
    return d;
  }
  // смещение образца кривой по нормали: fn(t) -> пиксели
  function offsetD(samples, fn) {
    var pts = samples.map(function (pt, i) {
      var t = i / (samples.length - 1);
      var prev = samples[Math.max(0, i - 1)], next = samples[Math.min(samples.length - 1, i + 1)];
      var tx = next.x - prev.x, ty = next.y - prev.y;
      var len = Math.sqrt(tx * tx + ty * ty) || 1;
      var off = fn(t);
      return { x: pt.x - (ty / len) * off, y: pt.y + (tx / len) * off };
    });
    return smoothThrough(pts);
  }
  function constFn(v) { return function () { return v; }; }
  function waveFn(t) { return Math.sin(t * Math.PI * 3) * 3.4; }

  /* ---------- DOM ---------- */
  function ensureRec(link) {
    if (recs[link.id]) return recs[link.id];
    var g = svgNode(
      '<g class="link-g" data-id="' + link.id + '">' +
      '<path class="link-hit" data-r="hit"></path>' +
      '<path class="link-path" data-r="p1"></path>' +
      '<path class="link-path link-2" data-r="p2" style="display:none"></path>' +
      '<text class="link-glyph" data-r="glyph"></text>' +
      '<g class="link-label" data-r="label" style="display:none">' +
      '<rect rx="4" data-r="rect"></rect><text data-r="text"></text></g>' +
      '<g data-r="pts"></g>' +
      '</g>');
    function q(role) { return g.querySelector('[data-r="' + role + '"]'); }
    linkRoot.appendChild(g);
    var rec = recs[link.id] = {
      g: g, hit: q('hit'), path: q('p1'), path2: q('p2'), glyph: q('glyph'),
      label: q('label'), rect: q('rect'), text: q('text'), ptsG: q('pts')
    };
    return rec;
  }

  function stateKey(id) {
    if (PNS.state.isSelected(id)) return 'sel';
    if (issueSet[id]) return 'iss';
    return 'def';
  }
  function setMarkers(path, type, key) {
    var s = null, e = null;
    if (type === '→' || type === '⊂' || type === '⇢') e = 'url(#a-' + key + ')';
    else if (type === '←') s = 'url(#a-' + key + ')';
    else if (type === '↔') { s = 'url(#a-' + key + ')'; e = 'url(#a-' + key + ')'; }
    else if (type === '⇒') e = 'url(#o-' + key + ')';
    if (s) path.setAttribute('marker-start', s); else path.removeAttribute('marker-start');
    if (e) path.setAttribute('marker-end', e); else path.removeAttribute('marker-end');
  }

  function renderOne(id) {
    var p = PNS.state.project;
    var link = G.find(p, id);
    if (!link || link.k !== 'link') return;
    var rec = ensureRec(link);
    var geo = linkGeom(link);
    if (geo.hidden) { rec.g.style.display = 'none'; return; }
    rec.g.style.display = '';

    var type = link.type;
    var pts = link.points && link.points.length ? link.points : null;
    var d;
    if (type === '=') {
      var sm = bezierSamples(geo.a, geo.b, pts, 20, geo.sa, geo.sb);
      d = offsetD(sm, constFn(2.6));
      rec.path2.style.display = '';
      rec.path2.setAttribute('d', offsetD(sm, constFn(-2.6)));
    } else if (type === '≈') {
      var sm2 = bezierSamples(geo.a, geo.b, pts, 24, geo.sa, geo.sb);
      d = offsetD(sm2, waveFn);
      rec.path2.style.display = 'none';
    } else {
      d = baseD(geo.a, geo.b, pts, geo.sa, geo.sb) || smoothThrough([geo.a].concat(pts || [], [geo.b]));
      rec.path2.style.display = 'none';
    }
    rec.path.setAttribute('d', d);
    rec.hit.setAttribute('d', d);
    if (type === '⇢') rec.path.setAttribute('stroke-dasharray', '7 5');
    else rec.path.removeAttribute('stroke-dasharray');

    var key = stateKey(link.id);
    setMarkers(rec.path, type, key);
    rec.g.classList.toggle('sel', key === 'sel');
    rec.g.classList.toggle('issue', key === 'iss');

    // позиции по длине кривой
    try {
      var len = rec.path.getTotalLength();
      var gl = GLYPH[type];
      if (gl && len > 10) {
        var gp = rec.path.getPointAtLength(len * 0.3);
        rec.glyph.textContent = gl;
        rec.glyph.setAttribute('x', r(gp.x));
        rec.glyph.setAttribute('y', r(gp.y));
        rec.glyph.style.display = '';
      } else rec.glyph.style.display = 'none';

      if (link.label && len > 10) {
        var lp = rec.path.getPointAtLength(len * 0.5);
        var disp = link.label.length > 32 ? link.label.slice(0, 31) + '…' : link.label;
        rec.text.textContent = disp;
        var w = disp.length * 7 + 14;
        rec.rect.setAttribute('x', r(-w / 2));
        rec.rect.setAttribute('y', '-9');
        rec.rect.setAttribute('width', r(w));
        rec.rect.setAttribute('height', '18');
        rec.label.setAttribute('transform', 'translate(' + r(lp.x) + ',' + r(lp.y) + ')');
        rec.label.style.display = '';
        rec.label.setAttribute('data-id', link.id);
      } else {
        rec.label.style.display = 'none';
        rec.label.removeAttribute('data-id');
      }
    } catch (e) { /* кривая ещё не в DOM */ }

    // reroute-точки — только у выделенной связи
    if (PNS.state.isSelected(link.id) && pts) {
      var chtml = '';
      pts.forEach(function (pt, i) {
        chtml += '<circle class="reroute-pt" cx="' + r(pt.x) + '" cy="' + r(pt.y) + '" r="5"' +
          ' data-role="reroute" data-id="' + link.id + '" data-i="' + i + '"></circle>';
      });
      rec.ptsG.innerHTML = chtml;
    } else {
      rec.ptsG.innerHTML = '';
    }
  }

  /* стиль (классы/стрелки) без пересчёта геометрии */
  function applyState(id) {
    var p = PNS.state.project;
    var link = G.find(p, id);
    var rec = recs[id];
    if (!link || !rec || rec.g.style.display === 'none') return;
    var key = stateKey(id);
    setMarkers(rec.path, link.type, key);
    rec.g.classList.toggle('sel', key === 'sel');
    rec.g.classList.toggle('issue', key === 'iss');
    if (link.points && link.points.length) renderOne(id);
  }

  var api = PNS.links = {
    init: function () {
      linkRoot = document.getElementById('linkRoot');
      defs = document.getElementById('linkDefs');
      buildDefs();
      PNS.bus.on('lang', function () { PNS.links.renderAll(); });
    },
    renderAll: function () {
      var p = PNS.state.project;
      linkRoot.innerHTML = '';
      recs = {};
      p.links.forEach(function (l) { renderOne(l.id); });
      api.setDim({});
    },
    renderOne: renderOne,
    updateFor: function (id) {
      var p = PNS.state.project;
      for (var i = 0; i < p.links.length; i++) {
        var l = p.links[i];
        if (l.from === id || l.to === id) renderOne(l.id);
      }
    },
    updateMany: function (ids) {
      var set = {};
      ids.forEach(function (id) { set[id] = 1; });
      var p = PNS.state.project;
      for (var i = 0; i < p.links.length; i++) {
        var l = p.links[i];
        if (set[l.from] || set[l.to]) renderOne(l.id);
      }
    },
    /* якоря плавно доезжают до планки во время анимации сворачивания */
    animateAnchors: function (id) {
      var p = PNS.state.project;
      var set = {};
      set[id] = 1;
      G.descendants(p, id).forEach(function (o) { set[o.id] = 1; });
      var t0 = performance.now();
      function step(t) {
        api.updateMany(Object.keys(set));
        if (t - t0 < 380) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    },
    renderSelection: function () {
      var p = PNS.state.project;
      p.links.forEach(function (l) { applyState(l.id); });
    },
    setIssues: function (idSet) {
      issueSet = idSet || {};
      var p = PNS.state.project;
      p.links.forEach(function (l) { applyState(l.id); });
    },
    setDim: function (idSet) {
      var p = PNS.state.project;
      p.links.forEach(function (l) {
        var rec = recs[l.id];
        if (!rec) return;
        var dim = !!(idSet[l.from] || idSet[l.to]);
        rec.g.classList.toggle('dim', dim);
      });
    },
    geom: linkGeom,
    /* точка на кривой связи (t: 0..1) — для подписей и редактирования */
    pointAt: function (id, t) {
      var rec = recs[id];
      if (!rec) return null;
      try {
        var len = rec.path.getTotalLength();
        if (!len) return null;
        return rec.path.getPointAtLength(len * (t == null ? 0.5 : t));
      } catch (e) { return null; }
    },
    /* призрак связи при перетаскивании */
    ghost: (function () {
      var el = null, from = null, fromSide = null;
      // сторона конечной точки, обращённая назад к началу (для плавного входа)
      function awaySide(a, b) {
        var dx = b.x - a.x, dy = b.y - a.y;
        if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'w' : 'e';
        return dy > 0 ? 'n' : 's';
      }
      return {
        start: function (pt, side) {
          from = pt;
          fromSide = side || 'e';
          if (!el) {
            el = svgNode('<path class="link-drag"></path>');
            linkRoot.appendChild(el);
          }
        },
        move: function (pt) {
          if (!el || !from) return;
          el.setAttribute('d', baseD(from, pt, null, fromSide, awaySide(from, pt)) ||
            ('M' + from.x + ',' + from.y + ' L' + pt.x + ',' + pt.y));
        },
        end: function () {
          if (el && el.parentNode) el.parentNode.removeChild(el);
          el = null; from = null; fromSide = null;
        }
      };
    })(),
    clear: function () {
      linkRoot.innerHTML = '';
      recs = {};
    }
  };
})(window.PNS);
