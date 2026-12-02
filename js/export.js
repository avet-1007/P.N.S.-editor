/* export.js — сборка итогового промпта: весь проект / выделенное / режим задачи (чистый). */
(function (root) {
  'use strict';
  var PNS = root.PNS = root.PNS || {};
  var G = PNS.geom;

  // набор id: выделенное + содержимое групп + предки-контейнеры + связи и заметки между включённым
  function includeFor(project, ids) {
    var map = G.subtreeIds(project, ids);
    var include = {};
    Object.keys(map).forEach(function (id) { include[id] = true; });
    Object.keys(map).forEach(function (id) {
      var obj = G.find(project, id);
      if (!obj) return;
      G.chain(project, id).forEach(function (pid) { include[pid] = true; });
    });
    // заметки, привязанные к включённому
    project.notes.forEach(function (s) {
      if (s.attachTo && include[s.attachTo]) include[s.id] = true;
    });
    // связи, чьи оба конца включены
    project.links.forEach(function (l) {
      if (include[l.from] && include[l.to]) include[l.id] = true;
    });
    return include;
  }

  // соседи по связям на заданной глубине + предки-контейнеры
  function includeTask(project, nodeId, depth) {
    var include = {};
    var target = G.find(project, nodeId);
    if (!target) return include;
    include[nodeId] = true;
    var frontier = [nodeId];
    for (var d = 0; d < (depth || 2); d++) {
      var next = [];
      frontier.forEach(function (id) {
        G.linksOf(project, id).forEach(function (l) {
          var other = l.from === id ? l.to : l.from;
          if (!include[other] && G.find(project, other)) { include[other] = true; next.push(other); }
        });
      });
      frontier = next;
      if (!frontier.length) break;
    }
    // контекст всех групп предков
    Object.keys(include).forEach(function (id) {
      G.chain(project, id).forEach(function (pid) { include[pid] = true; });
    });
    project.notes.forEach(function (s) {
      if (s.attachTo && include[s.attachTo]) include[s.id] = true;
    });
    project.links.forEach(function (l) {
      if (include[l.from] && include[l.to]) include[l.id] = true;
    });
    return include;
  }

  var exp = PNS.export = {
    /* весь проект (без LAYOUT и PRIVATE) */
    all: function (project) {
      return PNS.fmt.buildVisible(project, {}) + '\n';
    },
    /* только выделенное (с контекстом групп) */
    selection: function (project, ids) {
      if (!ids || !ids.length) return exp.all(project);
      var include = includeFor(project, ids);
      return PNS.fmt.buildVisible(project, { include: include }) + '\n';
    },
    /* режим задачи: задача + нод + соседи 1..depth + группы */
    task: function (project, nodeId, taskText, depth) {
      var target = G.find(project, nodeId);
      if (!target) return null;
      var include = includeTask(project, nodeId, depth || 2);
      var body = PNS.fmt.buildVisible(project, {
        include: include, header: false, project: false, glossary: false
      });
      return PNS.fmt.HEADER +
        '\n\nРежим задачи: выполняй только блок «ЗАДАЧА», перечисленные блоки — контекст. Остального проекта здесь нет.' +
        '\n\n## ЗАДАЧА\n' + (taskText || '') + '\n\n' + body + '\n';
    },
    /* файл .pns.md целиком */
    file: function (project) {
      return PNS.fmt.serialize(project);
    },
    tokens: function (text) {
      return PNS.tokens.estimate(text);
    },
    includeFor: includeFor,
    includeTask: includeTask
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = exp;
})(typeof window !== 'undefined' ? window : globalThis);
