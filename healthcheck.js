// Docker healthcheck. Sends X-Forwarded-Proto because the app redirects
// plain-HTTP requests to HTTPS in production.
import http from 'node:http';

http
  .get(
    { host: '127.0.0.1', port: process.env.PORT || 3000, path: '/healthz', headers: { 'x-forwarded-proto': 'https' } },
    (res) => process.exit(res.statusCode === 200 ? 0 : 1),
  )
  .on('error', () => process.exit(1));
