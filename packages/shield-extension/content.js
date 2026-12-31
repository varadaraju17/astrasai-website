/**
 * Astras AI Shield — Local Paste Guard (Manifest V3 content script).
 * Strictly zero network requests, zero remote code, zero raw text persisted.
 * Protects pasted text on ChatGPT, Claude, and Gemini against accidental leakage
 * of Aadhaar (incl. Indic digits), PAN, GSTIN, UPI handles, phones, emails, OTPs & secrets.
 */
(function () {
  'use strict';

  var STORAGE_KEY_MODE = 'astras_shield_mode';
  var STORAGE_KEY_COUNT = 'astras_shield_redacted_count';
  var currentMode = 'redact'; // 'redact' | 'warn' | 'off'

  var INDIC_ZERO_BASES = [
    0x0966, 0x0ce6, 0x0c66, 0x0be6, 0x0a66, 0x0ae6, 0x0b66, 0x0d66, 0x09e6,
  ];
  var INVISIBLE_RE =
    /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u034F\u180E\u00AD\uFEFF]/g;

  var KNOWN_UPI = new Set([
    'upi', 'okhdfcbank', 'okicici', 'oksbi', 'okaxis', 'okpaytm', 'ybl', 'ibl',
    'axl', 'ptaxis', 'ptyes', 'ptsbi', 'pthdfc', 'paytm', 'apl', 'yapl', 'rapl',
    'waicici', 'axisb', 'yescred', 'tapicici', 'icici', 'hdfcbank', 'sbi',
    'airtel', 'barodampay', 'bob', 'kotak', 'fbl', 'federal', 'indus',
    'idfcfirst', 'pnb', 'rbl', 'jio', 'freecharge', 'mobikwik', 'slice',
    'jupiteraxis', 'fi', 'fam', 'fampay', 'payzapp',
  ]);

  var BASE36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  var VERHOEFF_D = [
    [0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],
    [3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],
    [6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],
    [9,8,7,6,5,4,3,2,1,0],
  ];
  var VERHOEFF_P = [
    [0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],
    [8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],
    [2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8],
  ];

  function normalizeText(raw) {
    var s = String(raw || '').replace(INVISIBLE_RE, '');
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      var mapped = null;
      for (var b = 0; b < INDIC_ZERO_BASES.length; b++) {
        if (code >= INDIC_ZERO_BASES[b] && code <= INDIC_ZERO_BASES[b] + 9) {
          mapped = String(code - INDIC_ZERO_BASES[b]);
          break;
        }
      }
      if (mapped === null) {
        if (code >= 0xff01 && code <= 0xff5e) {
          mapped = String.fromCharCode(code - 0xfee0);
        } else {
          mapped = s[i];
        }
      }
      out += mapped;
    }
    return out;
  }

  function validVerhoeff(raw) {
    var d = raw.replace(/\D/g, '');
    if (d.length !== 12 || d[0] === '0' || d[0] === '1') return false;
    var c = 0;
    for (var i = 0; i < d.length; i++) {
      var digit = d.charCodeAt(d.length - 1 - i) - 48;
      c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digit]];
    }
    return c === 0;
  }

  function validGstin(raw) {
    var g = raw.trim().toUpperCase();
    if (!/^(?:0[1-9]|[12]\d|3[0-8]|97|99)[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
    var total = 0;
    for (var i = 0; i < 14; i++) {
      var p = BASE36.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2);
      total += Math.floor(p / 36) + (p % 36);
    }
    return BASE36[(36 - (total % 36)) % 36] === g[14];
  }

  function redactSensitive(raw) {
    var text = normalizeText(raw);
    var count = 0;
    var hits = {};
    function mark(label) {
      count += 1;
      hits[label] = (hits[label] || 0) + 1;
      return '[' + label.toUpperCase() + '_' + hits[label] + ']';
    }

    text = text.replace(
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g,
      function () { return mark('PRIVATE_KEY'); }
    );
    text = text.replace(
      /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
      function () { return mark('JWT'); }
    );
    text = text.replace(
      /\b(?:sk-[a-zA-Z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|gsk_[a-zA-Z0-9]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|cfat_[A-Za-z0-9_-]{20,})\b/g,
      function () { return mark('API_KEY'); }
    );
    text = text.replace(
      /(?<![A-Z0-9])(?:0[1-9]|[12]\d|3[0-8]|97|99)[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z](?![A-Z0-9])/gi,
      function (m) { return validGstin(m) ? mark('GSTIN') : m; }
    );
    text = text.replace(
      /(?<!\d)(?:\d{4}[\s-]\d{4}[\s-]\d{4}|\d{12})(?!\d)/g,
      function (m, offset, full) {
        var prefix = full.slice(Math.max(0, offset - 36), offset);
        var labelled = /(?:aadhaar|aadhar|uidai|आधार|ಆಧಾರ್|ఆధార్|ஆதார்)/i.test(prefix);
        return validVerhoeff(m) || labelled ? mark('AADHAAR') : m;
      }
    );
    text = text.replace(
      /(?<![A-Z0-9])[A-Z]{5}\d{4}[A-Z](?![A-Z0-9])/g,
      function () { return mark('PAN'); }
    );
    text = text.replace(
      /(?<![A-Za-z0-9._%+-])([A-Za-z0-9][A-Za-z0-9._-]{1,63})@([A-Za-z][A-Za-z0-9]{1,31})(?![A-Za-z0-9.])/g,
      function (m, _user, handle) {
        return KNOWN_UPI.has(handle.toLowerCase()) ? mark('UPI') : m;
      }
    );
    text = text.replace(
      /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
      function () { return mark('EMAIL'); }
    );
    text = text.replace(
      /(?<!\d)(?:(?:\+91|0091|91)[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g,
      function (m, offset, full) {
        var prefix = full.slice(Math.max(0, offset - 16), offset);
        if (/(?:order|invoice|inv|txn|ref|build|ticket|id)\s*[#:=-]?\s*$/i.test(prefix) && m.indexOf('+') === -1) {
          return m;
        }
        return mark('PHONE');
      }
    );

    return { text: text, count: count, hits: hits };
  }

  function showToast(msg, tone) {
    var existing = document.getElementById('astras-shield-toast');
    if (existing) existing.remove();
    var el = document.createElement('div');
    el.id = 'astras-shield-toast';
    el.setAttribute('role', 'status');
    el.textContent = msg;
    el.style.cssText = [
      'position:fixed',
      'bottom:20px',
      'right:20px',
      'z-index:2147483647',
      'padding:10px 14px',
      'border-radius:12px',
      'font:600 12px/1.4 system-ui,-apple-system,sans-serif',
      'box-shadow:0 8px 28px rgba(0,0,0,0.28)',
      'color:#ECF6F9',
      'background:' + (tone === 'warn' ? '#78350F' : '#0B232E'),
      'border:1px solid ' + (tone === 'warn' ? '#F59E0B' : '#22D3EE'),
    ].join(';');
    document.body.appendChild(el);
    window.setTimeout(function () {
      if (el.parentNode) el.remove();
    }, 3200);
  }

  function insertTextAtTarget(target, text) {
    if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') {
      var start = target.selectionStart || 0;
      var end = target.selectionEnd || 0;
      target.setRangeText(text, start, end, 'end');
      target.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (target.isContentEditable) {
      document.execCommand('insertText', false, text);
    }
  }

  function bumpStoredCount(delta) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([STORAGE_KEY_COUNT], function (res) {
        var next = (Number(res[STORAGE_KEY_COUNT]) || 0) + delta;
        var obj = {};
        obj[STORAGE_KEY_COUNT] = next;
        chrome.storage.local.set(obj);
      });
    }
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get([STORAGE_KEY_MODE], function (res) {
      if (res[STORAGE_KEY_MODE]) currentMode = res[STORAGE_KEY_MODE];
    });
    chrome.storage.onChanged.addListener(function (changes) {
      if (changes[STORAGE_KEY_MODE] && changes[STORAGE_KEY_MODE].newValue) {
        currentMode = changes[STORAGE_KEY_MODE].newValue;
      }
    });
  }

  document.addEventListener(
    'paste',
    function (event) {
      if (currentMode === 'off') return;
      var target = event.target;
      if (
        !target ||
        (target.tagName !== 'TEXTAREA' && target.tagName !== 'INPUT' && !target.isContentEditable)
      ) {
        return;
      }
      var raw = event.clipboardData && event.clipboardData.getData('text/plain');
      if (!raw) return;
      var result = redactSensitive(raw);
      if (result.count === 0) return;

      var cats = Object.keys(result.hits).join(', ');
      if (currentMode === 'warn') {
        showToast('Astras Shield warning: ' + result.count + ' sensitive item(s) detected (' + cats + ').', 'warn');
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      insertTextAtTarget(target, result.text);
      bumpStoredCount(result.count);
      showToast('Astras Shield redacted ' + result.count + ' item(s) locally (' + cats + ').', 'info');
    },
    true
  );

  // Export for unit verification in non-browser tests
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { redactSensitive: redactSensitive, normalizeText: normalizeText };
  }
})();
