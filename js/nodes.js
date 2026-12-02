/* nodes.js — ноды, рамки, окна, стикеры: создание и точечная перерисовка DOM. */
(function (PNS) {
  'use strict';
  var U = PNS.util, G = PNS.geom;
  var T = PNS.T;

  var layers = {}, els = {};   // els[id] = element (для окна — тело)
  var barEls = {};             // els окон: планка заголовка

  function esc(s) { return U.esc(s); }

  function wikiExists(title) {
    var p = PNS.state.project, t = String(title || '').trim().toLowerCase();
    for (var i = 0; i < p.nodes.length; i++) {
      if ((p.nodes[i].title || '').trim().toLowerCase() === t) return true;
    }
    return false;
  }
  function mdOpts() {
    return { terms: PNS.state.project.glossary || [], wiki: wikiExists };
  }

  function statusBadge(n) {
    if (!n.status) return '';
    var si = PNS.statusInfo(n.status);
    return '<span class="node-status ' + (si ? si.cls : '') + '">' + esc(T(n.status)) + '</span>';
  }

  /* ---------- Ноды ---------- */
  function nodeHtml(n) {
    var p = PNS.state.project;
    var h = [];
    h.push('<div class="node' +
      (n.collapsed ? ' collapsed' : '') + (n.locked ? ' locked' : '') +
      (n.inPrompt === false ? ' off-prompt' : '') + '" data-id="' + n.id + '"');
    h.push(' style="transform:translate(' + n.x + 'px,' + n.y + 'px);width:' + n.w + 'px' +
      (n.collapsed ? ';height:' + PNS.HEAD_H + 'px'
        : n.autoH === false ? ';height:' + n.h + 'px' : '') + '">');
    if (n.color) h.push('<div class="node-accent" style="background:' + esc(n.color) + '"></div>');
    h.push('<div class="node-head">');
    if (n.readOrder != null) h.push('<span class="node-order">' + n.readOrder + '</span>');
    h.push('<span class="node-title' + (n.title ? '' : ' empty') + '">' + esc(n.title || T('Untitled')) + '</span>');
    h.push(statusBadge(n));
    if (n.locked) h.push('<span class="node-ic" title="' + T('Locked') + '">' + PNS.icon('lock') + '</span>');
    if (n.inPrompt === false) h.push('<span class="node-ic" title="' + T('Not included in AI prompt') + '">' + PNS.icon('eye-off') + '</span>');
    h.push('</div>');
    if (!n.collapsed) {
      var body = PNS.md.render(n.md, mdOpts());
      h.push('<div class="node-body">' + (body || T('<span class="md-empty">empty — double-click to edit</span>')) + '</div>');
      h.push('<span class="node-tok">~' + PNS.tokens.forObject(n) + '</span>');
      h.push('<i class="link-port n" data-port="n"></i><i class="link-port s" data-port="s"></i>' +
             '<i class="link-port w" data-port="w"></i><i class="link-port e" data-port="e"></i>');
    }
    if (!n.locked) h.push('<i class="resize-grip" data-role="resize" data-id="' + n.id + '"></i>');
    h.push('</div>');
    return h.join('');
  }

  /* ---------- Рамки ---------- */
  function frameHtml(g) {
    var kids = G.childrenOf(PNS.state.project, g.id).filter(function (o) { return o.k === 'node'; }).length;
    var h = [];
    h.push('<div class="frame' + (g.collapsed ? ' collapsed' : '') + (g.locked ? ' locked' : '') +
      (g.inPrompt === false ? ' off-prompt' : '') + '" data-id="' + g.id + '"');
    h.push(' style="transform:translate(' + g.x + 'px,' + g.y + 'px);width:' + g.w + 'px;height:' +
      (g.collapsed ? 34 : g.h) + 'px' + (g.collapsed ? ';overflow:hidden' : '') + '">');
    h.push('<div class="frame-title" data-role="title">' +
      '<span class="ft-ic">' + PNS.icon('frame') + '</span>' +
      '<span class="ft-name">' + esc(g.title || T('Frame')) + '</span>' +
      (kids ? '<span class="ft-count">' + kids + T(' nodes.') + '</span>' : '') +
      '</div>');
    h.push('<div class="frame-bar-actions">' +
      '<button class="mini-btn' + (g.inPrompt === false ? ' on' : '') + '" data-act="eye" data-id="' + g.id + '" title="' + T('Included in AI prompt') + '">' +
      PNS.icon(g.inPrompt === false ? 'eye-off' : 'eye') + '</button>' +
      '<button class="mini-btn" data-act="collapse" data-id="' + g.id + '" title="' + T('Collapse/Expand') + '">' +
      PNS.icon(g.collapsed ? 'chevR' : 'chevD') + '</button>' +
      '</div>');
    if (!g.collapsed && g.md && g.md.trim()) {
      h.push('<div class="frame-md">' + PNS.md.render(g.md, mdOpts()) + '</div>');
    }
    if (!g.collapsed && !g.locked) h.push('<i class="resize-grip" data-role="resize" data-id="' + g.id + '"></i>');
    h.push('</div>');
    return h.join('');
  }

  /* ---------- Окна ---------- */
  function winHtml(w) {
    var h = [];
    // тело
    h.push('<div class="win' + (w.collapsed ? ' collapsed' : '') + (w.locked ? ' locked' : '') +
      (w.inPrompt === false ? ' off-prompt' : '') + '" data-id="' + w.id + '"');
    h.push(' style="transform:translate(' + w.x + 'px,' + w.y + 'px);width:' + w.w + 'px;height:' + w.h + 'px">');
    h.push('<div class="win-body" style="height:' + (w.collapsed ? PNS.BAR_H : w.h) + 'px"></div>');
    if (!w.collapsed && !w.locked) h.push('<i class="resize-grip" data-role="resize" data-id="' + w.id + '"></i>');
    h.push('</div>');
    return h.join('');
  }
  function winBarHtml(w) {
    var p = PNS.state.project;
    var kids = G.childrenOf(p, w.id).filter(function (o) { return o.k === 'node'; }).length;
    var h = [];
    h.push('<div class="win-bar' + (w.collapsed ? '' : '') + '" data-id="' + w.id + '" data-role="bar"');
    h.push(' style="transform:translate(' + w.x + 'px,' + w.y + 'px);width:' + w.w + 'px">');
    h.push('<span class="win-title" data-role="wintitle" title="' + T('Double-click to rename') + '">' + esc(w.title || T('Window')) + '</span>');
    h.push('<span class="win-count">' + PNS.icon('eye') + ' ' + kids + T(' nodes.') + '</span>');
    h.push('<div class="win-btns">');
    h.push('<button class="win-btn w-collapse" data-act="w-collapse" data-id="' + w.id + '" title="' + T('Collapse') + '">' + PNS.icon(w.collapsed ? 'chevR' : 'chevD') + '</button>');
    h.push('<button class="win-btn w-clear" data-act="w-clear" data-id="' + w.id + '" title="' + T('Delete everything inside') + '">' + PNS.icon('trash') + '</button>');
    h.push('<button class="win-btn w-close" data-act="w-close" data-id="' + w.id + '" title="' + T('Close window (content remains)') + '">' + PNS.icon('close') + '</button>');
    h.push('</div></div>');
    return h.join('');
  }

  /* ---------- Стикеры ---------- */
  function noteHtml(s) {
    var h = [];
    h.push('<div class="note' + (s.inPrompt === false ? ' off' : '') + (s.locked ? ' locked' : '') +
      '" data-id="' + s.id + '"');
    h.push(' style="transform:translate(' + s.x + 'px,' + s.y + 'px);width:' + s.w + 'px;height:' + s.h + 'px">');
    h.push('<div class="note-text">' + esc(s.md || '') + '</div>');
    if (!s.locked) h.push('<i class="resize-grip" data-role="resize" data-id="' + s.id + '"></i>');
    h.push('<button class="note-eye" data-act="note-eye" data-id="' + s.id + '" title="' + T('Included in AI prompt (goes into prompt as NOTE)') + '">' +
      PNS.icon(s.inPrompt === false ? 'eye-off' : 'eye') + '</button>');
    h.push('</div>');
    return h.join('');
  }

  /* ---------- Перерисовка ---------- */
  function place(el, html, layer, beforeEl) {
    var tmp = document.createElement('div');
    tmp.innerHTML = html;
    var node = tmp.firstChild;
    if (el && el.parentNode) el.parentNode.replaceChild(node, el);
    else layer.insertBefore(node, beforeEl || null);
    return node;
  }

  function createOne(id) {
    var p = PNS.state.project;
    var o = G.find(p, id);
    if (!o) return;
    var layer;
    if (o.k === 'node') {
      layer = layers.objects;
      els[id] = place(els[id], nodeHtml(o), layer);
    } else if (o.k === 'note') {
      layer = layers.objects;
      els[id] = place(els[id], noteHtml(o), layer);
    } else if (o.k === 'frame') {
      els[id] = place(els[id], frameHtml(o), layers.groups);
    } else if (o.k === 'window') {
      els[id] = place(els[id], winHtml(o), layers.groups);
      barEls[id] = place(barEls[id], winBarHtml(o), layers.bars);
    }
  }

  var api = PNS.nodes = {
    init: function () {
      layers.groups = document.getElementById('layerGroups');
      layers.objects = document.getElementById('layerObjects');
      layers.bars = document.getElementById('layerBars');
      PNS.bus.on('lang', function () { PNS.nodes.renderAll(); });
    },
    el: function (id) { return els[id]; },
    bar: function (id) { return barEls[id]; },

    /* полная перерисовка всех объектов */
    renderAll: function () {
      var p = PNS.state.project;
      els = {}; barEls = {};
      layers.groups.innerHTML = '';
      layers.objects.innerHTML = '';
      layers.bars.innerHTML = '';
      // сначала рамки, потом окна (окна выше рамок), бары — отдельным слоем
      p.groups.forEach(function (g) {
        if (g.k === 'frame') els[g.id] = place(null, frameHtml(g), layers.groups);
      });
      p.groups.forEach(function (g) {
        if (g.k === 'window') {
          els[g.id] = place(null, winHtml(g), layers.groups);
          barEls[g.id] = place(null, winBarHtml(g), layers.bars);
        }
      });
      p.nodes.forEach(function (n) { els[n.id] = place(null, nodeHtml(n), layers.objects); });
      p.notes.forEach(function (s) { els[s.id] = place(null, noteHtml(s), layers.objects); });
      api.syncCollapsed();
      api.measure();
      api.renderSelection();
    },

    renderOne: function (id) {
      var o = G.find(PNS.state.project, id);
      if (!o) return;
      createOne(id);
      api.syncCollapsed();
      if (o.k === 'node') {
        var el = els[id];
        // у нода с ручным размером (autoH === false) высоту не трогаем
        if (el && !o.collapsed && o.autoH !== false) {
          var h = el.offsetHeight;
          if (h && Math.abs(h - o.h) > 1) { o.h = h; PNS.state.saveQuiet(); if (PNS.links) PNS.links.updateFor(id); }
        }
      }
      api.renderSelection();
      if (PNS.minimap) PNS.minimap.render();
    },

    /* измерение высоты нодов одним проходом (после массовой перерисовки) */
    measure: function () {
      var p = PNS.state.project, changed = false;
      for (var i = 0; i < p.nodes.length; i++) {
        var n = p.nodes[i], el = els[n.id];
        if (!el || n.collapsed || n.autoH === false) continue;
        var h = el.offsetHeight;
        if (h && Math.abs(h - n.h) > 1) { n.h = h; changed = true; }
      }
      if (changed) PNS.state.saveQuiet();
    },

    /* спрятать содержимое свёрнутых контейнеров */
    syncCollapsed: function () {
      var p = PNS.state.project;
      var hidden = {};
      p.groups.forEach(function (g) {
        if (!g.collapsed) return;
        G.descendants(p, g.id).forEach(function (o) { hidden[o.id] = 1; });
      });
      function apply(list) {
        list.forEach(function (o) {
          var el = els[o.id];
          if (!el) return;
          el.classList.toggle('in-collapsed', !!hidden[o.id]);
        });
      }
      apply(p.nodes); apply(p.notes); apply(p.groups);
      // бары окон: спрятать бары окон, оказавшихся внутри свёрнутого контейнера
      p.groups.forEach(function (g) {
        if (g.k !== 'window') return;
        var bar = barEls[g.id];
        if (bar) bar.classList.toggle('in-collapsed', !!hidden[g.id]);
      });
    },

    /* быстрое обновление позиций при перетаскивании */
    updatePositions: function (ids) {
      ids.forEach(function (id) {
        var o = G.find(PNS.state.project, id);
        var el = els[id];
        if (!o || !el) return;
        el.style.transform = 'translate(' + o.x + 'px,' + o.y + 'px)';
        var bar = barEls[id];
        if (bar) bar.style.transform = 'translate(' + o.x + 'px,' + o.y + 'px)';
      });
    },

    renderSelection: function () {
      var sel = PNS.state.selection;
      var all = PNS.state.project.nodes.concat(PNS.state.project.groups, PNS.state.project.notes);
      for (var i = 0; i < all.length; i++) {
        var el = els[all[i].id];
        if (el) el.classList.toggle('sel', sel.indexOf(all[i].id) >= 0);
        if (all[i].k === 'window' && barEls[all[i].id]) {
          barEls[all[i].id].classList.toggle('sel', sel.indexOf(all[i].id) >= 0);
        }
      }
    },

    setIssues: function (idSet) {
      var all = PNS.state.project.nodes.concat(PNS.state.project.groups, PNS.state.project.notes);
      all.forEach(function (o) {
        var el = els[o.id];
        if (el) el.classList.toggle('issue', !!idSet[o.id]);
        if (o.k === 'window' && barEls[o.id]) barEls[o.id].classList.toggle('issue', !!idSet[o.id]);
      });
    },

    /* затемнение по фильтрам (поиск, теги, фокус-режим) */
    setDim: function (idSet) {
      var all = PNS.state.project.nodes.concat(PNS.state.project.groups, PNS.state.project.notes);
      all.forEach(function (o) {
        var el = els[o.id];
        if (el) el.classList.toggle('dim', !!idSet[o.id]);
        if (o.k === 'window' && barEls[o.id]) barEls[o.id].classList.toggle('dim', !!idSet[o.id]);
      });
    },

    /* свернуть/развернуть с анимацией (окна и рамки) */
    setCollapsed: function (id, val) {
      var p = PNS.state.project;
      var o = G.find(p, id);
      if (!o) return;
      o.collapsed = val;
      var el = els[id];
      if (o.k === 'window' && el) {
        el.classList.toggle('collapsed', val);
        var body = el.querySelector('.win-body');
        if (body) body.style.height = (val ? PNS.BAR_H : o.h) + 'px';
        var bar = barEls[id];
        if (bar) {
          var btn = bar.querySelector('.w-collapse');
          if (btn) btn.innerHTML = PNS.icon(val ? 'chevR' : 'chevD');
        }
      } else if (o.k === 'frame' && el) {
        el.classList.toggle('collapsed', val);
        el.style.height = (val ? 34 : o.h) + 'px';
        var cbtn = el.querySelector('[data-act="collapse"]');
        if (cbtn) cbtn.innerHTML = PNS.icon(val ? 'chevR' : 'chevD');
        var md = el.querySelector('.frame-md');
        if (md) md.style.display = val ? 'none' : '';
      } else {
        createOne(id);
      }
      api.syncCollapsed();
      if (PNS.links) PNS.links.animateAnchors(id);
      if (PNS.minimap) PNS.minimap.render();
    },

    flash: function (id) {
      var el = els[id] || barEls[id];
      if (!el) return;
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
      setTimeout(function () { el.classList.remove('flash'); }, 1900);
    },

    clearAll: function () {
      els = {}; barEls = {};
      layers.groups.innerHTML = '';
      layers.objects.innerHTML = '';
      layers.bars.innerHTML = '';
    }
  };
})(window.PNS);
