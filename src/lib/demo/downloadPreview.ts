const exportPolicy = [
  "default-src 'none'",
  "script-src 'unsafe-inline' https://cdn.tailwindcss.com",
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  'img-src data:',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function createPreviewDownloadDocument(html: string): string {
  const policy = `<meta http-equiv="Content-Security-Policy" content="${exportPolicy}">`;
  // Install the policy before any generated markup is parsed in the sandbox.
  const content = `<!doctype html>${policy}${html.replace(/^\s*<!doctype\s+html\b[^>]*>/i, '')}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Astras AI website preview</title>
  <style>html,body,iframe{width:100%;height:100%;margin:0;border:0}iframe{display:block}</style>
</head>
<body>
  <iframe title="Website preview" sandbox="allow-scripts" referrerpolicy="no-referrer" srcdoc="${escapeAttribute(content)}"></iframe>
</body>
</html>`;
}

export function downloadPreviewHtml(html: string, filename: string): void {
  const blob = new Blob([createPreviewDownloadDocument(html)], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
