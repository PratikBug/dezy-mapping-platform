import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';

export const sign = (sub, role) => jwt.sign({ sub, role }, config.jwtSecret, { expiresIn: '1h' });
export const verify = (token) => jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });

export const requireRole = (...roles) => (req, res, next) => {
  try {
    req.user = verify((req.headers.authorization || '').replace(/^Bearer /, ''));
  } catch {
    return res.status(401).json({ error: 'missing or invalid token' });
  }
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'forbidden' });
  next();
};
