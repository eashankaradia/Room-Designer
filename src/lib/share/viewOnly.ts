/**
 * Read-only links: /s/<token> opens a home or a room someone shared, to look
 * round but not change. Nothing on that page is saved in the visitor's browser
 * or account, so their own work is never touched.
 */
const SHARE_PATH = /^\/s\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

/** The share token in the address, when this page is a read-only link. */
export function shareToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.location.pathname.match(SHARE_PATH)?.[1]?.toLowerCase() ?? null;
}

/** True on a read-only link. */
export const isViewOnly = (): boolean => shareToken() !== null;

/** The link a visitor opens. */
export const shareUrl = (token: string) => `${typeof window === "undefined" ? "" : window.location.origin}/s/${token}`;

/** Storage that forgets on reload: used instead of localStorage on a read-only link. */
export function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

let pass = false;
/**
 * On a read-only link the store refuses every change except which room is
 * open; the few things a visitor may do (switch design) run through here.
 */
export function viewerMay<T>(fn: () => T): T {
  pass = true;
  try {
    return fn();
  } finally {
    pass = false;
  }
}
export const viewerPass = () => pass;
