# Deploying Eventli on the homelab

Eventli runs as one container (Express API + built React client) in its own compose
project, joined to the shared `edge` network. Caddy (in the `homelab` repo) routes
`eventli.uniroo.dev` to `eventli:3000`. The database stays on Supabase. See
`homelab/docs/adding-an-app.md` for the general model.

## 1. One-time server setup

```sh
sudo mkdir -p /srv/eventli
sudo nano /srv/eventli/.env      # contents: section 2
sudo chmod 600 /srv/eventli/.env

sudo git clone https://github.com/GuillaumeLeBerreBIT/CalendarTrackingApp.git /opt/eventli
```

## 2. `/srv/eventli/.env`

No quotes, one `KEY=value` per line. Never commit this file.

```
APP_URL=https://eventli.uniroo.dev

# Supabase → Project Settings → API
SUPABASE_URL=
SUPABASE_ANON_KEY=            # publishable key, sb_publishable_…
SUPABASE_SECRET_KEY=          # secret key, sb_secret_… (server only)

# Reuse the values you already have — do not regenerate:
VAPID_PUBLIC_KEY=             # new keys would orphan every existing push subscription
VAPID_PRIVATE_KEY=
TOKEN_ENC_KEY=                # new key = stored Google tokens can no longer be decrypted

# Optional, copy over from Render if you use them
RESEND_API_KEY=
FROM_EMAIL=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=https://eventli.uniroo.dev/api/calendar/google/callback
GOOGLE_STATE_SECRET=
SENTRY_DSN_KEY=
EVENT_TZ=Europe/Brussels
```

Check the exact `GOOGLE_REDIRECT_URI` path against what Render currently has.
`VITE_SENTRY_DSN` is a build-time value: put it in `/opt/eventli/.env` (compose reads it
for the build arg) only if you use browser Sentry.

## 3. Changes in other places for the new URL

- **Supabase** → Authentication → URL Configuration: Site URL and redirect URLs
  `https://eventli.uniroo.dev`.
- **Google Cloud Console** (if Calendar sync is used): add the new redirect URI and
  authorized origin, matching `GOOGLE_REDIRECT_URI` above.
- Users must sign in again once (cookies are per-domain). Push subscriptions are per
  origin, so each device re-subscribes on first login.

## 4. Build and start

```sh
cd /opt/eventli
sudo docker compose up -d --build
sudo docker compose ps            # wait for "healthy"
sudo docker compose logs -f eventli
```

Caddy: after the `eventli` block is merged in `homelab`,
`cd /opt/homelab && sudo git pull && cd edge && sudo docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile`.

## 5. Update

```sh
cd /opt/eventli && sudo git pull && sudo docker compose up -d --build
```

## Password reset email (Supabase + Resend)

Eventli's "Forgot password?" flow sends the email through Supabase Auth, not
through the app, so it is configured in the Supabase dashboard:

1. **Resend:** verify a sending domain (e.g. `mail.uniroo.dev`) and create an
   API key with sending access for it.
2. **Supabase → Authentication → Emails → SMTP Settings:** enable custom SMTP.
   Host `smtp.resend.com`, port `465`, username `resend`, password = the API
   key, sender `noreply@<your verified domain>`.
3. **Supabase → Authentication → URL Configuration:** Site URL
   `https://eventli.uniroo.dev`.
4. **Supabase → Authentication → Emails → "Reset password" template:** the link
   must be `{{ .SiteURL }}/reset-password?token_hash={{ .TokenHash }}&type=recovery`.
   The app page only reads `token_hash`; the server exchanges it on submit.

The daily digest uses Resend directly: set `RESEND_API_KEY` and, if needed,
`FROM_EMAIL="Eventli <digest@<your verified domain>>"` in `/srv/eventli/.env`.

## 6. Public access (Cloudflare Tunnel)

The wildcard DNS record points at a Tailscale IP, so by default only the tailnet can
reach the app. Guests on public event pages, invite links, password-reset links and
Google's calendar webhook need real internet access. Only this one hostname goes
public (never SaxoDash).

The tunnel itself lives in the `homelab` repo: `tunnel/` and `docs/public-tunnel.md`
(Cloudflare dashboard steps, token file, start command).

On the Eventli side, add this to `/srv/eventli/.env` once the tunnel is the way in:

```
TRUST_CF_CONNECTING_IP=1
```

Behind cloudflared the app only sees the cloudflared container's address, so without
this every visitor shares one rate-limit bucket (login, reset and vote limits would hit
everyone at once). With it, `utils/clientIp.js` copies Cloudflare's `CF-Connecting-IP`
into `X-Forwarded-For`. Do not set it if the app is also reachable some other way, since
anyone could then send that header themselves.

Scheduler: only one instance may run (it sends pushes and emails). Make sure Render is
stopped, or set `DISABLE_SCHEDULER=true` on one of them.
