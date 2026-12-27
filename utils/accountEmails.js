import { Resend } from "resend";

// Account emails the app sends itself (Supabase Auth sends the password reset).
// Same sender as the daily digest in routes/email.js.
const fromEmail = () => process.env.FROM_EMAIL || "Eventli <digest@mail.uniroo.dev>";

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * Trimmed, lowercased address, or null when it can't be one. Deliberately
 * strict about characters that have a meaning in mail headers and HTML.
 */
export function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@<>()",;:\\[\]]+@[^\s@<>()",;:\\[\]]+\.[^\s@<>()",;:\\[\].]+$/.test(email)) return null;
  return email;
}

async function send(to, subject, text, html) {
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: fromEmail(), to, subject, text, html,
  });
  if (error) throw new Error(error.message);
}

export function sendEmailChangeLink(to, link) {
  return send(
    to,
    "Confirm your new Eventli email",
    `Confirm this address to use it for your Eventli account:\n\n${link}\n\nIf you didn't ask for this, ignore this email and nothing will change.`,
    `<p>Confirm this address to use it for your Eventli account:</p>
<p><a href="${escapeHtml(link)}">Confirm new email</a></p>
<p>If you didn't ask for this, ignore this email and nothing will change.</p>`
  );
}

/** Tells the previous address, so a hijacked account doesn't change hands silently. */
export function sendEmailChangedNotice(to, newEmail) {
  return send(
    to,
    "Your Eventli email was changed",
    `Your Eventli account now uses ${newEmail}. You can no longer sign in with this address.\n\nIf this wasn't you, contact us right away.`,
    `<p>Your Eventli account now uses <strong>${escapeHtml(newEmail)}</strong>. You can no longer sign in with this address.</p>
<p>If this wasn't you, contact us right away.</p>`
  );
}
