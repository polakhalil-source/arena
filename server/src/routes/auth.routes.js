import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import { signAccess, signRefresh, verifyRefresh } from '../utils/jwt.js';
import { validate } from '../middleware/error.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  username: z.string().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/, 'letters, numbers, underscore only'),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(40).optional(),
});

const loginSchema = z.object({
  emailOrUsername: z.string().min(1),
  password: z.string().min(1),
});

router.post('/register', validate(registerSchema), async (req, res, next) => {
  try {
    const { email, username, password, displayName } = req.body;
    const exists = await User.findOne({ $or: [{ email }, { username }] });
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
    const user = await User.findOne({
      $or: [{ email: emailOrUsername.toLowerCase() }, { username: emailOrUsername }],
    });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    const ok = await user.verifyPassword(password);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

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

    const tokenRecord = user.refreshTokens.find((t) => t.jti === payload.jti);
    if (!tokenRecord) return res.status(401).json({ error: 'Refresh token revoked' });

    // Rotate
    user.refreshTokens = user.refreshTokens.filter((t) => t.jti !== payload.jti);
    const newRefresh = signRefresh(user);
    user.refreshTokens.push({
      jti: newRefresh.jti,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    await user.save();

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
        req.user.refreshTokens = req.user.refreshTokens.filter((t) => t.jti !== payload.jti);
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
