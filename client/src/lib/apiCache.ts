/** Where the service worker keeps API responses for offline use (sw.ts). */
export const API_CACHE = 'api-cache'

/** Forget them, so the next person to sign in on this device never sees them. */
export async function clearApiCache(): Promise<void> {
  try {
    await caches.delete(API_CACHE)
  } catch { /* no Cache API (http, private mode): nothing was stored */ }
}
