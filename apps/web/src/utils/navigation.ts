const ACTIVE_GROUP_STORAGE_KEY = 'squadchoice_active_group_id';

/**
 * Validates an internal redirect query target, rejecting protocol-relative URLs
 * and auth pages to prevent open redirects or login redirect loops.
 */
export function getSafeRedirectTarget(search: string, fallback = '/groups'): string {
  const params = new URLSearchParams(search);
  const redirect = params.get('redirect');
  if (!redirect || !redirect.startsWith('/') || redirect.startsWith('//')) {
    return fallback;
  }
  const pathname = redirect.split('?')[0];
  if (pathname === '/login' || pathname === '/register') {
    return fallback;
  }
  return redirect;
}

export function readStoredActiveGroupId(): string | null {
  try {
    if (
      typeof window === 'undefined' ||
      !window.localStorage ||
      typeof window.localStorage.getItem !== 'function'
    ) {
      return null;
    }
    const raw = window.localStorage.getItem(ACTIVE_GROUP_STORAGE_KEY);
    return raw && raw.trim().length > 0 ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function writeStoredActiveGroupId(groupId: string | null): void {
  try {
    if (
      typeof window === 'undefined' ||
      !window.localStorage ||
      typeof window.localStorage.setItem !== 'function' ||
      typeof window.localStorage.removeItem !== 'function'
    ) {
      return;
    }
    if (groupId && groupId.trim().length > 0) {
      window.localStorage.setItem(ACTIVE_GROUP_STORAGE_KEY, groupId.trim());
    } else {
      window.localStorage.removeItem(ACTIVE_GROUP_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}
