import rateLimit from "express-rate-limit";

// The per-IP limits don't stop someone guessing one account's password from many
// addresses. This one counts wrong passwords per account, wherever they come from,
// over every route that checks a password (login, delete account, change email).
const keyOf = (email) => String(email ?? "").trim().toLowerCase();
const accountOf = (req) => keyOf(req.user?.email ?? req.body?.email);

export const passwordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  keyGenerator: accountOf,
  skip: (req) => !accountOf(req), // no account to guess at; the route rejects it
  // Only a refused password counts (login answers 400, the others 403).
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 400 && res.statusCode !== 403,
  message: { success: false, error: "Too many wrong passwords for this account. Try again in an hour, or reset your password." },
});

/** After a password reset the owner is let back in, even if someone else caused the block. */
export const clearPasswordAttempts = (email) => passwordLimiter.resetKey(keyOf(email));
