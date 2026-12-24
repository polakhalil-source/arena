import { userIdFrom } from '../utils/jwt.js';
import { User } from '../models/User.js';

export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  const userId = scheme === 'Bearer' ? userIdFrom(token) : null;
  if (!userId) return res.status(401).json({ error: 'Invalid or expired token' });
  try {
    const user = await User.findById(userId);
    if (!user) return res.status(401).json({ error: 'User not found' });
    req.user = user;
    return next();
  } catch (err) {
    // A database hiccup is not a bad login: answering 401 here would sign people out.
    return next(err);
  }
}
