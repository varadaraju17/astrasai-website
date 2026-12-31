(function () {
  'use strict';

  var STORAGE_KEY_MODE = 'astras_shield_mode';
  var STORAGE_KEY_COUNT = 'astras_shield_redacted_count';
  var buttons = Array.prototype.slice.call(document.querySelectorAll('button[data-mode]'));
  var countEl = document.getElementById('count');

  function renderMode(mode) {
    buttons.forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-mode') === mode);
    });
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get([STORAGE_KEY_MODE, STORAGE_KEY_COUNT], function (res) {
      renderMode(res[STORAGE_KEY_MODE] || 'redact');
      if (countEl) countEl.textContent = String(Number(res[STORAGE_KEY_COUNT]) || 0);
    });
  } else {
    renderMode('redact');
  }

  buttons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var mode = btn.getAttribute('data-mode') || 'redact';
      renderMode(mode);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        var obj = {};
        obj[STORAGE_KEY_MODE] = mode;
        chrome.storage.local.set(obj);
      }
    });
  });
})();
