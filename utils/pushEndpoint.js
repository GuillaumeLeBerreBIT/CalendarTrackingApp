// A push subscription's endpoint comes from the client and the server later
// POSTs to it, so only real push services are accepted. Anything else would let
// a user aim our server's requests at a host of their choice.
const EXACT_HOSTS = new Set(["fcm.googleapis.com"]);
const HOST_SUFFIXES = [".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"];

// A silent push service must not hold up the request that triggered the push.
export const PUSH_TIMEOUT_MS = 5000;

export function isAllowedPushEndpoint(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 2048) return false;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  // URL drops the port when it is the https default.
  if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
  return EXACT_HOSTS.has(url.hostname) || HOST_SUFFIXES.some((s) => url.hostname.endsWith(s));
}
