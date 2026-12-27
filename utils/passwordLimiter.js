import rateLimit from "express-rate-limit";

// The per-IP limits don't stop someone guessing one account's password from many
// addresses. This one counts wrong passwords per account, wherever they come from,
// over every route that checks a password (login, delete account, change email).
const accountOf = (req) => String(req.user?.email ?? req.body?.email ?? "").trim().toLowerCase();

export const passwordLimiter = rateLimit({
  windowMs: 30 * 60 * 1000,
  max: 20,
  keyGenerator: accountOf,
  skip: (req) => !accountOf(req), // no account to guess at; the route rejects it
  // Only a refused password counts (login answers 400, the others 403).
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 400 && res.statusCode !== 403,
  message: { success: false, error: "Too many wrong passwords for this account. Try again in 30 minutes, or reset your password." },
});
