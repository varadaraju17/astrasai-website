export const AUTH_USE_CASES = [
  'Founder / Startup',
  'Business Owner',
  'Agency / Freelancer',
  'Product / Developer',
  'Student / Researcher',
];

export const AUTH_INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#60A5FA] focus-visible:ring-2 focus-visible:ring-[#60A5FA]/30 transition-colors';

export function getSafeRedirectPath(raw: string | null): string {
  if (!raw) return '/dashboard';
  if (raw.startsWith('/') && !raw.startsWith('//') && !/[\\\t\r\n]/.test(raw)) return raw;
  return '/dashboard';
}

export function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw) && /[^a-zA-Z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-400' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-[#60A5FA]' };
  return { score: 4, label: 'Strong', color: 'bg-emerald-400' };
}

export function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : '';
  if (msg.includes('popup-closed-by-user')) return 'Sign-in popup was closed before completing.';
  if (msg.includes('unauthorized-domain')) return 'This domain is not authorized in Firebase Auth.';
  if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (msg.includes('user-not-found')) return 'No account found with this email address.';
  if (msg.includes('email-already-in-use')) {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (msg.includes('weak-password')) return 'Password must be at least 6 characters long.';
  if (msg.includes('invalid-email')) return 'Please enter a valid email address.';
  if (msg.includes('too-many-requests'))
    return 'Too many attempts. Please wait a moment and try again.';
  return msg || 'Sign-in failed. Please try again.';
}
