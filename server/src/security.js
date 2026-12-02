import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import db, { dataDir } from './db.js';

const SECRET_FILE = path.join(dataDir, '.jwt_secret');

function loadOrCreateJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 32) {
    return process.env.JWT_SECRET.trim();
  }
  if (fs.existsSync(SECRET_FILE)) {
    const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (existing.length >= 32) {
      return existing;
    }
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

const JWT_SECRET = loadOrCreateJwtSecret();

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8');
  return buf.toString('base64url');
}

function base64UrlDecode(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

export function signJwt(payload, expiresInSeconds = 60 * 60 * 12) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify({
    ...payload,
    iat: now,
    exp: now + expiresInSeconds,
  }));
  const data = `${header}.${body}`;
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${signature}`;
}

export function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expectedSig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(body));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === 'number' && payload.exp < now) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function generateRandomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function extractTokenFromRequest(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (typeof req.query?.token === 'string' && req.query.token.trim().length > 0) {
    return req.query.token.trim();
  }
  return null;
}

export function validateSessionToken(token) {
  const payload = verifyJwt(token);
  if (!payload || !payload.sub) {
    return { valid: false, error: 'Token inválido o expirado' };
  }

  const user = db.prepare('SELECT id, name, username, role, active FROM users WHERE id = ?').get(payload.sub);
  if (!user || !user.active) {
    return { valid: false, error: 'Usuario inactivo o no encontrado' };
  }

  // If session belongs to a paired mobile device, ensure device is not revoked
  if (payload.deviceId) {
    const device = db.prepare('SELECT id, revoked FROM paired_devices WHERE id = ?').get(payload.deviceId);
    if (!device || device.revoked) {
      return { valid: false, error: 'Dispositivo móvil revocado o no autorizado' };
    }
    db.prepare('UPDATE paired_devices SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?').run(device.id);
  }

  return { valid: true, user, deviceId: payload.deviceId || null };
}

export function authenticateRequest(req, res, next) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({ error: 'No autenticado. Se requiere sesión activa.' });
  }

  const result = validateSessionToken(token);
  if (!result.valid) {
    return res.status(401).json({ error: result.error });
  }

  req.user = result.user;
  req.deviceId = result.deviceId;
  next();
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'No autenticado' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Acceso denegado. Tu rol (${req.user.role}) no tiene permiso para esta acción.`,
      });
    }
    next();
  };
}

export function logAudit({ user = null, action, entity = null, entityId = null, details = null, ipAddress = null }) {
  try {
    db.prepare(`
      INSERT INTO audit_logs (user_id, user_name, user_role, action, entity, entity_id, details, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      user?.id ?? null,
      user?.name ?? 'Sistema',
      user?.role ?? 'SYSTEM',
      action,
      entity,
      entityId !== null && entityId !== undefined ? String(entityId) : null,
      typeof details === 'string' ? details : details ? JSON.stringify(details) : null,
      ipAddress ?? null
    );
  } catch (err) {
    console.error('[AUDIT] Error registrando auditoría:', err.message);
  }
}

export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ws: wss:;"
  );
  next();
}

const LAN_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;
const TUNNEL_ORIGIN_REGEX = /^https:\/\/[a-zA-Z0-9.-]+\.(devtunnels\.ms|ngrok-free\.app|ngrok\.io|trycloudflare\.com|loca\.lt)(:\d+)?$/;

export function isAllowedLanOrigin(origin) {
  if (!origin) return true; // Requests without Origin (same-origin, local tools, native apps)
  if (process.env.ALLOW_ALL_ORIGINS === 'true') return true;
  return LAN_ORIGIN_REGEX.test(origin) || TUNNEL_ORIGIN_REGEX.test(origin);
}
