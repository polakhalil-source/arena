import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import { signAccess, signRefresh, verifyRefresh } from '../utils/jwt.js';
import { validate } from '../middleware/error.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const ANY_CASE = { locale: 'en', strength: 2 };

const registerSchema = z.object({
  email: z.string().email(),
  username: z.string().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/, 'letters, numbers, underscore only'),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().max(40).optional(), // left empty: the username is used
});

const loginSchema = z.object({
  emailOrUsername: z.string().min(1),
  password: z.string().min(1),
});

router.post('/register', validate(registerSchema), async (req, res, next) => {
  try {
    const { email, username, password, displayName } = req.body;
    const exists = await User.findOne({ $or: [{ email: email.toLowerCase() }, { username }] }).collation(ANY_CASE);
    if (exists) return res.status(409).json({ error: 'Email or username already in use' });

    const user = new User({ email, username, displayName: displayName || username });
    await user.setPassword(password);
    await user.save();

    const access = signAccess(user);
    const refresh = signRefresh(user);
    user.refreshTokens.push({
      jti: refresh.jti,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    await user.save();

    res.status(201).json({ user: user.toPublicJSON(), accessToken: access, refreshToken: refresh.token });
  } catch (err) {
    next(err);
  }
});

router.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { emailOrUsername, password } = req.body;
    const account = emailOrUsername.trim();
    // Phones like to capitalise the first letter. An exact match still wins, in case two old
    // accounts differ only by that.
    const user = await User.findOne({ $or: [{ email: account.toLowerCase() }, { username: account }] })
      || await User.findOne({ username: account }).collation(ANY_CASE);
    if (!user) return res.status(401).json({ error: 'Wrong email, username or password' });
    const ok = await user.verifyPassword(password);
    if (!ok) return res.status(401).json({ error: 'Wrong email, username or password' });

    const access = signAccess(user);
    const refresh = signRefresh(user);
    user.refreshTokens.push({
      jti: refresh.jti,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    // Prune expired tokens
    user.refreshTokens = user.refreshTokens.filter((t) => t.expiresAt > new Date());
    await user.save();

    res.json({ user: user.toPublicJSON(), accessToken: access, refreshToken: refresh.token });
  } catch (err) {
    next(err);
  }
});

// A phone can lose the reply to its refresh request and ask again with the old token.
const REUSE_GRACE_MS = 60_000;

router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body || {};
    if (!refreshToken) return res.status(400).json({ error: 'Missing refreshToken' });

    let payload;
    try {
      payload = verifyRefresh(refreshToken);
    } catch {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ error: 'User not found' });

    const now = Date.now();
    const usable = (t) => t.expiresAt > now && (!t.replacedAt || now - t.replacedAt < REUSE_GRACE_MS);
    const tokenRecord = user.refreshTokens.find((t) => t.jti === payload.jti);
    if (!tokenRecord || !usable(tokenRecord)) return res.status(401).json({ error: 'Refresh token revoked' });

    // Rotate, in single-step updates: two tabs renewing at the same moment must both succeed.
    const newRefresh = signRefresh(user);
    const record = { jti: newRefresh.jti, createdAt: new Date(now), expiresAt: new Date(now + 30 * 24 * 60 * 60 * 1000) };
    await User.updateOne(
      { _id: user._id, refreshTokens: { $elemMatch: { jti: payload.jti, replacedAt: null } } },
      { $set: { 'refreshTokens.$.replacedAt': new Date(now) } },
    );
    await User.updateOne({ _id: user._id }, { $push: { refreshTokens: record } });
    await User.updateOne({ _id: user._id }, {
      $pull: { refreshTokens: { $or: [{ expiresAt: { $lte: new Date(now) } }, { replacedAt: { $lte: new Date(now - REUSE_GRACE_MS) } }] } },
    });

    res.json({ accessToken: signAccess(user), refreshToken: newRefresh.token });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    const { refreshToken } = req.body || {};
    if (refreshToken) {
      try {
        const payload = verifyRefresh(refreshToken);
        // Tokens that were just replaced go too, or one of them could still open this login for a minute.
        req.user.refreshTokens = req.user.refreshTokens.filter((t) => t.jti !== payload.jti && !t.replacedAt);
        await req.user.save();
      } catch {
        /* ignore bad token */
      }
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toPublicJSON() });
});

export default router;
