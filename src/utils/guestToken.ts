const GUEST_CART_STORAGE_KEY = 'sactechmart_guest_cart_token';

function generateRawToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${crypto.randomUUID()}-${crypto.randomUUID()}`;
  }
  const randomPart = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  return `guest-${Date.now().toString(36)}-${randomPart}`;
}

export function getExistingGuestToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = window.localStorage.getItem(GUEST_CART_STORAGE_KEY);
    return token && token.trim().length >= 16 ? token.trim() : null;
  } catch {
    return null;
  }
}

export function getOrCreateGuestToken(): string {
  const existing = getExistingGuestToken();
  if (existing) return existing;

  const created = generateRawToken();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(GUEST_CART_STORAGE_KEY, created);
    } catch {
      // Storage unavailable; token remains valid for current in-memory session
    }
  }
  return created;
}

export function clearGuestToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GUEST_CART_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export async function hashGuestToken(token: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }

  // Fallback deterministic 64-char hex digest if SubtleCrypto is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < token.length; i += 1) {
    const code = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 ^ (code + i), 0x85ebca6b);
  }
  return (
    Math.abs(h1).toString(16).padStart(8, '0').repeat(4) +
    Math.abs(h2).toString(16).padStart(8, '0').repeat(4)
  );
}
