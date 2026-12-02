/* guide.js — гайд: быстрый старт, горячие клавиши, типы связей, формат PNS. */
(function (PNS) {
  'use strict';
  var U = PNS.util;
  var T = PNS.T;

  function keysBlock(list) {
    return '<div style="display:grid; grid-template-columns:auto 1fr; gap:5px 16px; font-size:12.5px; align-items:baseline">' +
      list.map(function (p) {
        return '<span style="font-family:var(--mono); color:var(--accent); white-space:nowrap">' +
          U.esc(p[0]) + '</span><span>' + p[1] + '</span>';
      }).join('') + '</div>';
  }

  function toolsBlock() {
    return keysBlock(PNS.TOOLS.map(function (t) { return [t.key + ' — ' + T(t.name), T(t.hint)]; }));
  }

  function linksBlock() {
    return keysBlock(PNS.LINK_TYPES.map(function (t) {
      return ['«' + t.id + '»', U.esc(T(t.name))];
    }));
  }

  function hotkeysBlock() {
    return keysBlock([
      ['Ctrl+Z / Ctrl+Y', T('undo / redo')],
      ['Ctrl+C / X / V', T('copy / cut / paste objects')],
      ['Ctrl+D', T('duplicate selection')],
      ['Ctrl+A', T('select all')],
      ['Ctrl+E', T('copy prompt of the whole project')],
      ['Ctrl+S / Ctrl+Shift+S', T('save file / save as…')],
      ['Ctrl+O', T('open .pns.md file')],
      ['Ctrl+F', T('Search nodes')],
      ['Ctrl+G', T('group selection into a frame')],
      ['Tab', T('child node + link')],
      ['T', T('change link type (of selection or default)')],
      ['L', T('lock / unlock')],
      ['F', T('focus mode (neighborhood of the selection)')],
      ['Enter', T('edit selected object')],
      ['Del', T('delete selection')],
      [T('Space + drag'), T('move the map')],
      [T('Mouse wheel'), T('zoom to cursor')],
      ['Home / + / −', T('fit all / zoom in / zoom out')],
      ['?', T('this guide')],
      ['Esc', T('close window, menu or search')]
    ]);
  }

  function formatBlock() {
    return '<div class="hint" style="font-size:12.5px; line-height:1.6">' +
      T('File <b>.pns.md</b> — plain markdown with sections:') + '<br>' +
      '<span style="font-family:var(--mono); color:var(--accent)"># PNS-DOCUMENT</span> — ' + T('header instruction for the AI') + ';<br>' +
      '<span style="font-family:var(--mono); color:var(--accent)">## PROJECT</span> — ' + T('project description') + ';<br>' +
      '<span style="font-family:var(--mono); color:var(--accent)">## GLOSSARY</span> — ' + T('glossary of terms') + ';<br>' +
      '<span style="font-family:var(--mono); color:var(--accent)">### NODE n1: ' + T('Name [STATUS]') + '</span> — ' + T('nodes, inside GROUP/WINDOW') + ';<br>' +
      '<span style="font-family:var(--mono); color:var(--accent)">## NOTES</span> — ' + T('sticky notes') + ', <span style="font-family:var(--mono); color:var(--accent)">## LINKS</span> — ' + T('links of the form') + ' <span style="font-family:var(--mono)">n1 → n2</span>;<br>' +
      '<span style="font-family:var(--mono); color:var(--muted)">&lt;!-- PRIVATE --&gt;</span> ' + T('and') + ' <span style="font-family:var(--mono); color:var(--muted)">&lt;!-- LAYOUT --&gt;</span> — ' + T('editor service blocks: hidden objects and layout. The AI ignores them, copying the prompt does not include them.') +
      '</div>';
  }

  function startBlock() {
    return '<div class="hint" style="font-size:12.5px; line-height:1.65">' +
      '1. ' + T('Describe the project in the left panel — it goes to the top of the prompt.') + '<br>' +
      '2. ' + T('Press <b>1</b> to create nodes: drag out a rectangle or click.') + '<br>' +
      '3. ' + T('Press <b>0</b> to drag from the edge of a node to another — you get a link; the arrow on the link button changes its type.') + '<br>' +
      '4. ' + T('Press <b>3</b> to draw a frame around related nodes — that is the shared context.') + '<br>' +
      '5. ' + T('<b>[[Node name]]</b> in text automatically creates a link; autocomplete suggests names.') + '<br>' +
      '6. ' + T('Press <b>8</b> to check the diagram, <b>9</b> — to view the final prompt, <b>Ctrl+E</b> — to copy it.') + '<br>' +
      '7. ' + T('Everything autosaves in the browser; Ctrl+S — write it to the .pns.md file.') +
      '</div>';
  }

  function flash(el) {
    if (!el) return;
    el.classList.remove('flash-target');
    void el.offsetWidth;
    el.classList.add('flash-target');
    setTimeout(function () { el.classList.remove('flash-target'); }, 3100);
  }

  var guideModal = null;   // открытая модалка гайда (для пересборки при смене языка)
  var langHooked = false;  // защита от двойной подписки на смену языка

  PNS.guide = {
    open: function () {
      if (!langHooked) {
        langHooked = true;
        // при смене языка закрыть открытый гайд и открыть заново на новом языке
        PNS.bus.on('lang', function () {
          if (guideModal) { guideModal.close(); PNS.guide.open(); }
        });
      }
      var body =
        '<div class="p-sec"><div class="p-sec-h">' + T('Quick start') + '</div>' + startBlock() + '</div>' +
        '<div class="p-sec"><div class="p-sec-h">' + T('Tools 0–9') + '</div>' + toolsBlock() + '</div>' +
        '<div class="p-sec"><div class="p-sec-h">' + T('Hotkeys') + '</div>' + hotkeysBlock() + '</div>' +
        '<div class="p-sec"><div class="p-sec-h">' + T('Link types') + '</div>' + linksBlock() + '</div>' +
        '<div class="p-sec"><div class="p-sec-h">' + T('Format PNS') + '</div>' + formatBlock() + '</div>';
      guideModal = PNS.ui.modal({
        title: T('Guide — PNS: Prompt Node System'),
        wide: true,
        body: body,
        buttons: [
          { label: T('Highlight panel'), onClick: function () { flash(document.getElementById('toolbar')); } },
          { label: T('Got it'), kind: 'primary' }
        ],
        onClose: function () { guideModal = null; }
      });
    }
  };
})(window.PNS);
