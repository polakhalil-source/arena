import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';

export function signAccess(user) {
  return jwt.sign(
    { sub: user._id.toString(), username: user.username },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_TTL }
  );
}

export function signRefresh(user) {
  const jti = randomUUID();
  const token = jwt.sign(
    { sub: user._id.toString(), jti },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_TTL }
  );
  return { token, jti };
}

export function verifyAccess(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET);
}

/** The account behind an access token, or null for a guest (missing, forged or expired token). */
export function userIdFrom(token) {
  if (typeof token !== 'string') return null;
  try { return verifyAccess(token).sub; } catch { return null; }
}

export function verifyRefresh(token) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET);
}
