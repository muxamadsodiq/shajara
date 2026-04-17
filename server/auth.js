import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './config.js';
import { getUserById, serializeUser } from './db.js';

export function createToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email
    },
    JWT_SECRET,
    {
      expiresIn: '7d'
    }
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Autentifikatsiya talab qilinadi.' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = getUserById(payload.id);

    if (!user) {
      return res.status(401).json({ error: 'Foydalanuvchi topilmadi.' });
    }

    req.user = serializeUser(user);
    next();
  } catch {
    return res.status(401).json({ error: 'Token noto‘g‘ri yoki eskirgan.' });
  }
}
