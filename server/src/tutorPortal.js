import crypto from 'node:crypto';
import { isValidIsoDate } from './preventiveCare.js';

const CODE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESEND_DELAY_MS = 60 * 1000;
const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_REQUEST_LIMIT = 10;
const MAX_CODE_ATTEMPTS = 5;

export class TutorPortalRateLimitError extends Error {
  constructor() {
    super('Solicita un nuevo código después de un minuto.');
    this.name = 'TutorPortalRateLimitError';
  }
}

export class TutorPortalInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TutorPortalInputError';
  }
}

export class TutorPortalNotFoundError extends Error {
  constructor() {
    super('Paciente no encontrado.');
    this.name = 'TutorPortalNotFoundError';
  }
}

export function initTutorPortalSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS tutor_portal_codes (
      email_key TEXT PRIMARY KEY,
      tutor_id INTEGER,
      code_salt TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      requested_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      FOREIGN KEY(tutor_id) REFERENCES tutors(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tutor_portal_sessions (
      token_hash TEXT PRIMARY KEY,
      tutor_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      FOREIGN KEY(tutor_id) REFERENCES tutors(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tutor_portal_request_limits (
      ip_key TEXT PRIMARY KEY,
      window_started_at TEXT NOT NULL,
      request_count INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tutor_portal_sessions_tutor
      ON tutor_portal_sessions(tutor_id, expires_at);
  `);
}

export function normalizeTutorEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function createTutorBooking(database, { tutorId, patientId, datetime, reason, now = new Date() }) {
  const appointmentMatch = typeof datetime === 'string'
    ? /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(datetime)
    : null;
  const normalizedReason = typeof reason === 'string' ? reason.trim() : '';
  if (!Number.isSafeInteger(patientId) || patientId <= 0
    || !normalizedReason || normalizedReason.length > 500 || !appointmentMatch) {
    throw new TutorPortalInputError('Mascota, fecha y motivo válido son obligatorios.');
  }

  const [, datePart, timePart] = appointmentMatch;
  const [hours, minutes] = timePart.split(':').map(Number);
  const parsedDateTime = new Date(`${datePart}T${timePart}:00`);
  if (!isValidIsoDate(datePart) || hours > 23 || minutes > 59 || parsedDateTime <= now) {
    throw new TutorPortalInputError('La fecha solicitada debe ser válida y futura.');
  }

  const patient = database.prepare(`
    SELECT id FROM patients WHERE id = ? AND tutor_id = ?
  `).get(patientId, tutorId);
  if (!patient) throw new TutorPortalNotFoundError();

  const info = database.prepare(`
    INSERT INTO appointments (patient_id, tutor_id, datetime, duration_minutes, reason, vet_name, status, notes)
    VALUES (?, ?, ?, 30, ?, 'Por confirmar', 'SOLICITADA', 'Solicitud recibida desde el portal de tutores.')
  `).run(patientId, tutorId, `${datePart} ${timePart}`, normalizedReason);
  return database.prepare(`
    SELECT a.*, p.name AS patient_name, t.name AS tutor_name, t.phone AS tutor_phone
    FROM appointments a
    LEFT JOIN patients p ON p.id = a.patient_id
    LEFT JOIN tutors t ON t.id = a.tutor_id
    WHERE a.id = ?
  `).get(info.lastInsertRowid);
}

function hashEmail(email) {
  return crypto.createHash('sha256').update(email).digest('hex');
}

function hashCode(code, salt) {
  return crypto.scryptSync(code, salt, 32).toString('hex');
}

function safeHashEquals(actual, expected) {
  const actualBytes = Buffer.from(actual, 'hex');
  const expectedBytes = Buffer.from(expected, 'hex');
  return actualBytes.length === expectedBytes.length
    && crypto.timingSafeEqual(actualBytes, expectedBytes);
}

function makeCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function makeSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createTutorPortalService(database, {
  sendCode,
  now = () => new Date(),
  generateCode = makeCode,
  generateSessionToken = makeSessionToken,
} = {}) {
  if (typeof sendCode !== 'function') {
    throw new TypeError('sendCode debe ser una función');
  }

  function requestCode(emailInput, ipAddress = 'unknown') {
    const email = normalizeTutorEmail(emailInput);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new TutorPortalInputError('Ingresa un correo electrónico válido.');
    }

    const currentTime = now();
    const requestedAt = currentTime.toISOString();
    const emailKey = hashEmail(email);
    const ipKey = hashEmail(String(ipAddress || 'unknown'));
    database.prepare(`
      DELETE FROM tutor_portal_codes WHERE requested_at < ?
    `).run(new Date(currentTime.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString());
    database.prepare(`
      DELETE FROM tutor_portal_request_limits WHERE window_started_at < ?
    `).run(new Date(currentTime.getTime() - IP_WINDOW_MS).toISOString());

    const ipLimit = database.prepare(`
      SELECT window_started_at, request_count
      FROM tutor_portal_request_limits WHERE ip_key = ?
    `).get(ipKey);
    if (ipLimit && currentTime.getTime() - Date.parse(ipLimit.window_started_at) < IP_WINDOW_MS
      && ipLimit.request_count >= IP_REQUEST_LIMIT) {
      throw new TutorPortalRateLimitError();
    }
    if (!ipLimit || currentTime.getTime() - Date.parse(ipLimit.window_started_at) >= IP_WINDOW_MS) {
      database.prepare(`
        INSERT INTO tutor_portal_request_limits (ip_key, window_started_at, request_count)
        VALUES (?, ?, 1)
        ON CONFLICT(ip_key) DO UPDATE SET
          window_started_at = excluded.window_started_at,
          request_count = 1
      `).run(ipKey, requestedAt);
    } else {
      database.prepare(`
        UPDATE tutor_portal_request_limits SET request_count = request_count + 1
        WHERE ip_key = ?
      `).run(ipKey);
    }

    const previous = database.prepare(`
      SELECT requested_at FROM tutor_portal_codes WHERE email_key = ?
    `).get(emailKey);
    if (previous && currentTime.getTime() - Date.parse(previous.requested_at) < RESEND_DELAY_MS) {
      throw new TutorPortalRateLimitError();
    }

    const matches = database.prepare(`
      SELECT id FROM tutors
      WHERE lower(trim(coalesce(email, ''))) = ?
      LIMIT 2
    `).all(email);
    const tutorId = matches.length === 1 ? matches[0].id : null;
    if (tutorId === null) return;

    const code = generateCode();
    const salt = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(currentTime.getTime() + CODE_TTL_MS).toISOString();

    database.prepare(`
      INSERT INTO tutor_portal_codes (
        email_key, tutor_id, code_salt, code_hash, attempts, requested_at, expires_at, consumed_at
      ) VALUES (?, ?, ?, ?, 0, ?, ?, NULL)
      ON CONFLICT(email_key) DO UPDATE SET
        tutor_id = excluded.tutor_id,
        code_salt = excluded.code_salt,
        code_hash = excluded.code_hash,
        attempts = 0,
        requested_at = excluded.requested_at,
        expires_at = excluded.expires_at,
        consumed_at = NULL
    `).run(emailKey, tutorId, salt, hashCode(code, salt), requestedAt, expiresAt);

    try {
      Promise.resolve(sendCode(email, code)).catch((error) => {
        console.error('[TUTOR PORTAL] No se pudo enviar el código de acceso:', error.message);
      });
    } catch (error) {
      console.error('[TUTOR PORTAL] No se pudo enviar el código de acceso:', error.message);
    }
  }

  function verifyCode(emailInput, codeInput) {
    const email = normalizeTutorEmail(emailInput);
    const code = typeof codeInput === 'string' ? codeInput.trim() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
      return null;
    }

    const emailKey = hashEmail(email);
    const currentTime = now();
    const transaction = database.transaction(() => {
      const request = database.prepare(`
        SELECT * FROM tutor_portal_codes WHERE email_key = ?
      `).get(emailKey);
      if (!request || request.consumed_at || request.attempts >= MAX_CODE_ATTEMPTS) {
        return null;
      }

      if (Date.parse(request.expires_at) <= currentTime.getTime()) {
        return null;
      }

      const submittedHash = hashCode(code, request.code_salt);
      if (!safeHashEquals(submittedHash, request.code_hash) || request.tutor_id === null) {
        database.prepare(`
          UPDATE tutor_portal_codes SET attempts = attempts + 1 WHERE email_key = ?
        `).run(emailKey);
        return null;
      }

      const token = generateSessionToken();
      const expiresAt = new Date(currentTime.getTime() + SESSION_TTL_MS).toISOString();
      database.prepare(`
        DELETE FROM tutor_portal_sessions
        WHERE expires_at <= ? OR revoked_at <= ?
      `).run(currentTime.toISOString(), new Date(currentTime.getTime() - SESSION_TTL_MS).toISOString());
      database.prepare(`
        INSERT INTO tutor_portal_sessions (token_hash, tutor_id, created_at, expires_at)
        VALUES (?, ?, ?, ?)
      `).run(hashSessionToken(token), request.tutor_id, currentTime.toISOString(), expiresAt);
      database.prepare(`
        UPDATE tutor_portal_codes SET consumed_at = ? WHERE email_key = ?
      `).run(currentTime.toISOString(), emailKey);

      const tutor = database.prepare(`
        SELECT id, name, email FROM tutors WHERE id = ?
      `).get(request.tutor_id);
      return tutor ? { token, tutor } : null;
    });

    return transaction();
  }

  function getTutorForSession(token) {
    if (typeof token !== 'string' || token.length < 32) return null;
    return database.prepare(`
      SELECT t.id, t.name, t.email
      FROM tutor_portal_sessions s
      JOIN tutors t ON t.id = s.tutor_id
      WHERE s.token_hash = ?
        AND s.revoked_at IS NULL
        AND s.expires_at > ?
    `).get(hashSessionToken(token), now().toISOString()) || null;
  }

  function revokeSession(token) {
    if (typeof token !== 'string' || token.length < 32) return;
    database.prepare(`
      UPDATE tutor_portal_sessions SET revoked_at = ?
      WHERE token_hash = ? AND revoked_at IS NULL
    `).run(now().toISOString(), hashSessionToken(token));
  }

  return { requestCode, verifyCode, getTutorForSession, revokeSession };
}
