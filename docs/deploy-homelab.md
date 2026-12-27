# Deploying Eventli on the homelab

Eventli runs as one container (Express API + built React client) in its own compose
project. It is public, so it joins the isolated `public` network instead of the shared
`edge` one: it can use the internet, but not the server, the home network or the private
apps. A Cloudflare Tunnel (section 6) routes `eventli.uniroo.dev` to `eventli:3000`; Caddy
is not involved. The database stays on Supabase.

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

The `public` network and its firewall rules must exist first, or compose refuses to start
("network public declared as external, but could not be found"). They come from the
`homelab` repo: follow "Isolation" in `docs/public-tunnel.md` there. Creating the network
by hand is not enough, because the rules do the blocking.

```sh
cd /opt/eventli
sudo docker compose up -d --build
sudo docker compose ps            # wait for "healthy"
sudo docker compose logs -f eventli
```

After any network change, run the check in the same section: only `example.com` may be
reachable from the container.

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

The wildcard DNS record points at a Tailscale IP, which only the tailnet can reach.
Guests on public event pages, invite links, password-reset links and Google's calendar
webhook need real internet access. Only this one hostname goes public (never SaxoDash).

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
