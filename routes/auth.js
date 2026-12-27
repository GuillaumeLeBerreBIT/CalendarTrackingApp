import express from "express";
import rateLimit from "express-rate-limit";
import supabase, { supabaseAdmin, createAnonClient } from "../db/supabase.js";
import { validatePassword, setSessionCookies, endSession } from "../utils/utils.js";
import authRequire from "../utils/utils.js";
import { passwordLimiter, clearPasswordAttempts } from "../utils/passwordLimiter.js";
import { normalizeEmail, sendEmailChangeLink, sendEmailChangedNotice } from "../utils/accountEmails.js";

const router = express.Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
// Each forgot-password call sends a real email, so keep it tight.
const forgotLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5 });
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
// Checks a password and sends an email, so as tight as forgot-password.
const emailChangeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5 });
const emailConfirmLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });

router.post("/login", authLimiter, passwordLimiter, async (req, res) => {

  const { data, error } = await supabase.auth.signInWithPassword({
    email: req.body["email"],
    password: req.body["password"],
  });

  if (error) {
    return res.status(400).json({ success: false, error: error.message });
  }

  setSessionCookies(res, data.session, data.user);

  res.json({ success: true });
});

router.post("/register", authLimiter, async (req, res) => {

  if (req.body["password"] != req.body["passwordConfirm"]) {
    return res.status(422).json({
      success: false,
      error: "Make sure the passwords entered are identical to each other.",
    });
  }

  const [isValid, messageSuccess] = validatePassword(req.body["password"]);

  if (!isValid) {
    return res.status(422).json({ success: false, error: messageSuccess });
  }

  const { data, error } = await supabase.auth.signUp({
    email: req.body["email"],
    password: req.body["password"],
    options: {
      data: {
        username: req.body["username"],
      },
    },
  });

  if (error) {
    return res.status(400).json({ success: false, error: error.message });
  }

  setSessionCookies(res, data.session, data.user);

  res.json({ success: true });
});

/**
 * POST /forgot-password  { email }
 * Asks Supabase Auth to email a recovery link. Always answers the same way
 * for any well-formed address so it can't be used to discover who has an
 * account. The link (built by the Supabase email template) points at
 * /reset-password?token_hash=…; nothing is consumed until /reset-password.
 */
router.post("/forgot-password", forgotLimiter, async (req, res) => {
  const email = String(req.body?.email ?? "").trim();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    return res.status(422).json({ success: false, error: "Enter a valid email address." });
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) console.error("[forgot-password]", error.message);

  res.json({ success: true });
});

/**
 * POST /reset-password  { tokenHash, password, passwordConfirm }
 * Exchanges the recovery token for the user, sets the new password with the
 * admin API, then signs out every existing session. Does not log the user in:
 * they sign in with the new password.
 */
router.post("/reset-password", resetLimiter, async (req, res) => {
  const { tokenHash, password, passwordConfirm } = req.body ?? {};

  if (typeof tokenHash !== "string" || !tokenHash || typeof password !== "string") {
    return res.status(422).json({ success: false, error: "This reset link is invalid. Request a new one." });
  }
  if (password !== passwordConfirm) {
    return res.status(422).json({
      success: false,
      error: "Make sure the passwords entered are identical to each other.",
    });
  }
  const [isValid, messageSuccess] = validatePassword(password);
  if (!isValid) {
    return res.status(422).json({ success: false, error: messageSuccess });
  }

  const { data, error } = await createAnonClient().auth.verifyOtp({
    token_hash: tokenHash,
    type: "recovery",
  });
  if (error || !data?.user) {
    return res.status(400).json({
      success: false,
      error: "This reset link is invalid or has expired. Request a new one.",
    });
  }

  const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
    data.user.id,
    { password }
  );
  if (updateError) {
    return res.status(400).json({ success: false, error: updateError.message });
  }

  if (data.user.email) clearPasswordAttempts(data.user.email);

  // Anyone holding an old session (the reason people reset) is logged out.
  if (data.session?.access_token) {
    const { error: signOutError } = await supabaseAdmin.auth.admin.signOut(
      data.session.access_token,
      "global"
    );
    if (signOutError) console.error("[reset-password] sign-out failed:", signOutError.message);
  }

  res.json({ success: true });
});

// POST only: a GET could be triggered by any link or image on another site.
router.post("/logout", async (req, res) => {
  await endSession(req);
  res.clearCookie("authCookie");
  res.clearCookie("refreshToken");
  res.clearCookie("expiresAt");
  res.clearCookie("userId");
  res.json({ success: true });
});

/**
 * GET /profile
 * Render the profile/settings page with the user's account info and preferences.
 */
router.get('/profile', authRequire, async (req, res) => {
  const userId = req.cookies.userId;

  const { data: profile, error: profileError } = await req.supabase
    .from('profiles')
    .select('username, email, created_at, email_digest_enabled, city, has_completed_onboarding, searchable, total_xp')
    .eq('user_id', userId)
    .single();

  if (profileError) {
    return res.status(500).json({ success: false, error: 'Could not load profile.' });
  }

  // Supabase Auth owns the email; profiles.email is a copy (digest, member
  // search). Repair it here if a confirmed email change could not write it.
  const email = req.user?.email || profile.email || '';
  if (email && email !== profile.email) await syncProfileEmail(userId, email);

  const memberSince = profile.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'Unknown';

  return res.json({
    success: true,
    userId,
    username: profile.username || '',
    email,
    memberSince,
    emailDigestEnabled: profile.email_digest_enabled !== false,
    city: profile.city || '',
    hasCompletedOnboarding: profile.has_completed_onboarding === true,
    searchable: profile.searchable !== false,
    total_xp: profile.total_xp || 0,
  });
});

/**
 * PATCH /profile
 * Update profile-level boolean preferences.
 * Body: { has_completed_onboarding?: boolean, searchable?: boolean }
 */
router.patch('/profile', authRequire, async (req, res) => {
  const { has_completed_onboarding, searchable } = req.body;

  const updates = {};
  if (has_completed_onboarding !== undefined) updates.has_completed_onboarding = Boolean(has_completed_onboarding);
  if (searchable !== undefined) updates.searchable = Boolean(searchable);

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ success: false, error: 'No valid fields provided to update.' });
  }

  const { error } = await req.supabase
    .from('profiles')
    .update(updates)
    .eq('user_id', req.cookies.userId);

  if (error) {
    return res.status(500).json({ success: false, error: error.message });
  }

  return res.json({ success: true, ...updates });
});

/**
 * PATCH /profile/city
 * Update the authenticated user's home city.
 * Body: { city: string }  — empty string clears it.
 */
router.patch('/profile/city', authRequire, async (req, res) => {
  const { city } = req.body;

  if (typeof city !== 'string') {
    return res.status(400).json({ success: false, error: 'City must be a string.' });
  }

  const sanitized = city.trim().slice(0, 100);

  const { error } = await req.supabase
    .from('profiles')
    .update({ city: sanitized || null })
    .eq('user_id', req.cookies.userId);

  if (error) {
    return res.status(500).json({ success: false, error: error.message });
  }

  return res.json({ success: true, city: sanitized });
});

/**
 * PATCH /profile/username
 * Update the authenticated user's username.
 * Body: { username: string }
 */
router.patch('/profile/username', authRequire, async (req, res) => {
  const { username } = req.body;

  if (!username || typeof username !== 'string' || username.trim().length < 2) {
    return res.status(400).json({ success: false, error: 'Username must be at least 2 characters.' });
  }

  const sanitized = username.trim();

  const { error } = await req.supabase
    .from('profiles')
    .update({ username: sanitized })
    .eq('user_id', req.cookies.userId);

  if (error) {
    return res.status(500).json({ success: false, error: error.message });
  }

  return res.json({ success: true, username: sanitized });
});

/**
 * GET /profile/stats
 * Lightweight dashboard counters for the authenticated user. Tolerant of
 * individual query failures — each metric defaults to 0.
 */
router.get('/profile/stats', authRequire, async (req, res) => {
  const userId = req.cookies.userId;

  // Current calendar month bounds (YYYY-MM-DD)
  const now = new Date();
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const monthEnd = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01`;

  let eventsThisMonth = 0;
  try {
    const { data } = await req.supabase
      .from('profiles_events')
      .select('event_id, events!inner(start_date)')
      .eq('user_id', userId)
      .gte('events.start_date', monthStart)
      .lt('events.start_date', monthEnd);
    eventsThisMonth = (data || []).length;
  } catch (_) { eventsThisMonth = 0; }

  let groups = 0;
  try {
    const { count } = await req.supabase
      .from('profiles_groups')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('invite_status', 'accepted');
    groups = count || 0;
  } catch (_) { groups = 0; }

  return res.json({ success: true, eventsThisMonth, groups });
});

// GET /push/vapid-public-key — returns the VAPID public key so the frontend can subscribe
router.get("/push/vapid-public-key", (req, res) => {
  res.json({ success: true, key: process.env.VAPID_PUBLIC_KEY ?? "" });
});

/**
 * GET /account/export
 * GDPR data portability (Art. 20): returns a JSON dump of everything tied to the
 * authenticated user as a downloadable attachment. Uses supabaseAdmin so the
 * export is complete regardless of RLS, but every query is scoped to the
 * caller's own user_id — never trust a body/query param for the id here.
 */
router.get('/account/export', authRequire, async (req, res) => {
  const userId = req.cookies.userId;

  // [table, column] pairs — each scoped to this user only.
  const ownTables = [
    ['profiles', 'user_id'],
    ['profiles_groups', 'user_id'],
    ['profiles_events', 'user_id'],
    ['profiles_task', 'user_id'],
    ['events', 'created_by'],
    ['habits', 'user_id'],
    ['habit_completions', 'user_id'],
    ['timers', 'user_id'],
    ['notifications', 'user_id'],
    ['event_comments', 'user_id'],
    ['event_reactions', 'user_id'],
    ['event_date_votes', 'user_id'],
    ['pacts', 'created_by'],
    ['group_challenges', 'created_by'],
    ['xp_transactions', 'user_id'],
    ['subscriptions', 'user_id'],
  ];

  const data = {};
  for (const [table, column] of ownTables) {
    const { data: rows, error } = await supabaseAdmin
      .from(table)
      .select('*')
      .eq(column, userId);
    // Tolerate per-table failures (e.g. a table that doesn't exist yet) — an
    // export should never 500 because one optional table is missing.
    data[table] = error ? [] : (rows || []);
  }

  const payload = {
    exported_at: new Date().toISOString(),
    user_id: userId,
    email: req.user?.email ?? data.profiles?.[0]?.email ?? null,
    note: 'This is a copy of the personal data Eventli holds about you.',
    data,
  };

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="eventli-data-${userId}.json"`);
  return res.status(200).send(JSON.stringify(payload, null, 2));
});

/** Copy the auth email onto the profile row (users can't write that column themselves). */
async function syncProfileEmail(userId, email) {
  const { error } = await supabaseAdmin.from('profiles').update({ email }).eq('user_id', userId);
  if (error) console.error('[profile] could not sync email:', error.message);
}

/**
 * POST /account/email  { newEmail, password }
 * Step 1 of changing the login email: checks the password and emails a one-time
 * link to the NEW address. Nothing changes until that link is confirmed.
 *
 * Not supabase.auth.updateUser(): with "Confirm email" off and "Secure email
 * change" on, that mails both addresses and accepts either link, so the old
 * inbox could switch the account to an address nobody has proven they own.
 */
router.post('/account/email', authRequire, emailChangeLimiter, passwordLimiter, async (req, res) => {
  const currentEmail = req.user?.email;
  const newEmail = normalizeEmail(req.body?.newEmail);
  const password = req.body?.password;

  if (!currentEmail) {
    return res.status(400).json({ success: false, error: 'Could not determine your current email.' });
  }
  if (!newEmail) {
    return res.status(422).json({ success: false, error: 'Enter a valid email address.' });
  }
  if (newEmail === currentEmail.toLowerCase()) {
    return res.status(422).json({ success: false, error: 'That is already your email address.' });
  }
  if (!password || typeof password !== 'string') {
    return res.status(422).json({ success: false, error: 'Your password is required to change your email.' });
  }
  // The link must never be built from the request's Host header (attacker-controlled).
  const appUrl = process.env.APP_URL || (process.env.NODE_ENV === 'production' ? null : 'http://localhost:5173');
  if (!process.env.RESEND_API_KEY || !appUrl) {
    console.error('[email-change] RESEND_API_KEY or APP_URL is not set');
    return res.status(503).json({ success: false, error: 'Changing your email is not available right now.' });
  }

  // Own client: the check opens a session, which is ended again straight away.
  const reauth = createAnonClient();
  const { error: reauthError } = await reauth.auth.signInWithPassword({ email: currentEmail, password });
  if (reauthError) {
    if (reauthError.code !== 'invalid_credentials') {
      console.error('[email-change] password check failed:', reauthError.message);
      return res.status(502).json({ success: false, error: 'Could not check your password. Try again in a moment.' });
    }
    // 403, not 401: the client treats 401 as "logged out".
    return res.status(403).json({ success: false, error: 'Incorrect password.' });
  }
  const { error: signOutError } = await reauth.auth.signOut({ scope: 'local' });
  if (signOutError) console.error('[email-change] sign-out failed:', signOutError.message);

  const { data, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
    type: 'email_change_new',
    email: currentEmail,
    newEmail,
  });
  if (linkError?.code === 'email_exists') {
    return res.status(409).json({ success: false, error: 'Another account already uses that email address.' });
  }
  if (linkError?.code === 'validation_failed' || linkError?.code === 'email_address_invalid') {
    return res.status(422).json({ success: false, error: 'Enter a valid email address.' });
  }
  // Read the token from action_link: for this link type properties.hashed_token
  // is hashed with the old address and never verifies.
  const actionLink = data?.properties?.action_link;
  const token = actionLink && new URL(actionLink).searchParams.get('token');
  if (linkError || !token) {
    console.error('[email-change] could not create link:', linkError?.message ?? 'no token in action_link');
    return res.status(500).json({ success: false, error: 'Could not start the email change. Please try again.' });
  }

  try {
    await sendEmailChangeLink(newEmail, `${appUrl}/confirm-email?token_hash=${encodeURIComponent(token)}`);
  } catch (err) {
    console.error('[email-change] could not send link:', err.message);
    return res.status(502).json({ success: false, error: 'Could not send the confirmation email. Please try again.' });
  }

  return res.json({ success: true, sentTo: newEmail });
});

/**
 * POST /confirm-email-change  { tokenHash }
 * Step 2: exchanges the emailed token, which switches the login email. No login
 * needed (the link may be opened on another device) and none is given.
 */
router.post('/confirm-email-change', emailConfirmLimiter, async (req, res) => {
  const tokenHash = req.body?.tokenHash;
  if (typeof tokenHash !== 'string' || !tokenHash) {
    return res.status(422).json({ success: false, error: 'This link is invalid. Request a new one from your profile.' });
  }

  const { data, error } = await createAnonClient().auth.verifyOtp({ token_hash: tokenHash, type: 'email_change' });
  if (error) {
    return res.status(400).json({
      success: false,
      error: 'This link is invalid or has expired. Request a new one from your profile.',
    });
  }
  // With "Confirm email" switched on in Supabase, "Secure email change" wants the
  // old address confirmed too: no session comes back and nothing has changed.
  const user = data?.session?.user;
  if (!user?.id || !user.email) {
    console.error('[email-change] not completed: turn off "Secure email change" in Supabase Auth settings');
    return res.status(500).json({ success: false, error: 'Could not change your email. Please try again later.' });
  }

  const { error: signOutError } = await supabaseAdmin.auth.admin.signOut(data.session.access_token, 'local');
  if (signOutError) console.error('[email-change] sign-out failed:', signOutError.message);

  // The change is final from here on; what follows is best effort.
  const { data: profile } = await supabaseAdmin.from('profiles').select('email').eq('user_id', user.id).maybeSingle();
  await syncProfileEmail(user.id, user.email);
  if (profile?.email && profile.email !== user.email) {
    try {
      await sendEmailChangedNotice(profile.email, user.email);
    } catch (err) {
      console.error('[email-change] could not notify the old address:', err.message);
    }
  }

  return res.json({ success: true, email: user.email });
});

/**
 * POST /account/delete
 * GDPR erasure (Art. 17): permanently deletes the user's account and personal
 * data. Requires the current password as confirmation (re-auth) so a stolen
 * session or accidental click can't wipe an account.
 *
 * Deletion order matters: tables that reference profiles with ON DELETE NO ACTION
 * must be cleared before the profiles row, otherwise the FK blocks the delete.
 * Tables with ON DELETE CASCADE on profiles are removed automatically.
 * Body: { password: string }
 */
router.post('/account/delete', authRequire, passwordLimiter, async (req, res) => {
  const userId = req.cookies.userId;
  const email = req.user?.email;
  const { password } = req.body;

  if (!email) {
    return res.status(400).json({ success: false, error: 'Could not determine the account to delete.' });
  }
  if (!password || typeof password !== 'string') {
    return res.status(422).json({ success: false, error: 'Your password is required to delete your account.' });
  }

  // Re-authenticate to confirm identity before an irreversible action.
  const { error: reauthError } = await supabase.auth.signInWithPassword({ email, password });
  if (reauthError) {
    return res.status(403).json({ success: false, error: 'Incorrect password.' });
  }

  try {
    // 1. Clear rows that reference profiles with NO ACTION (would block the delete).
    await supabaseAdmin.from('event_date_votes').delete().eq('user_id', userId);
    await supabaseAdmin.from('group_invite_tokens').delete().eq('created_by', userId);
    await supabaseAdmin.from('pacts').delete().eq('created_by', userId);
    await supabaseAdmin.from('group_challenges').delete().eq('created_by', userId);

    // 2. Clear personal rows with no FK to profiles (would orphan otherwise).
    await supabaseAdmin.from('notifications').delete().eq('user_id', userId);
    await supabaseAdmin.from('subscriptions').delete().eq('user_id', userId);
    await supabaseAdmin.from('events').delete().eq('created_by', userId);

    // Lists and claims (lists, list_items, list_item_claims) cascade via FK from profiles; nothing to clear here.
    // 3. Delete the profile — cascades habits, completions, push subs, memberships,
    //    profiles_events/task, timers, xp, comments, reactions.
    const { error: profileError } = await supabaseAdmin.from('profiles').delete().eq('user_id', userId);
    if (profileError) {
      return res.status(500).json({ success: false, error: 'Failed to delete account data.' });
    }

    // 4. Remove the auth user itself.
    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (authError) {
      return res.status(500).json({ success: false, error: 'Account data removed but the login could not be deleted. Contact support.' });
    }
  } catch (_) {
    return res.status(500).json({ success: false, error: 'Failed to delete account.' });
  }

  // 5. Clear the session cookies — the account no longer exists.
  res.clearCookie('authCookie');
  res.clearCookie('refreshToken');
  res.clearCookie('expiresAt');
  res.clearCookie('userId');

  return res.json({ success: true });
});

export default router