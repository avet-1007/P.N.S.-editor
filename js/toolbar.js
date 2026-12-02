/* toolbar.js — верхняя панель: инструменты 0–9, файлы, шаблоны, раскладка, вид, автосохранение. */
(function (PNS) {
  'use strict';
  var U = PNS.util, T = PNS.T;

  var bar = null;
  var saveBox = null, saveTxt = null;

  function btn(act, icon, tip, key) {
    return '<button class="tb-btn" data-act="' + act + '" data-tip="' + U.esc(tip) + '"' +
      (key ? ' data-key="' + U.esc(key) + '"' : '') + '>' + PNS.icon(icon) + '</button>';
  }

  function build() {
    var h = '';
    PNS.TOOLS.forEach(function (t) {
      h += '<button class="tb-btn" data-tool="' + t.id + '" data-tip="' + U.esc(T(t.name)) +
        '" data-key="' + t.key + '">' + PNS.icon(t.icon) +
        '<span class="tb-num">' + t.key + '</span>' +
        (t.id === 'link' ? '<span class="tb-drop" data-drop="link">▾</span>' :
          t.id === 'group' ? '<span class="tb-drop" data-drop="group">▾</span>' : '') +
        '</button>';
    });
    h += '<i class="tb-sep"></i>';
    h += btn('undo', 'undo', T('Undo'), 'Ctrl+Z');
    h += btn('redo', 'redo', T('Redo'), 'Ctrl+Y');
    h += '<i class="tb-sep"></i>';
    h += btn('save', 'save', T('Save .pns.md'), 'Ctrl+S');
    h += btn('open', 'open', T('Open file'), 'Ctrl+O');
    h += '<button class="tb-btn" data-act="copy" data-tip="' + T('Copy prompt') + '" data-key="Ctrl+E">' +
      PNS.icon('copy') + '<span class="tb-drop" data-drop="copy">▾</span></button>';
    h += '<i class="tb-sep"></i>';
    h += '<button class="tb-btn" data-act="menu-template" data-tip="' + T('Node templates') + '">' +
      PNS.icon('template') + '<span class="tb-drop">▾</span></button>';
    h += '<button class="tb-btn" data-act="menu-layout" data-tip="' + T('Layout') + '">' +
      PNS.icon('layout') + '<span class="tb-drop">▾</span></button>';
    h += '<button class="tb-btn" data-act="menu-folder" data-tip="' + T('Folder sync') + '">' +
      PNS.icon('folder') + '<span class="tb-drop">▾</span></button>';
    h += '<i class="tb-sep"></i>';
    h += btn('search', 'search', T('Search nodes'), 'Ctrl+F');
    h += btn('minimap', 'minimap', T('Minimap'), '');
    h += btn('focus', 'focus', T('Focus mode'), 'F');
    h += btn('panel', 'panel', T('Left panel'), '');
    h += btn('help', 'help', T('Guide and hotkeys'), '?');
    h += btn('menu-settings', 'gear', T('Settings'), '');
    h += '<span class="tb-spacer"></span>';
    h += '<span class="tb-save" id="tbSave"><span class="dot"></span><span id="saveHint">—</span></span>';
    bar.innerHTML = h;
    saveBox = document.getElementById('tbSave');
    saveTxt = document.getElementById('saveHint');
  }

  function setDisabled(act, off) {
    var el = bar.querySelector('[data-act="' + act + '"]');
    if (el) el.disabled = off;
  }
  function setAct(act, on) {
    var el = bar.querySelector('[data-act="' + act + '"]');
    if (el) el.classList.toggle('active', !!on);
  }

  function render() {
    if (!bar) return;
    var p = PNS.state.project;
    if (!p) return;

    var tools = bar.querySelectorAll('[data-tool]');
    for (var i = 0; i < tools.length; i++) {
      tools[i].classList.toggle('active', tools[i].getAttribute('data-tool') === PNS.state.tool);
    }
    setDisabled('undo', !PNS.state.canUndo());
    setDisabled('redo', !PNS.state.canRedo());

    // текущий тип связи / вид группы — на кнопках со стрелкой
    var lb = bar.querySelector('[data-tool="link"] .tb-num');
    if (lb) lb.textContent = PNS.state.linkType;
    var gb = bar.querySelector('[data-tool="group"] .tb-num');
    if (gb) gb.textContent = PNS.state.groupKind === 'window' ? T('О') : T('Р');

    setAct('minimap', p.settings.minimap !== false);
    setAct('focus', !!PNS.state.focusMode);
    setAct('panel', !PNS.panel.isCollapsed());

    var st = PNS.state.saveStatus;
    if (saveBox) {
      saveBox.classList.toggle('dirty', st === 'dirty');
      saveBox.classList.toggle('err', st === 'err');
      saveTxt.textContent = st === 'dirty' ? T('not saved')
        : st === 'err' ? T('save error')
        : PNS.state.saveTime ? T('saved') + ' ' + U.timeStr(PNS.state.saveTime)
        : T('autosave');
    }
  }

  /* ---------- выпадающие списки ---------- */
  function menuFor(drop, anchor) {
    var r = anchor.getBoundingClientRect();
    var x = r.left, y = r.bottom + 6;

    if (drop === 'link') {
      PNS.ui.menu(x, y, PNS.LINK_TYPES.map(function (t) {
        return {
          label: T(t.name), glyph: true, ic: t.id,
          key: PNS.state.linkType === t.id ? '✓' : '',
          onClick: function () {
            PNS.state.linkType = t.id;
            PNS.bus.emit('linktype');
            render();
          }
        };
      }));
      return;
    }
    if (drop === 'group') {
      PNS.ui.menu(x, y, [
        { label: T('Frame (group)'), ic: 'frame', key: PNS.state.groupKind === 'frame' ? '✓' : '',
          onClick: function () { PNS.state.groupKind = 'frame'; render(); } },
        { label: T('Window'), ic: 'win', key: PNS.state.groupKind === 'window' ? '✓' : '',
          onClick: function () { PNS.state.groupKind = 'window'; render(); } }
      ]);
      return;
    }
    if (drop === 'copy') {
      PNS.ui.menu(x, y, [
        { label: T('Whole project'), ic: 'doc', key: 'Ctrl+E', onClick: function () { PNS.main.copyPrompt('all'); } },
        { label: T('Selection'), ic: 'select', onClick: function () { PNS.main.copyPrompt('selection'); } },
        { label: T('Task mode'), ic: 'task', onClick: function () { PNS.main.copyPrompt('task'); } },
        { sep: true },
        { label: T('Save as file…'), ic: 'save', key: 'Ctrl+Shift+S', onClick: function () { PNS.main.saveFileAs(); } }
      ]);
      return;
    }
    if (drop === 'template') {
      PNS.ui.menu(x, y, PNS.features.TEMPLATES.map(function (t) {
        return { label: T(t.name), ic: 'template', onClick: function () { PNS.features.applyTemplate(t); } };
      }));
      return;
    }
    if (drop === 'layout') {
      PNS.ui.menu(x, y, [
        { label: T('Auto-layout by links'), ic: 'layout', onClick: autolayout },
        { label: T('Fit all'), ic: 'fit', key: 'Home', onClick: function () { PNS.canvas.fitAll(); } },
        { sep: true },
        { label: T('Snap to grid'), ic: 'grid', key: PNS.state.project.settings.snap ? '✓' : '',
          onClick: function () {
            PNS.state.mutate(function () { PNS.state.project.settings.snap = !PNS.state.project.settings.snap; }, T('Grid'));
            PNS.panel.render();
          } }
      ]);
      return;
    }
    if (drop === 'folder') {
      PNS.folder.menu(x, y);
      return;
    }
    if (drop === 'settings') {
      // выбор языка интерфейса
      var langs = [{ header: T('Language') }];
      PNS.i18n.langs.forEach(function (code) {
        langs.push({
          label: PNS.i18n.names[code],
          key: PNS.i18n.get() === code ? '✓' : '',
          onClick: function () { PNS.i18n.setLang(code); }
        });
      });
      PNS.ui.menu(x, y, langs);
      return;
    }
  }

  function autolayout() {
    var p = PNS.state.project;
    PNS.state.mutate(function () { PNS.layout.autolayout(p); }, T('Auto-layout'));
    PNS.nodes.renderAll();
    PNS.links.renderAll();
    if (PNS.minimap) PNS.minimap.render();
    PNS.canvas.fitAll();
    PNS.ui.toast(T('Layout updated'), 'ok');
  }

  /* ---------- действия ---------- */
  function act(a) {
    if (a === 'undo') PNS.state.undo();
    else if (a === 'redo') PNS.state.redo();
    else if (a === 'save') PNS.main.saveFile();
    else if (a === 'open') PNS.main.openFile();
    else if (a === 'copy') PNS.main.copyPrompt('all');
    else if (a === 'search') PNS.main.openSearch();
    else if (a === 'minimap') PNS.minimap.toggle();
    else if (a === 'focus') {
      PNS.state.focusMode = !PNS.state.focusMode;
      PNS.select.applyFilters();
      PNS.bus.emit('view');
      PNS.ui.toast(PNS.state.focusMode ? T('Focus mode on') : T('Focus mode off'));
    }
    else if (a === 'panel') PNS.main.togglePanel();
    else if (a === 'help') PNS.guide.open();
  }

  function onClick(e) {
    var drop = e.target.closest && e.target.closest('[data-drop]');
    if (drop) { e.stopPropagation(); menuFor(drop.getAttribute('data-drop'), drop); return; }
    var tool = e.target.closest && e.target.closest('[data-tool]');
    if (tool) { PNS.tools.setTool(tool.getAttribute('data-tool')); return; }
    var b = e.target.closest && e.target.closest('[data-act]');
    if (!b) return;
    var a = b.getAttribute('data-act');
    if (a.indexOf('menu-') === 0) { menuFor(a.slice(5), b); return; }
    act(a);
  }

  PNS.toolbar = {
    render: render,
    init: function () {
      bar = document.getElementById('toolbar');
      build();
      bar.addEventListener('click', onClick);
      PNS.bus.on('tool', render);
      PNS.bus.on('view', render);
      PNS.bus.on('history', render);
      PNS.bus.on('save', render);
      PNS.bus.on('linktype', render);
      PNS.bus.on('project', render);
      // смена языка — пересобрать надписи панели
      PNS.bus.on('lang', function () { build(); render(); });
      render();
    }
  };
})(window.PNS);
