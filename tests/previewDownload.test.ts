import { describe, expect, it } from 'vitest';
import { createPreviewDownloadDocument } from '@/lib/demo/downloadPreview';

describe('preview HTML export', () => {
  it('isolates generated markup in the iframe without granting same-origin access', () => {
    const file = createPreviewDownloadDocument(
      '<!doctype html><html><head><script>window.previewReady = true;</script></head>' +
        '<body><p title="Quote &amp; text">Preview</p></body></html>'
    );

    expect(file).toContain('sandbox="allow-scripts" referrerpolicy="no-referrer"');
    expect(file).not.toContain('allow-same-origin');
    expect(file).not.toContain('<script>');
    expect(file).toContain('&lt;script&gt;window.previewReady = true;&lt;/script&gt;');
    expect(file).toContain('title=&quot;Quote &amp;amp; text&quot;');
    expect(file.indexOf('Content-Security-Policy')).toBeLessThan(file.indexOf('&lt;script&gt;'));
    expect(file).toContain("default-src 'none'");
  });
});
