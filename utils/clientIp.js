// Behind a Cloudflare Tunnel the TCP peer is the cloudflared container, so
// every visitor would share one address and one rate-limit bucket. Cloudflare
// puts the real visitor address in CF-Connecting-IP (and overwrites any value
// the client sends). When the tunnel is the only way in, copy it into
// X-Forwarded-For so `trust proxy` + req.ip (and every rate limiter) see the
// real client.
//
// Only enable this when all public traffic arrives through the tunnel
// (TRUST_CF_CONNECTING_IP=1): on any other path a client could send the header
// itself and pick its own rate-limit bucket.
const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/;
const IPV6 = /^[0-9a-f:]+$/i;

export function isPlausibleIp(value) {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  if (v.length === 0 || v.length > 45) return false;
  return IPV4.test(v) || (v.includes(':') && IPV6.test(v));
}

export function cloudflareClientIp(enabled) {
  return (req, _res, next) => {
    if (enabled) {
      const cf = req.headers['cf-connecting-ip'];
      if (isPlausibleIp(cf)) req.headers['x-forwarded-for'] = cf.trim();
    }
    next();
  };
}
