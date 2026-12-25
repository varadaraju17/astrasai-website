'use client';

import { useLayoutEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

export function usesPreviewPolicy(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0].replace(/\/$/, '');
  return pathname === '/demo-preview' || pathname === '/dashboard';
}

export function navigateWithDocumentPolicy(path: string, mode: 'assign' | 'replace' = 'assign') {
  window.location[mode](new URL(path, window.location.href).href);
}

export default function DocumentPolicyBoundary() {
  const pathname = usePathname();
  const documentPolicy = useRef<boolean | null>(null);

  useLayoutEffect(() => {
    if (documentPolicy.current === null) {
      const navigation = window.performance.getEntriesByType('navigation')[0];
      documentPolicy.current = usesPreviewPolicy(
        navigation ? new URL(navigation.name).pathname : pathname
      );
    }
    // An RSC navigation does not install the destination's document CSP.
    if (usesPreviewPolicy(pathname) !== documentPolicy.current) {
      window.location.replace(window.location.href);
    }
  }, [pathname]);

  useLayoutEffect(() => {
    const navigate = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute('download')) return;
      if (anchor.target && anchor.target.toLowerCase() !== '_self') return;

      const destination = new URL(anchor.href);
      if (
        destination.protocol !== window.location.protocol ||
        destination.origin !== window.location.origin ||
        usesPreviewPolicy(destination.pathname) === documentPolicy.current
      )
        return;

      // Keep Link's click handler from starting an RSC navigation across this boundary.
      event.preventDefault();
      window.location.assign(destination.href);
    };

    document.addEventListener('click', navigate, true);
    return () => document.removeEventListener('click', navigate, true);
  }, []);

  return null;
}
