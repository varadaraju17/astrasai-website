(function () {
  var script = document.currentScript;
  if (!script) return;
  var widgetId = script.getAttribute('data-widget');
  if (!widgetId) return;
  var origin = new URL(script.src).origin;
  var rawColor = (script.getAttribute('data-color') || '').trim();
  var color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#0C7C92';

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Open AI Support Chat');
  btn.style.cssText =
    'position:fixed;bottom:20px;right:20px;z-index:2147483000;width:54px;height:54px;border-radius:9999px;border:none;cursor:pointer;color:#fff;font-size:22px;box-shadow:0 12px 30px rgba(7,33,43,.28);';
  btn.style.backgroundColor = color;
  btn.textContent = '💬';

  var frameWrap = document.createElement('div');
  frameWrap.style.cssText =
    'position:fixed;bottom:84px;right:20px;z-index:2147483000;width:360px;max-width:calc(100vw - 32px);height:540px;max-height:calc(100vh - 110px);border-radius:20px;overflow:hidden;border:1px solid rgba(15,23,42,.12);box-shadow:0 20px 50px rgba(15,23,42,.22);display:none;background:#ffffff;';

  var iframe = document.createElement('iframe');
  iframe.title = 'Astras AI Support Assistant';
  iframe.src = origin + '/widget/' + encodeURIComponent(widgetId);
  iframe.style.cssText = 'width:100%;height:100%;border:0;';
  iframe.setAttribute('sandbox', 'allow-scripts allow-forms');
  frameWrap.appendChild(iframe);

  btn.addEventListener('click', function () {
    frameWrap.style.display = frameWrap.style.display === 'none' ? 'block' : 'none';
  });

  document.body.appendChild(frameWrap);
  document.body.appendChild(btn);
})();
