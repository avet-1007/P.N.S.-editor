/* validate.js — проверка схемы (чистая функция, без сети). */
(function (root) {
  'use strict';
  var PNS = root.PNS = root.PNS || {};
  var G = PNS.geom;
  // чистый модуль: в Node PNS.T может отсутствовать — тогда ключ возвращается как есть
  var T = PNS.T || function (s) { return s; };

  var DIR_FWD = { '→': 1, '⊂': 1, '⇢': 1, '⇒': 1 };   // from → to
  var AMBIGUOUS = { '⇢': 1, '⊥': 1, '≈': 1 };           // требуют подписи
  var CYCLE_OK = /цикл|петл|зацикл|loop/i;

  function title(project, id) {
    var o = G.find(project, id);
    if (!o) return id;
    return o.title || (o.k === 'note' ? T('sticky note') : T('Untitled'));
  }

  function validate(project) {
    var issues = [];
    function add(code, sev, objId, msg) {
      issues.push({ code: code, sev: sev, objId: objId, msg: msg, title: title(project, objId) });
    }

    var nodes = project.nodes, links = project.links;

    /* 1. нод без связей и вне групп */
    nodes.forEach(function (n) {
      if (G.linksOf(project, n.id).length === 0 && !G.ownerOf(project, n)) {
        add('isolated', 'warn', n.id, '«' + title(project, n.id) + '»' + T(' — no links and outside frames: unclear what it belongs to.'));
      }
    });

    /* 2. пустой нод / без названия */
    nodes.forEach(function (n) {
      var empty = !(n.md && n.md.trim()) && !(n.title && n.title.trim());
      if (empty) add('empty', 'err', n.id, T('Empty node: no title and no content.'));
      else if (!(n.title && n.title.trim())) add('noTitle', 'warn', n.id, T('Node without a title — it will be missing from the section heading.'));
    });

    /* 3. противоречия между парыми связями */
    var pairs = {};
    links.forEach(function (l) {
      var key = l.from < l.to ? l.from + '|' + l.to : l.to + '|' + l.from;
      (pairs[key] = pairs[key] || []).push(l);
    });
    Object.keys(pairs).forEach(function (key) {
      var arr = pairs[key];
      var types = {};
      arr.forEach(function (l) { types[l.type] = 1; });
      var names = arr.map(function (l) { return title(project, l.from) + ' — ' + title(project, l.to); });
      if (types['='] && types['≠']) {
        add('contradiction', 'err', arr[0].from,
          T('Contradiction: ') + '«' + names[0] + '»' + T(' is linked both as «=» and as «≠».'));
      }
      if ((types['→'] && types['←']) || (types['⇒'] && types['←'])) {
        add('contradiction', 'err', arr[0].from,
          T('Arrows in both directions between ') + '«' + names[0] + '»' + T(' — where an «⇒» order or a single directed link is needed.'));
      }
    });

    /* 4. цикл из стрелок/порядка без пояснения */
    var adj = {};
    var directed = [];
    links.forEach(function (l) {
      var u = null, v = null;
      if (DIR_FWD[l.type]) { u = l.from; v = l.to; }
      else if (l.type === '←') { u = l.to; v = l.from; }
      if (u == null) return;
      directed.push(l);
      (adj[u] = adj[u] || []).push({ to: v, link: l });
    });
    var seen = {}, stack = {}, cycles = [];
    function dfs(u, path) {
      seen[u] = 1; stack[u] = 1;
      var outs = adj[u] || [];
      for (var i = 0; i < outs.length; i++) {
        var v = outs[i].to;
        if (stack[v]) {
          var idx = path.indexOf(v);
          if (idx >= 0) cycles.push(path.slice(idx).concat([v]));
        } else if (!seen[v]) {
          dfs(v, path.concat([v]));
        }
      }
      stack[u] = 0;
    }
    nodes.forEach(function (n) { if (!seen[n.id]) dfs(n.id, [n.id]); });
    cycles.forEach(function (cyc) {
      var ids = {};
      cyc.forEach(function (id) { ids[id] = 1; });
      var explained = cyc.some(function (id) {
        var o = G.find(project, id);
        return o && o.md && CYCLE_OK.test(o.md);
      });
      if (!explained) {
        directed.forEach(function (l) {
          if (ids[l.from] && ids[l.to] && l.label && CYCLE_OK.test(l.label)) explained = true;
        });
      }
      if (!explained) {
        var chain = cyc.map(function (id) { return title(project, id); }).join(' → ');
        add('cycle', 'err', cyc[0], T('Cycle of directed links without explanation: ') + chain + T('. Describe the loop in the node text or add a label.'));
      }
    });

    /* 5. больше 7 связей */
    nodes.forEach(function (n) {
      var cnt = G.linksOf(project, n.id).length;
      if (cnt > 7) add('tooManyLinks', 'warn', n.id, T('The node «') + title(project, n.id) + T('» has ') + cnt + T(' links (over 7) — AI has trouble tracking it.'));
    });

    /* 6. глубина вложенных групп > 3 */
    project.groups.forEach(function (g) {
      var d = G.depth(project, g.id);
      if (d > 3) add('deepGroup', 'warn', g.id, T('Nesting of «') + g.title + T('» — level ') + d + T(' (over 3).'));
    });

    /* 7. слишком длинный текст нода */
    var limit = (project.settings && project.settings.tokLimit) || 800;
    nodes.forEach(function (n) {
      var t = PNS.tokens.forObject(n);
      if (t > limit) add('longNode', 'warn', n.id, T('Node «') + title(project, n.id) + T('» — ~') + t + T(' tokens (threshold ') + limit + T('). Split it into parts.'));
    });

    /* 8. связь без подписи у неоднозначного типа */
    links.forEach(function (l) {
      if (AMBIGUOUS[l.type] && !(l.label && l.label.trim())) {
        add('ambiguousLink', 'warn', l.from,
          T('Link ') + l.from + ' ' + l.type + ' ' + l.to + T(' has no label — the type ') + '«' + l.type + '»' + T(' is ambiguous, add a clarification.'));
      }
    });

    /* 9. одинаковые названия */
    var byTitle = {};
    nodes.forEach(function (n) {
      var t = (n.title || '').trim().toLowerCase();
      if (!t) return;
      (byTitle[t] = byTitle[t] || []).push(n);
    });
    Object.keys(byTitle).forEach(function (t) {
      var arr = byTitle[t];
      if (arr.length > 1) {
        add('duplicateTitle', 'warn', arr[0].id,
          T('Duplicate title ') + '«' + arr[0].title + '»' + T(' for ') + arr.length + T(' nodes (') +
          arr.map(function (n) { return n.id; }).join(', ') + T(') — [[...]] links become ambiguous.'));
      }
    });

    /* 10. [[ссылка]] на несуществующий нод */
    var titles = {};
    nodes.forEach(function (n) { if (n.title) titles[n.title.trim().toLowerCase()] = n.id; });
    nodes.forEach(function (n) {
      var re = /\[\[([^\]\n]+)\]\]/g, m;
      while ((m = re.exec(n.md || '')) !== null) {
        var t = m[1].trim().toLowerCase();
        if (!titles[t]) {
          add('badWiki', 'warn', n.id, T('Link «[[') + m[1].trim() + T(']]» in ') + '«' + title(project, n.id) + '»' + T(' points to a missing node.'));
        }
      }
    });

    /* 11. термин словаря без определения */
    (project.glossary || []).forEach(function (g) {
      if (!(g.def && g.def.trim())) {
        issues.push({
          code: 'emptyTerm', sev: 'warn', objId: null,
          msg: T('Term ') + '«' + g.term + '»' + T(' is in the glossary but has no definition.'),
          title: g.term
        });
      }
    });

    /* 12. конфликт статусов: НЕ ТРОГАТЬ зависит от ИДЕЯ */
    nodes.forEach(function (n) {
      if (n.status !== 'НЕ ТРОГАТЬ') return;
      G.linksOf(project, n.id).forEach(function (l) {
        var otherId = l.from === n.id ? l.to : l.from;
        var other = G.find(project, otherId);
        if (!other || other.status !== 'ИДЕЯ') return;
        if (l.type === '→' || l.type === '⇢' || l.type === '⇒' || l.type === '⊂' ||
            (l.type === '←' && l.from === n.id)) {
          add('statusConflict', 'err', n.id,
            T('Status conflict: [') + n.status + '] «' + title(project, n.id) + T('» depends on [') + other.status + '] «' + title(project, other.id) + '».');
        }
      });
    });

    /* связи-сироты */
    links.forEach(function (l) {
      if (!G.find(project, l.from) || !G.find(project, l.to)) {
        add('danglingLink', 'err', l.from, T('Link ') + l.id + T(' refers to a missing object.'));
      }
    });

    /* итоговая оценка риска */
    var errs = issues.filter(function (i) { return i.sev === 'err'; }).length;
    var risk = (errs >= 3 || issues.length >= 9) ? 'high' : (errs >= 1 || issues.length >= 4) ? 'mid' : 'low';
    return { issues: issues, risk: risk, errors: errs, warnings: issues.length - errs };
  }

  var api = { validate: validate, RISK: { low: 'низкий', mid: 'средний', high: 'высокий' } };
  PNS.validate = api;

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
