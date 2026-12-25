import type { UserRole } from '@/types';

export function isBootstrapAdmin(verifiedEmail: string | null): boolean {
  if (!verifiedEmail) return false;
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .some((entry) => entry.trim().toLowerCase() === verifiedEmail);
}

export function resolveAccountRole(
  stored: { role?: unknown; adminGrant?: unknown },
  verifiedEmail: string | null
): UserRole {
  const granted = stored.adminGrant === 'explicit' && stored.role === 'admin';
  const bootstrap =
    (stored.adminGrant === undefined || stored.adminGrant === 'bootstrap') &&
    isBootstrapAdmin(verifiedEmail);
  if (verifiedEmail && (granted || bootstrap)) return 'admin';
  return stored.role === 'client' ? 'client' : 'user';
}
