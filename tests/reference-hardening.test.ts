import { describe, expect, it, vi } from 'vitest';
import { isPrivateIp, normalizeReferenceUrl, pinnedAddressLookup } from '@/lib/demo/urlSafety';

describe('reference destination pinning', () => {
  it('returns the vetted address in both Node lookup callback forms', () => {
    const lookup = pinnedAddressLookup('2001:4860::8888', 6);
    const callback = vi.fn();
    lookup('fixture.example', { all: true }, callback);
    expect(callback).toHaveBeenCalledWith(null, [{ address: '2001:4860::8888', family: 6 }]);
    lookup('fixture.example', { all: false }, callback);
    expect(callback).toHaveBeenLastCalledWith(null, '2001:4860::8888', 6);
  });

  it('accepts public IPv6 syntax and rejects special-use address ranges', () => {
    expect(normalizeReferenceUrl('https://[2001:4860::8888]/').invalid).toBe(false);
    expect(isPrivateIp('2001:4860::8888')).toBe(false);
    for (const address of [
      '192.0.2.1',
      '198.51.100.1',
      '203.0.113.1',
      '2001:db8::1',
      '2002::1',
      'fec0::1',
    ]) {
      expect(isPrivateIp(address)).toBe(true);
    }
  });
});
