/* i18n.js — интерфейс: четыре языка, по умолчанию английский (en), далее
   армянский (hy), русский (ru) и китайский (zh).
   Ключ перевода — английская строка-исходник: T('Save') вернёт 'Save' (en),
   'Сохранить' (ru), 'Պահել' (hy), '保存' (zh). Для форматных маркеров
   (статусы) ключом может служить сам маркер — тогда en-перевод задаётся
   явно в словаре.
   Словари подключаются фрагментами js/lang/*.js через PNS.i18n.add({...}).
   Смена языка: сохраняется в localStorage ('pns.lang'), статические надписи
   index.html обновляются по [data-i18n], модули перерисовываются по событию
   PNS.bus 'lang'. */
(function (PNS) {
  'use strict';

  var LS_KEY = 'pns.lang';
  var LANGS = ['en', 'hy', 'ru', 'zh'];
  var NAMES = { en: 'English', hy: 'Հայերեն', ru: 'Русский', zh: '中文' };
  var VOICE = { en: 'en-US', hy: 'hy-AM', ru: 'ru-RU', zh: 'zh-CN' };
  var dicts = {};   // lang -> { key: перевод }
  var lang = 'en';

  /* ключ перевода: словарь текущего языка, иначе сам ключ (en) */
  function T(key) {
    var d = dicts[lang];
    var v = d && d[key];
    return v != null ? v : key;
  }

  var i18n = PNS.i18n = {
    langs: LANGS,
    names: NAMES,
    t: T,
    get: function () { return lang; },
    /* язык распознавания речи для текущего интерфейса */
    voiceLang: function () { return VOICE[lang] || 'en-US'; },

    /* подключить словарь: add({ ru: {...}, hy: {...}, zh: {...} }) */
    add: function (tables) {
      for (var l in tables) {
        if (!Object.prototype.hasOwnProperty.call(tables, l)) continue;
        if (!dicts[l]) dicts[l] = {};
        var src = tables[l];
        for (var k in src) {
          if (Object.prototype.hasOwnProperty.call(src, k)) dicts[l][k] = src[k];
        }
      }
    },

    /* статические надписи index.html:
       [data-i18n] → textContent, [data-i18n-ph] → placeholder,
       [data-i18n-title] → title, [data-i18n-tip] → data-tip (подсказки) */
    applyStatic: function () {
      var i, els;
      els = document.querySelectorAll('[data-i18n]');
      for (i = 0; i < els.length; i++) els[i].textContent = T(els[i].getAttribute('data-i18n'));
      els = document.querySelectorAll('[data-i18n-ph]');
      for (i = 0; i < els.length; i++) els[i].placeholder = T(els[i].getAttribute('data-i18n-ph'));
      els = document.querySelectorAll('[data-i18n-title]');
      for (i = 0; i < els.length; i++) els[i].title = T(els[i].getAttribute('data-i18n-title'));
      els = document.querySelectorAll('[data-i18n-tip]');
      for (i = 0; i < els.length; i++) {
        var tip = T(els[i].getAttribute('data-i18n-tip'));
        els[i].setAttribute('data-tip', tip);
        if (els[i].hasAttribute('title')) els[i].title = tip;
      }
    },

    /* применить текущий язык: статика, меню, модули */
    applyLang: function () {
      document.documentElement.setAttribute('lang', lang);
      i18n.applyStatic();
      if (PNS.ui && PNS.ui.closeMenus) PNS.ui.closeMenus();
      PNS.bus.emit('lang', lang);
    },

    /* смена языка: сохранить, обновить статику, перерисовать модули */
    setLang: function (l) {
      if (LANGS.indexOf(l) < 0 || l === lang) return;
      lang = l;
      try { localStorage.setItem(LS_KEY, l); } catch (e) { /* приватный режим */ }
      i18n.applyLang();
    },

    /* читает сохранённый язык; вызывается до первой отрисовки */
    init: function () {
      var saved = null;
      try { saved = localStorage.getItem(LS_KEY); } catch (e) { /* приватный режим */ }
      if (saved && LANGS.indexOf(saved) >= 0) lang = saved;
      document.documentElement.setAttribute('lang', lang);
      // статические надписи — когда DOM готов (скрипты стоят в конце body)
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', i18n.applyStatic);
      } else {
        i18n.applyStatic();
      }
      // язык сменили в другом окне — подхватываем (без повторной записи)
      if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('storage', function (e) {
          if (e.key !== LS_KEY || !e.newValue) return;
          if (LANGS.indexOf(e.newValue) < 0 || e.newValue === lang) return;
          lang = e.newValue;
          i18n.applyLang();
        });
      }
    }
  };

  PNS.T = T;
  i18n.init();
})(window.PNS = window.PNS || {});
