import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import multer from 'multer';
import fs from 'fs';
import { fileURLToPath } from 'url';
import db, { initDatabase, uploadsDir, dataDir, dbPath } from './db.js';
import { getLocalIPAddress } from './network.js';
import {
  signJwt,
  hashToken,
  generateRandomToken,
  validateSessionToken,
  authenticateRequest,
  requireRoles,
  logAudit,
  securityHeaders,
  isAllowedLanOrigin,
} from './security.js';
import {
  PREVENTIVE_CARE_TYPES,
  getPreventiveCareStatus,
  getPreventiveCareSelectSql,
  getPreventiveCareKey,
  isValidIsoDate,
} from './preventiveCare.js';
import { getManagementReport } from './reports.js';
import { isValidMobileOperationId } from './mobileSync.js';
import {
  isLoopbackAddress,
  isTutorEmailConfigured,
  isTutorPortalDevMode,
  sendTutorAccessCode,
} from './tutorEmail.js';
import {
  createTutorBooking,
  createTutorPortalService,
  TutorPortalInputError,
  TutorPortalNotFoundError,
  TutorPortalRateLimitError,
} from './tutorPortal.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize DB schema & sample data
initDatabase();
const tutorPortal = createTutorPortalService(db, {
  sendCode: (email, code) => {
    if (isTutorEmailConfigured()) return sendTutorAccessCode(email, code);
    if (!isTutorPortalDevMode()) {
      throw new Error('Configura SMTP o habilita el modo local de desarrollo para tutores.');
    }
    console.info(`[TUTOR PORTAL DEV] Código temporal: ${code}`);
  },
});

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 4000;
const CLIENT_PORT = process.env.CLIENT_PORT || 5173;

app.use(securityHeaders);
app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedLanOrigin(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Origen no permitido por política CORS'));
    }
  },
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));

// Strict Multer storage for mobile camera uploads (no public static /uploads)
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const ext = ALLOWED_EXTENSIONS.has(rawExt) ? rawExt : '.jpg';
    cb(null, `pet_${Date.now()}_${Math.round(Math.random() * 1e4)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || (ext && !ALLOWED_EXTENSIONS.has(ext))) {
      return cb(new Error('Formato de archivo no permitido. Solo JPG, PNG o WEBP.'));
    }
    cb(null, true);
  }
});

function removeUploadedFile(filePath) {
  if (!filePath) return;
  fs.unlink(filePath, (error) => {
    if (error && error.code !== 'ENOENT') {
      console.error('[MOBILE] No se pudo limpiar archivo repetido:', error.message);
    }
  });
}

// Broadcast to all authenticated WebSocket clients (PC + Mobile)
function broadcast(event, data) {
  const payload = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

function formatPreventiveCareRecord(record) {
  const isCurrent = Boolean(record.is_current);
  return {
    ...record,
    is_current: isCurrent,
    due_status: isCurrent ? getPreventiveCareStatus(record.next_due_date) : 'HISTORICO',
  };
}

function disconnectDeviceSockets(deviceId) {
  wss.clients.forEach(client => {
    if (client.deviceId && Number(client.deviceId) === Number(deviceId)) {
      client.close(4003, 'Dispositivo revocado');
    }
  });
}

wss.on('connection', (ws, req) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const token = url.searchParams.get('token');
    const authResult = validateSessionToken(token);
    if (!authResult.valid) {
      ws.close(4001, authResult.error || 'No autorizado');
      return;
    }
    ws.user = authResult.user;
    ws.deviceId = authResult.deviceId;
  } catch {
    ws.close(4001, 'Token inválido');
    return;
  }

  ws.send(JSON.stringify({ event: 'CONNECTED', message: 'Conectado al Servidor Local Veterinario' }));

  ws.on('message', (message) => {
    try {
      const parsed = JSON.parse(message.toString());
      if (parsed.event === 'PING') {
        ws.send(JSON.stringify({ event: 'PONG' }));
      }
    } catch {
      // ignore
    }
  });
});

// --- API ROUTES ---

// 1. System Info & LAN Pairing
app.get('/api/system/info', (req, res) => {
  const localIp = getLocalIPAddress();
  res.json({
    appName: process.env.VITE_APP_NAME || "VetCore",
    localIp,
    apiPort: PORT,
    clientPort: CLIENT_PORT,
    apiUrl: `http://${localIp}:${PORT}`,
    clientUrl: `http://${localIp}:${CLIENT_PORT}`,
    status: 'online',
    timestamp: new Date().toISOString()
  });
});

// Passwordless tutor portal. Clinical data is only returned for the authenticated tutor.
app.post('/api/portal/auth/request-code', async (req, res) => {
  const localDevRequest = isTutorPortalDevMode()
    && isLoopbackAddress(req.socket.remoteAddress);
  if (!isTutorEmailConfigured() && !localDevRequest) {
    return res.status(503).json({ error: 'El acceso de tutores requiere configurar el envío de correo SMTP.' });
  }

  try {
    tutorPortal.requestCode(req.body?.email, req.ip);
    res.status(202).json({
      message: 'Si el correo está asociado a una cuenta, recibirás un código de acceso.',
    });
  } catch (error) {
    if (error instanceof TutorPortalInputError) {
      return res.status(400).json({ error: error.message });
    }
    if (error instanceof TutorPortalRateLimitError) {
      return res.status(429).json({ error: 'Demasiadas solicitudes. Intenta nuevamente más tarde.' });
    }
    console.error('[TUTOR PORTAL] No se pudo solicitar acceso:', error.message);
    res.status(500).json({ error: 'No se pudo procesar la solicitud de acceso.' });
  }
});

app.post('/api/portal/auth/verify-code', (req, res) => {
  const session = tutorPortal.verifyCode(req.body?.email, req.body?.code);
  if (!session) {
    return res.status(401).json({ error: 'Código inválido, vencido o ya utilizado.' });
  }
  res.json(session);
});

function authenticateTutor(req, res, next) {
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  const tutor = tutorPortal.getTutorForSession(token);
  if (!tutor) {
    return res.status(401).json({ error: 'Sesión de tutor inválida o vencida.' });
  }
  req.tutor = tutor;
  req.tutorSessionToken = token;
  next();
}

app.delete('/api/portal/auth/session', authenticateTutor, (req, res) => {
  tutorPortal.revokeSession(req.tutorSessionToken);
  res.status(204).end();
});

app.get('/api/portal/me', authenticateTutor, (req, res) => {
  res.json(req.tutor);
});

app.get('/api/portal/patients', authenticateTutor, (req, res) => {
  const patients = db.prepare(`
    SELECT id, tutor_id, name, species, breed, sex, birth_date, weight_kg, allergies, photo_url
    FROM patients WHERE tutor_id = ? ORDER BY name
  `).all(req.tutor.id);
  res.json(patients);
});

app.get('/api/portal/patients/:id', authenticateTutor, (req, res) => {
  const patientId = Number(req.params.id);
  if (!Number.isSafeInteger(patientId) || patientId <= 0) {
    return res.status(400).json({ error: 'Identificador de paciente inválido.' });
  }

  const patient = db.prepare(`
    SELECT id, tutor_id, name, species, breed, sex, birth_date, weight_kg, allergies, notes, photo_url
    FROM patients WHERE id = ? AND tutor_id = ?
  `).get(patientId, req.tutor.id);
  if (!patient) return res.status(404).json({ error: 'Paciente no encontrado.' });

  const records = db.prepare(`
    SELECT id, patient_id, date, reason, subjective, objective_weight, objective_temp,
      objective_heart_rate, objective_respiratory_rate, objective_mucous_membranes,
      objective_general_exam, assessment, plan, vet_name, created_at
    FROM medical_records WHERE patient_id = ? ORDER BY date DESC
  `).all(patientId);
  const prescriptions = db.prepare(`
    SELECT id, medical_record_id, patient_id, medication_name, dose, frequency_hours,
      duration_days, instructions, is_retained, created_at
    FROM prescriptions WHERE patient_id = ? ORDER BY created_at DESC
  `).all(patientId);
  const preventiveCare = db.prepare(`
    ${getPreventiveCareSelectSql()}
    WHERE pcr.patient_id = ?
    ORDER BY pcr.performed_date DESC, pcr.id DESC
  `).all(patientId).map(formatPreventiveCareRecord);

  res.json({ patient, records, prescriptions, preventiveCare });
});

app.get('/api/portal/appointments', authenticateTutor, (req, res) => {
  const appointments = db.prepare(`
    SELECT a.id, a.patient_id, a.tutor_id, a.datetime, a.duration_minutes, a.reason,
      a.vet_name, a.status, a.created_at, p.name AS patient_name
    FROM appointments a
    LEFT JOIN patients p ON p.id = a.patient_id
    WHERE a.tutor_id = ?
    ORDER BY a.datetime DESC
  `).all(req.tutor.id);
  res.json(appointments);
});

app.post('/api/portal/appointments', authenticateTutor, (req, res) => {
  try {
    const appointment = createTutorBooking(db, {
      tutorId: req.tutor.id,
      patientId: Number(req.body?.patient_id),
      datetime: req.body?.datetime,
      reason: req.body?.reason,
    });
    broadcast('APPOINTMENT_UPDATED', appointment);
    res.status(201).json(appointment);
  } catch (error) {
    if (error instanceof TutorPortalInputError) return res.status(400).json({ error: error.message });
    if (error instanceof TutorPortalNotFoundError) return res.status(404).json({ error: error.message });
    console.error('[TUTOR PORTAL] No se pudo crear solicitud de cita:', error.message);
    res.status(500).json({ error: 'No se pudo crear la solicitud de cita.' });
  }
});

// 1B. Auth & Profile Selection (Sin contraseña obligatoria por ahora, con JWT firmado)
app.get('/api/auth/profiles', (req, res) => {
  const profiles = db.prepare(`
    SELECT id, name, username, role, active, created_at
    FROM users
    WHERE active = 1
    ORDER BY CASE role WHEN 'ADMIN' THEN 1 WHEN 'VET' THEN 2 WHEN 'TECH' THEN 3 ELSE 4 END, name ASC
  `).all();
  res.json(profiles);
});

app.post('/api/auth/select-profile', (req, res) => {
  const { userId, deviceToken } = req.body || {};
  if (!userId) {
    return res.status(400).json({ error: 'userId es obligatorio' });
  }

  const user = db.prepare('SELECT id, name, username, role, active FROM users WHERE id = ?').get(userId);
  if (!user || !user.active) {
    return res.status(404).json({ error: 'Usuario no encontrado o inactivo' });
  }

  let deviceId = null;
  if (deviceToken) {
    const tokenHash = hashToken(deviceToken);
    const device = db.prepare('SELECT id, revoked FROM paired_devices WHERE device_token_hash = ?').get(tokenHash);
    if (!device || device.revoked) {
      return res.status(401).json({ error: 'Dispositivo móvil no autorizado o revocado. Escanea un nuevo QR.' });
    }
    if (!['ADMIN', 'VET', 'TECH'].includes(user.role)) {
      return res.status(403).json({ error: 'Este rol no está habilitado para operar desde el asistente móvil' });
    }
    deviceId = device.id;
    db.prepare('UPDATE paired_devices SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?').run(deviceId);
  }

  const token = signJwt({ sub: user.id, role: user.role, deviceId });
  logAudit({
    user,
    action: 'USER_LOGIN',
    entity: 'users',
    entityId: user.id,
    details: { mode: deviceId ? 'mobile' : 'desktop', deviceId },
    ipAddress: req.ip,
  });

  res.json({ token, user, deviceId });
});

app.get('/api/auth/me', authenticateRequest, (req, res) => {
  res.json({ user: req.user, deviceId: req.deviceId });
});

// 1C. Secure QR Clinic Pairing & Paired Devices Management
app.post('/api/pairing/qr-token', authenticateRequest, requireRoles('ADMIN', 'VET'), (req, res) => {
  const rawToken = generateRandomToken(24);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString(); // 5 minutes

  db.prepare(`
    INSERT INTO pairing_tokens (token_hash, created_by_user_id, expires_at, used)
    VALUES (?, ?, ?, 0)
  `).run(tokenHash, req.user.id, expiresAt);

  logAudit({
    user: req.user,
    action: 'QR_TOKEN_GENERATED',
    entity: 'pairing_tokens',
    details: { expiresAt },
    ipAddress: req.ip,
  });

  res.status(201).json({ pairingToken: rawToken, expiresAt });
});

app.post('/api/pairing/exchange', (req, res) => {
  const { pairingToken, deviceName } = req.body || {};
  if (!pairingToken) {
    return res.status(400).json({ error: 'pairingToken es obligatorio' });
  }

  const tokenHash = hashToken(pairingToken);
  const record = db.prepare(`
    SELECT * FROM pairing_tokens
    WHERE token_hash = ? AND used = 0
  `).get(tokenHash);

  if (!record) {
    return res.status(401).json({ error: 'Código QR inválido o ya utilizado' });
  }

  if (new Date(record.expires_at).getTime() < Date.now()) {
    return res.status(401).json({ error: 'Código QR expirado. Genera uno nuevo desde el PC.' });
  }

  db.prepare('UPDATE pairing_tokens SET used = 1 WHERE id = ?').run(record.id);

  const rawDeviceToken = generateRandomToken(32);
  const deviceTokenHash = hashToken(rawDeviceToken);
  const safeName = (deviceName && String(deviceName).trim().slice(0, 60)) || 'Celular Clínico LAN';

  const deviceInfo = db.prepare(`
    INSERT INTO paired_devices (device_name, device_token_hash, revoked)
    VALUES (?, ?, 0)
  `).run(safeName, deviceTokenHash);

  const device = db.prepare('SELECT id, device_name, paired_at, last_seen_at, revoked FROM paired_devices WHERE id = ?').get(deviceInfo.lastInsertRowid);

  // Default mobile user: prefer active TECH, fallback to active VET or ADMIN
  const defaultUser = db.prepare(`
    SELECT id, name, username, role, active
    FROM users
    WHERE active = 1 AND role IN ('TECH', 'VET', 'ADMIN')
    ORDER BY CASE role WHEN 'TECH' THEN 1 WHEN 'VET' THEN 2 ELSE 3 END, id ASC
    LIMIT 1
  `).get();

  if (!defaultUser) {
    return res.status(500).json({ error: 'No hay usuarios clínicos activos disponibles para móvil' });
  }

  const jwtToken = signJwt({ sub: defaultUser.id, role: defaultUser.role, deviceId: device.id });

  logAudit({
    user: defaultUser,
    action: 'DEVICE_PAIRED',
    entity: 'paired_devices',
    entityId: device.id,
    details: { deviceName: safeName },
    ipAddress: req.ip,
  });

  broadcast('DEVICE_PAIRED', device);
  res.status(201).json({
    deviceToken: rawDeviceToken,
    token: jwtToken,
    user: defaultUser,
    device,
  });
});

app.get('/api/devices', authenticateRequest, requireRoles('ADMIN'), (req, res) => {
  const devices = db.prepare(`
    SELECT id, device_name, paired_at, last_seen_at, revoked
    FROM paired_devices
    ORDER BY paired_at DESC
  `).all();
  res.json(devices);
});

app.patch('/api/devices/:id/revoke', authenticateRequest, requireRoles('ADMIN'), (req, res) => {
  const deviceId = Number(req.params.id);
  const existing = db.prepare('SELECT id, device_name FROM paired_devices WHERE id = ?').get(deviceId);
  if (!existing) {
    return res.status(404).json({ error: 'Dispositivo no encontrado' });
  }

  db.prepare('UPDATE paired_devices SET revoked = 1 WHERE id = ?').run(deviceId);
  disconnectDeviceSockets(deviceId);

  logAudit({
    user: req.user,
    action: 'DEVICE_REVOKED',
    entity: 'paired_devices',
    entityId: deviceId,
    details: { deviceName: existing.device_name },
    ipAddress: req.ip,
  });

  broadcast('DEVICE_REVOKED', { deviceId });
  res.json({ success: true, deviceId });
});

// 1D. Users Management (ADMIN only)
app.get('/api/users', authenticateRequest, requireRoles('ADMIN'), (req, res) => {
  const users = db.prepare('SELECT id, name, username, role, active, created_at FROM users ORDER BY id ASC').all();
  res.json(users);
});

app.post('/api/users', authenticateRequest, requireRoles('ADMIN'), (req, res) => {
  const { name, username, role } = req.body || {};
  const validRoles = ['ADMIN', 'VET', 'TECH', 'RECEPTION'];
  if (!name || !username || !validRoles.includes(role)) {
    return res.status(400).json({ error: 'Nombre, username y rol válido (ADMIN, VET, TECH, RECEPTION) son obligatorios' });
  }

  try {
    const info = db.prepare(`
      INSERT INTO users (name, username, role, active)
      VALUES (?, ?, ?, 1)
    `).run(String(name).trim(), String(username).trim().toLowerCase(), role);

    const newUser = db.prepare('SELECT id, name, username, role, active, created_at FROM users WHERE id = ?').get(info.lastInsertRowid);
    logAudit({
      user: req.user,
      action: 'USER_CREATED',
      entity: 'users',
      entityId: newUser.id,
      details: { username: newUser.username, role: newUser.role },
      ipAddress: req.ip,
    });
    res.status(201).json(newUser);
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'El nombre de usuario ya existe' });
    }
    throw err;
  }
});

app.patch('/api/users/:id', authenticateRequest, requireRoles('ADMIN'), (req, res) => {
  const userId = Number(req.params.id);
  const existing = db.prepare('SELECT id, name, username, role, active FROM users WHERE id = ?').get(userId);
  if (!existing) {
    return res.status(404).json({ error: 'Usuario no encontrado' });
  }

  const { name, role, active } = req.body || {};
  const validRoles = ['ADMIN', 'VET', 'TECH', 'RECEPTION'];
  const nextRole = role && validRoles.includes(role) ? role : existing.role;
  const nextActive = typeof active === 'boolean' ? (active ? 1 : 0) : (active === 0 || active === 1 ? active : existing.active);
  const nextName = name ? String(name).trim() : existing.name;

  if (userId === req.user.id && nextActive === 0) {
    return res.status(400).json({ error: 'No puedes desactivar tu propio usuario en sesión' });
  }

  db.prepare('UPDATE users SET name = ?, role = ?, active = ? WHERE id = ?').run(nextName, nextRole, nextActive, userId);
  const updated = db.prepare('SELECT id, name, username, role, active, created_at FROM users WHERE id = ?').get(userId);

  logAudit({
    user: req.user,
    action: 'USER_UPDATED',
    entity: 'users',
    entityId: userId,
    details: { name: nextName, role: nextRole, active: nextActive },
    ipAddress: req.ip,
  });

  res.json(updated);
});

// 1E. Audit Logs & Database Backup (ADMIN only)
app.get('/api/audit-logs', authenticateRequest, requireRoles('ADMIN'), (req, res) => {
  const logs = db.prepare(`
    SELECT * FROM audit_logs
    ORDER BY created_at DESC, id DESC
    LIMIT 150
  `).all();
  res.json(logs);
});

app.get('/api/system/backup', authenticateRequest, requireRoles('ADMIN'), async (req, res) => {
  try {
    const backupsDir = path.join(dataDir, 'backups');
    if (!fs.existsSync(backupsDir)) {
      fs.mkdirSync(backupsDir, { recursive: true });
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `vet_backup_${stamp}.sqlite`;
    const backupFilePath = path.join(backupsDir, filename);

    await db.backup(backupFilePath);

    logAudit({
      user: req.user,
      action: 'DB_BACKUP_CREATED',
      entity: 'system',
      details: { filename, sourceDb: path.basename(dbPath) },
      ipAddress: req.ip,
    });

    res.download(backupFilePath, filename);
  } catch (err) {
    res.status(500).json({ error: `Error al generar respaldo: ${err.message}` });
  }
});

// 1F. Authenticated Clinical Uploads Access
app.get('/api/uploads/:filename', authenticateRequest, (req, res) => {
  const safeName = path.basename(req.params.filename);
  const fullPath = path.join(uploadsDir, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Archivo no encontrado' });
  }
  res.sendFile(fullPath);
});

// 2. Tutors
app.get('/api/tutors', authenticateRequest, requireRoles('ADMIN', 'VET', 'RECEPTION'), (req, res) => {
  const tutors = db.prepare('SELECT * FROM tutors ORDER BY name ASC').all();
  res.json(tutors);
});

app.post('/api/tutors', authenticateRequest, requireRoles('ADMIN', 'VET', 'RECEPTION'), (req, res) => {
  const { name, rut_or_dni, phone, email, address } = req.body;
  if (!name || !phone) {
    return res.status(400).json({ error: 'Nombre y teléfono son obligatorios' });
  }
  const stmt = db.prepare(`
    INSERT INTO tutors (name, rut_or_dni, phone, email, address)
    VALUES (?, ?, ?, ?, ?)
  `);
  const info = stmt.run(name, rut_or_dni || '', phone, email || '', address || '');
  const newTutor = db.prepare('SELECT * FROM tutors WHERE id = ?').get(info.lastInsertRowid);
  broadcast('TUTOR_CREATED', newTutor);
  res.status(201).json(newTutor);
});

// 3. Patients
app.get('/api/patients', authenticateRequest, requireRoles('ADMIN', 'VET', 'TECH', 'RECEPTION'), (req, res) => {
  const patients = db.prepare(`
    SELECT p.*, t.name as tutor_name, t.phone as tutor_phone, t.email as tutor_email
    FROM patients p
    JOIN tutors t ON p.tutor_id = t.id
    ORDER BY p.name ASC
  `).all();
  res.json(patients);
});

app.get('/api/patients/:id', authenticateRequest, requireRoles('ADMIN', 'VET', 'TECH', 'RECEPTION'), (req, res) => {
  const patient = db.prepare(`
    SELECT p.*, t.name as tutor_name, t.phone as tutor_phone, t.email as tutor_email, t.address as tutor_address, t.rut_or_dni as tutor_rut
    FROM patients p
    JOIN tutors t ON p.tutor_id = t.id
    WHERE p.id = ?
  `).get(req.params.id);

  if (!patient) return res.status(404).json({ error: 'Paciente no encontrado' });

  const records = db.prepare(`
    SELECT * FROM medical_records WHERE patient_id = ? ORDER BY date DESC
  `).all(req.params.id);

  const prescriptions = db.prepare(`
    SELECT * FROM prescriptions WHERE patient_id = ? ORDER BY created_at DESC
  `).all(req.params.id);

  const photos = db.prepare(`
    SELECT * FROM patient_photos WHERE patient_id = ? ORDER BY created_at DESC
  `).all(req.params.id);

  res.json({ ...patient, records, prescriptions, photos });
});

app.post('/api/patients', authenticateRequest, requireRoles('ADMIN', 'VET', 'RECEPTION'), (req, res) => {
  const { tutor_id, name, species, breed, sex, birth_date, chip_number, weight_kg, allergies, notes } = req.body;
  if (!tutor_id || !name || !species) {
    return res.status(400).json({ error: 'Tutor, nombre y especie son obligatorios' });
  }
  const stmt = db.prepare(`
    INSERT INTO patients (tutor_id, name, species, breed, sex, birth_date, chip_number, weight_kg, allergies, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(tutor_id, name, species, breed || '', sex || 'Macho', birth_date || '', chip_number || '', weight_kg || 0, allergies || '', notes || '');
  const newPatient = db.prepare('SELECT * FROM patients WHERE id = ?').get(info.lastInsertRowid);
  broadcast('PATIENT_CREATED', newPatient);
  res.status(201).json(newPatient);
});

app.put('/api/patients/:id', authenticateRequest, requireRoles('ADMIN', 'VET', 'RECEPTION'), (req, res) => {
  const { name, species, breed, sex, birth_date, chip_number, weight_kg, allergies, notes } = req.body;
  db.prepare(`
    UPDATE patients
    SET name = ?, species = ?, breed = ?, sex = ?, birth_date = ?, chip_number = ?, weight_kg = ?, allergies = ?, notes = ?
    WHERE id = ?
  `).run(name, species, breed, sex, birth_date, chip_number, weight_kg, allergies, notes, req.params.id);

  const updated = db.prepare('SELECT * FROM patients WHERE id = ?').get(req.params.id);
  broadcast('PATIENT_UPDATED', updated);
  res.json(updated);
});

// 4. Medical Records (SOAP) + Prescriptions
app.post('/api/patients/:id/records', authenticateRequest, requireRoles('ADMIN', 'VET'), (req, res) => {
  const patientId = req.params.id;
  const {
    reason, subjective, objective_weight, objective_temp, objective_heart_rate,
    objective_respiratory_rate, objective_mucous_membranes, objective_general_exam,
    assessment, plan, vet_name, prescriptions = [], inventory_deductions = []
  } = req.body;

  if (!reason || !assessment || !plan) {
    return res.status(400).json({ error: 'Motivo, Diagnóstico (Assessment) y Plan son requeridos' });
  }

  // Update patient's current weight if provided in objective exam
  if (objective_weight) {
    db.prepare('UPDATE patients SET weight_kg = ? WHERE id = ?').run(objective_weight, patientId);
  }

  const insertRecord = db.prepare(`
    INSERT INTO medical_records (
      patient_id, reason, subjective, objective_weight, objective_temp,
      objective_heart_rate, objective_respiratory_rate, objective_mucous_membranes,
      objective_general_exam, assessment, plan, vet_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const recordInfo = insertRecord.run(
    patientId, reason, subjective || '', objective_weight || null,
    objective_temp || null, objective_heart_rate || null, objective_respiratory_rate || null,
    objective_mucous_membranes || '', objective_general_exam || '',
    assessment, plan, vet_name || req.user.name || 'Dr. Médico Veterinario'
  );

  const recordId = recordInfo.lastInsertRowid;

  // Insert prescriptions
  if (Array.isArray(prescriptions) && prescriptions.length > 0) {
    const insertPresc = db.prepare(`
      INSERT INTO prescriptions (medical_record_id, patient_id, medication_name, dose, frequency_hours, duration_days, instructions, is_retained)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of prescriptions) {
      if (p.medication_name) {
        insertPresc.run(recordId, patientId, p.medication_name, p.dose || '', p.frequency_hours || 24, p.duration_days || 5, p.instructions || '', p.is_retained ? 1 : 0);
      }
    }
  }

  // Auto-deduct inventory if medications/vaccines were used
  if (Array.isArray(inventory_deductions) && inventory_deductions.length > 0) {
    const updateStock = db.prepare('UPDATE inventory SET stock = MAX(0, stock - ?) WHERE id = ?');
    for (const d of inventory_deductions) {
      if (d.inventory_id && d.quantity) {
        updateStock.run(d.quantity, d.inventory_id);
      }
    }
  }

  const completeRecord = db.prepare('SELECT * FROM medical_records WHERE id = ?').get(recordId);
  const createdPrescriptions = db.prepare('SELECT * FROM prescriptions WHERE medical_record_id = ?').all(recordId);

  logAudit({
    user: req.user,
    action: createdPrescriptions.length > 0 ? 'SOAP_AND_PRESCRIPTION_CREATED' : 'SOAP_RECORD_CREATED',
    entity: 'medical_records',
    entityId: recordId,
    details: { patientId, prescriptionsCount: createdPrescriptions.length, hasRetained: createdPrescriptions.some(p => p.is_retained === 1) },
    ipAddress: req.ip,
  });

  broadcast('RECORD_CREATED', { patientId, record: completeRecord, prescriptions: createdPrescriptions });
  res.status(201).json({ record: completeRecord, prescriptions: createdPrescriptions });
});

// Preventive care history and due-date tracking
app.get('/api/patients/:id/preventive-care', authenticateRequest, requireRoles('ADMIN', 'VET', 'TECH', 'RECEPTION'), (req, res) => {
  const patientId = Number(req.params.id);
  if (!Number.isSafeInteger(patientId) || patientId <= 0) {
    return res.status(400).json({ error: 'Identificador de paciente inválido' });
  }

  const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Paciente no encontrado' });
  }

  const records = db.prepare(`
    ${getPreventiveCareSelectSql()}
    WHERE pcr.patient_id = ?
    ORDER BY pcr.performed_date DESC, pcr.id DESC
  `).all(patientId);

  res.json(records.map(formatPreventiveCareRecord));
});

app.post('/api/patients/:id/preventive-care', authenticateRequest, requireRoles('ADMIN', 'VET'), (req, res) => {
  const patientId = Number(req.params.id);
  const {
    type,
    name,
    performed_date,
    next_due_date,
    inventory_id,
    batch_number,
    notes,
    client_operation_id: clientOperationId,
  } = req.body || {};

  if (clientOperationId !== undefined && clientOperationId !== null && !isValidMobileOperationId(clientOperationId)) {
    return res.status(400).json({ error: 'Identificador de operación móvil inválido' });
  }
  if (clientOperationId) {
    const existing = db.prepare(`
      ${getPreventiveCareSelectSql()}
      WHERE pcr.client_operation_id = ?
    `).get(clientOperationId);
    if (existing) return res.json(formatPreventiveCareRecord(existing));
  }

  if (!Number.isSafeInteger(patientId) || patientId <= 0) {
    return res.status(400).json({ error: 'Identificador de paciente inválido' });
  }
  if (!db.prepare('SELECT id FROM patients WHERE id = ?').get(patientId)) {
    return res.status(404).json({ error: 'Paciente no encontrado' });
  }

  const normalizedType = typeof type === 'string' ? type.trim().toUpperCase() : '';
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedBatch = typeof batch_number === 'string' ? batch_number.trim() : '';
  const normalizedNotes = typeof notes === 'string' ? notes.trim() : '';
  const normalizedNextDueDate = next_due_date === '' || next_due_date === undefined
    ? null
    : next_due_date;

  if ((batch_number !== undefined && batch_number !== null && typeof batch_number !== 'string')
    || (notes !== undefined && notes !== null && typeof notes !== 'string')) {
    return res.status(400).json({ error: 'El lote y las notas deben ser texto' });
  }
  if (!PREVENTIVE_CARE_TYPES.includes(normalizedType)) {
    return res.status(400).json({ error: 'Tipo de atención preventiva inválido' });
  }
  if (!normalizedName || normalizedName.length > 120) {
    return res.status(400).json({ error: 'El nombre es obligatorio y no debe superar 120 caracteres' });
  }
  if (!isValidIsoDate(performed_date)) {
    return res.status(400).json({ error: 'La fecha de aplicación debe ser válida' });
  }
  if (normalizedNextDueDate !== null && !isValidIsoDate(normalizedNextDueDate)) {
    return res.status(400).json({ error: 'La próxima fecha debe ser válida' });
  }
  if (normalizedNextDueDate && normalizedNextDueDate < performed_date) {
    return res.status(400).json({ error: 'La próxima fecha no puede ser anterior a la fecha de aplicación' });
  }
  if (normalizedBatch.length > 100 || normalizedNotes.length > 2000) {
    return res.status(400).json({ error: 'Lote o notas superan el largo permitido' });
  }

  let inventoryItem = null;
  let inventoryId = null;
  if (inventory_id !== undefined && inventory_id !== null && inventory_id !== '') {
    if (typeof inventory_id !== 'number' && (typeof inventory_id !== 'string' || !/^\d+$/.test(inventory_id))) {
      return res.status(400).json({ error: 'Producto de inventario inválido' });
    }
    inventoryId = Number(inventory_id);
    if (!Number.isSafeInteger(inventoryId) || inventoryId <= 0) {
      return res.status(400).json({ error: 'Producto de inventario inválido' });
    }

    inventoryItem = db.prepare('SELECT id, name, category, batch_number FROM inventory WHERE id = ?').get(inventoryId);
    if (!inventoryItem) {
      return res.status(404).json({ error: 'Producto de inventario no encontrado' });
    }
    if (!['VACUNA', 'MEDICAMENTO'].includes(inventoryItem.category)) {
      return res.status(400).json({ error: 'Selecciona una vacuna o medicamento del inventario' });
    }
  }

  const result = db.prepare(`
    INSERT INTO preventive_care_records (
      patient_id, type, name, care_key, performed_date, next_due_date, inventory_id,
      product_name, batch_number, vet_name, notes, client_operation_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    patientId,
    normalizedType,
    normalizedName,
    getPreventiveCareKey(normalizedName),
    performed_date,
    normalizedNextDueDate,
    inventoryId,
    inventoryItem?.name || null,
    normalizedBatch || inventoryItem?.batch_number || null,
    req.user.name,
    normalizedNotes,
    clientOperationId || null
  );

  const record = db.prepare(`
    ${getPreventiveCareSelectSql()}
    WHERE pcr.id = ?
  `).get(result.lastInsertRowid);
  const responseRecord = formatPreventiveCareRecord(record);

  logAudit({
    user: req.user,
    action: 'PREVENTIVE_CARE_RECORDED',
    entity: 'preventive_care_records',
    entityId: record.id,
    details: { patientId, type: normalizedType, nextDueDate: normalizedNextDueDate },
    ipAddress: req.ip,
  });
  broadcast('PREVENTIVE_CARE_UPDATED', { patientId, record: responseRecord });
  res.status(201).json(responseRecord);
});

app.patch('/api/preventive-care/:id/schedule', authenticateRequest, requireRoles('ADMIN', 'VET'), (req, res) => {
  const recordId = Number(req.params.id);
  if (!Number.isSafeInteger(recordId) || recordId <= 0) {
    return res.status(400).json({ error: 'Identificador de registro inválido' });
  }
  if (!req.body || !Object.prototype.hasOwnProperty.call(req.body, 'next_due_date')) {
    return res.status(400).json({ error: 'Debes indicar la próxima fecha o dejarla vacía' });
  }

  const record = db.prepare('SELECT * FROM preventive_care_records WHERE id = ?').get(recordId);
  if (!record) {
    return res.status(404).json({ error: 'Registro preventivo no encontrado' });
  }

  const nextDueDate = req.body.next_due_date === '' || req.body.next_due_date === null
    ? null
    : req.body.next_due_date;
  if (nextDueDate !== null && !isValidIsoDate(nextDueDate)) {
    return res.status(400).json({ error: 'La próxima fecha debe ser válida' });
  }
  if (nextDueDate && nextDueDate < record.performed_date) {
    return res.status(400).json({ error: 'La próxima fecha no puede ser anterior a la fecha de aplicación' });
  }

  db.prepare('UPDATE preventive_care_records SET next_due_date = ? WHERE id = ?')
    .run(nextDueDate, recordId);
  const updated = db.prepare(`
    ${getPreventiveCareSelectSql()}
    WHERE pcr.id = ?
  `).get(recordId);
  const responseRecord = formatPreventiveCareRecord(updated);

  logAudit({
    user: req.user,
    action: 'PREVENTIVE_CARE_RESCHEDULED',
    entity: 'preventive_care_records',
    entityId: recordId,
    details: { patientId: record.patient_id, nextDueDate },
    ipAddress: req.ip,
  });
  broadcast('PREVENTIVE_CARE_UPDATED', { patientId: record.patient_id, record: responseRecord });
  res.json(responseRecord);
});

// 5. Patient Photos Upload (Mobile Camera Direct Upload)
app.post('/api/patients/:id/photos', authenticateRequest, requireRoles('ADMIN', 'VET', 'TECH'), (req, res) => {
  upload.single('photo')(req, res, (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'Error al procesar imagen' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No se subió ningún archivo de imagen' });
    }

    const patientId = Number(req.params.id);
    const clientOperationId = req.body?.client_operation_id;
    if (!Number.isSafeInteger(patientId) || patientId <= 0) {
      removeUploadedFile(req.file.path);
      return res.status(400).json({ error: 'Identificador de paciente inválido' });
    }
    if (clientOperationId !== undefined && clientOperationId !== null && !isValidMobileOperationId(clientOperationId)) {
      removeUploadedFile(req.file.path);
      return res.status(400).json({ error: 'Identificador de operación móvil inválido' });
    }
    if (clientOperationId) {
      const existing = db.prepare('SELECT * FROM patient_photos WHERE client_operation_id = ?')
        .get(clientOperationId);
      if (existing) {
        removeUploadedFile(req.file.path);
        return res.json(existing);
      }
    }
    if (!db.prepare('SELECT id FROM patients WHERE id = ?').get(patientId)) {
      removeUploadedFile(req.file.path);
      return res.status(404).json({ error: 'Paciente no encontrado' });
    }

    const { category = 'EVOLUCION', description = '' } = req.body;
    const relativePath = `/api/uploads/${req.file.filename}`;

    const stmt = db.prepare(`
      INSERT INTO patient_photos (patient_id, file_path, category, description, client_operation_id)
      VALUES (?, ?, ?, ?, ?)
    `);
    const info = stmt.run(patientId, relativePath, category, description, clientOperationId || null);
    const photo = db.prepare('SELECT * FROM patient_photos WHERE id = ?').get(info.lastInsertRowid);

    logAudit({
      user: req.user,
      action: 'PATIENT_PHOTO_UPLOADED',
      entity: 'patient_photos',
      entityId: photo.id,
      details: { patientId, category, deviceId: req.deviceId },
      ipAddress: req.ip,
    });

    broadcast('PHOTO_UPLOADED', { patientId, photo });
    res.status(201).json(photo);
  });
});

// 6. Appointments & Status Management
app.get('/api/appointments', authenticateRequest, requireRoles('ADMIN', 'VET', 'TECH', 'RECEPTION'), (req, res) => {
  const appts = db.prepare(`
    SELECT a.*, p.name as patient_name, p.species as patient_species, t.name as tutor_name, t.phone as tutor_phone
    FROM appointments a
    LEFT JOIN patients p ON a.patient_id = p.id
    LEFT JOIN tutors t ON a.tutor_id = t.id
    ORDER BY a.datetime ASC
  `).all();
  res.json(appts);
});

app.post('/api/appointments', authenticateRequest, requireRoles('ADMIN', 'VET', 'RECEPTION'), (req, res) => {
  const {
    patient_id,
    tutor_id,
    datetime,
    duration_minutes = 30,
    reason,
    vet_name,
    status = 'PROGRAMADA',
    notes = '',
    client_operation_id: clientOperationId,
  } = req.body;
  if (clientOperationId !== undefined && clientOperationId !== null && !isValidMobileOperationId(clientOperationId)) {
    return res.status(400).json({ error: 'Identificador de operación móvil inválido' });
  }
  if (!datetime || !reason) {
    return res.status(400).json({ error: 'Fecha/Hora y motivo son requeridos' });
  }

  if (clientOperationId) {
    const existing = db.prepare(`
      SELECT a.*, p.name as patient_name, p.species as patient_species, t.name as tutor_name, t.phone as tutor_phone
      FROM appointments a
      LEFT JOIN patients p ON a.patient_id = p.id
      LEFT JOIN tutors t ON a.tutor_id = t.id
      WHERE a.client_operation_id = ?
    `).get(clientOperationId);
    if (existing) return res.json(existing);
  }

  const stmt = db.prepare(`
    INSERT INTO appointments (
      patient_id, tutor_id, datetime, duration_minutes, reason, vet_name, status, notes, client_operation_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    patient_id || null,
    tutor_id || null,
    datetime,
    duration_minutes,
    reason,
    vet_name || 'Dr. Médico Veterinario',
    status,
    notes,
    clientOperationId || null
  );
  const newAppt = db.prepare(`
    SELECT a.*, p.name as patient_name, t.name as tutor_name
    FROM appointments a
    LEFT JOIN patients p ON a.patient_id = p.id
    LEFT JOIN tutors t ON a.tutor_id = t.id
    WHERE a.id = ?
  `).get(info.lastInsertRowid);

  broadcast('APPOINTMENT_UPDATED', newAppt);
  res.status(201).json(newAppt);
});

app.patch('/api/appointments/:id/status', authenticateRequest, requireRoles('ADMIN', 'VET', 'RECEPTION'), (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(status, req.params.id);
  const updated = db.prepare(`
    SELECT a.*, p.name as patient_name, t.name as tutor_name
    FROM appointments a
    LEFT JOIN patients p ON a.patient_id = p.id
    LEFT JOIN tutors t ON a.tutor_id = t.id
    WHERE a.id = ?
  `).get(req.params.id);

  broadcast('APPOINTMENT_UPDATED', updated);
  res.json(updated);
});

// 7. Inventory & Pharmacy
app.get('/api/inventory', authenticateRequest, requireRoles('ADMIN', 'VET', 'TECH', 'RECEPTION'), (req, res) => {
  const items = db.prepare('SELECT * FROM inventory ORDER BY category, name ASC').all();
  res.json(items);
});

app.post('/api/inventory', authenticateRequest, requireRoles('ADMIN'), (req, res) => {
  const { name, category, sku_barcode, stock = 0, min_stock = 5, unit = 'unidad', price, cost = 0, batch_number, expiry_date } = req.body;
  if (!name || !category || price === undefined) {
    return res.status(400).json({ error: 'Nombre, categoría y precio son obligatorios' });
  }
  const stmt = db.prepare(`
    INSERT INTO inventory (name, category, sku_barcode, stock, min_stock, unit, price, cost, batch_number, expiry_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(name, category, sku_barcode || null, stock, min_stock, unit, price, cost, batch_number || null, expiry_date || null);
  const item = db.prepare('SELECT * FROM inventory WHERE id = ?').get(info.lastInsertRowid);

  logAudit({
    user: req.user,
    action: 'INVENTORY_ITEM_CREATED',
    entity: 'inventory',
    entityId: item.id,
    details: { name: item.name, stock: item.stock, batch_number: item.batch_number },
    ipAddress: req.ip,
  });

  broadcast('INVENTORY_UPDATED', item);
  res.status(201).json(item);
});

app.patch('/api/inventory/:id/stock', authenticateRequest, requireRoles('ADMIN'), (req, res) => {
  const { delta, new_stock } = req.body;
  const previous = db.prepare('SELECT id, name, stock FROM inventory WHERE id = ?').get(req.params.id);
  if (!previous) {
    return res.status(404).json({ error: 'Producto no encontrado' });
  }

  if (new_stock !== undefined) {
    db.prepare('UPDATE inventory SET stock = ? WHERE id = ?').run(new_stock, req.params.id);
  } else if (delta !== undefined) {
    db.prepare('UPDATE inventory SET stock = MAX(0, stock + ?) WHERE id = ?').run(delta, req.params.id);
  }
  const item = db.prepare('SELECT * FROM inventory WHERE id = ?').get(req.params.id);

  logAudit({
    user: req.user,
    action: 'INVENTORY_STOCK_ADJUSTED',
    entity: 'inventory',
    entityId: item.id,
    details: { name: item.name, previousStock: previous.stock, newStock: item.stock, delta },
    ipAddress: req.ip,
  });

  broadcast('INVENTORY_UPDATED', item);
  res.json(item);
});

// 8. Hospitalization Board & Clinical Logs
app.get('/api/hospitalization', authenticateRequest, requireRoles('ADMIN', 'VET', 'TECH'), (req, res) => {
  const stays = db.prepare(`
    SELECT h.*, p.name as patient_name, p.species as patient_species, p.breed as patient_breed, p.weight_kg as patient_weight, t.name as tutor_name, t.phone as tutor_phone
    FROM hospitalization_stays h
    JOIN patients p ON h.patient_id = p.id
    JOIN tutors t ON p.tutor_id = t.id
    WHERE h.status = 'ACTIVO'
    ORDER BY h.entry_date DESC
  `).all();

  const staysWithLogs = stays.map(s => {
    const logs = db.prepare('SELECT * FROM hospitalization_logs WHERE stay_id = ? ORDER BY timestamp DESC').all(s.id);
    return { ...s, logs };
  });

  res.json(staysWithLogs);
});

app.post('/api/hospitalization', authenticateRequest, requireRoles('ADMIN', 'VET'), (req, res) => {
  const { patient_id, cage_number, reason, notes } = req.body;
  if (!patient_id || !cage_number || !reason) {
    return res.status(400).json({ error: 'Paciente, jaula y motivo de internación son obligatorios' });
  }
  const stmt = db.prepare(`
    INSERT INTO hospitalization_stays (patient_id, cage_number, reason, notes)
    VALUES (?, ?, ?, ?)
  `);
  const info = stmt.run(patient_id, cage_number, reason, notes || '');
  const stay = db.prepare('SELECT * FROM hospitalization_stays WHERE id = ?').get(info.lastInsertRowid);

  logAudit({
    user: req.user,
    action: 'HOSPITALIZATION_ADMITTED',
    entity: 'hospitalization_stays',
    entityId: stay.id,
    details: { patient_id, cage_number, reason },
    ipAddress: req.ip,
  });

  broadcast('HOSPITALIZATION_UPDATED', stay);
  res.status(201).json(stay);
});

app.post('/api/hospitalization/:id/logs', authenticateRequest, requireRoles('ADMIN', 'VET', 'TECH'), (req, res) => {
  const stayId = Number(req.params.id);
  const {
    temperature,
    heart_rate,
    medication_administered,
    food_water_intake,
    notes,
    vet_or_tech_name,
    client_operation_id: clientOperationId,
  } = req.body || {};
  if (!Number.isSafeInteger(stayId) || stayId <= 0) {
    return res.status(400).json({ error: 'Identificador de hospitalización inválido' });
  }
  if (clientOperationId !== undefined && clientOperationId !== null && !isValidMobileOperationId(clientOperationId)) {
    return res.status(400).json({ error: 'Identificador de operación móvil inválido' });
  }
  if (clientOperationId) {
    const existing = db.prepare(`
      SELECT * FROM hospitalization_logs WHERE client_operation_id = ?
    `).get(clientOperationId);
    if (existing) return res.json(existing);
  }

  const stay = db.prepare('SELECT id, status FROM hospitalization_stays WHERE id = ?').get(stayId);
  if (!stay) return res.status(404).json({ error: 'Hospitalización no encontrada' });
  if (stay.status !== 'ACTIVO') {
    return res.status(409).json({ error: 'La hospitalización ya no está activa; revisa el control pendiente.' });
  }

  const stmt = db.prepare(`
    INSERT INTO hospitalization_logs (
      stay_id, temperature, heart_rate, medication_administered,
      food_water_intake, notes, vet_or_tech_name, client_operation_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    stayId,
    temperature || null,
    heart_rate || null,
    medication_administered || '',
    food_water_intake || '',
    notes || '',
    vet_or_tech_name || req.user.name || 'Enfermería Vet',
    clientOperationId || null
  );
  const log = db.prepare('SELECT * FROM hospitalization_logs WHERE id = ?').get(info.lastInsertRowid);

  broadcast('HOSPITALIZATION_LOG_ADDED', { stayId, log });
  res.status(201).json(log);
});

app.patch('/api/hospitalization/:id/discharge', authenticateRequest, requireRoles('ADMIN', 'VET'), (req, res) => {
  db.prepare(`
    UPDATE hospitalization_stays
    SET status = 'ALTA', exit_date = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(req.params.id);

  logAudit({
    user: req.user,
    action: 'HOSPITALIZATION_DISCHARGED',
    entity: 'hospitalization_stays',
    entityId: req.params.id,
    ipAddress: req.ip,
  });

  broadcast('HOSPITALIZATION_UPDATED', { id: req.params.id, status: 'ALTA' });
  res.json({ success: true, message: 'Paciente dado de alta' });
});

// 9. Point of Sale (POS) & Cash Movements
app.get('/api/cash/status', authenticateRequest, requireRoles('ADMIN', 'RECEPTION'), (req, res) => {
  const movements = db.prepare('SELECT * FROM cash_movements ORDER BY date DESC LIMIT 50').all();
  const summary = db.prepare(`
    SELECT 
      SUM(CASE WHEN type IN ('APERTURA', 'INGRESO_VENTA', 'INGRESO_EXTRA') THEN amount ELSE 0 END) as total_in,
      SUM(CASE WHEN type IN ('EGRESO_GASTO') THEN amount ELSE 0 END) as total_out
    FROM cash_movements
  `).get();

  const balance = (summary.total_in || 0) - (summary.total_out || 0);
  res.json({ balance, total_in: summary.total_in || 0, total_out: summary.total_out || 0, movements });
});

app.post('/api/sales', authenticateRequest, requireRoles('ADMIN', 'RECEPTION'), (req, res) => {
  const { tutor_id, items = [], payment_method = 'EFECTIVO' } = req.body;
  if (!items || items.length === 0) {
    return res.status(400).json({ error: 'La venta debe contener al menos un ítem' });
  }

  let total = 0;
  for (const item of items) {
    total += (item.quantity * item.unit_price);
  }

  const insertSale = db.prepare(`
    INSERT INTO sales (tutor_id, total, payment_method)
    VALUES (?, ?, ?)
  `);
  const saleInfo = insertSale.run(tutor_id || null, total, payment_method);
  const saleId = saleInfo.lastInsertRowid;

  const insertItem = db.prepare(`
    INSERT INTO sale_items (sale_id, inventory_id, item_name, quantity, unit_price, subtotal)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const updateStock = db.prepare('UPDATE inventory SET stock = MAX(0, stock - ?) WHERE id = ?');

  for (const item of items) {
    const subtotal = item.quantity * item.unit_price;
    insertItem.run(saleId, item.inventory_id || null, item.item_name, item.quantity, item.unit_price, subtotal);
    if (item.inventory_id) {
      updateStock.run(item.quantity, item.inventory_id);
    }
  }

  // Register in cash movements
  db.prepare(`
    INSERT INTO cash_movements (type, amount, description, payment_method)
    VALUES ('INGRESO_VENTA', ?, ?, ?)
  `).run(total, `Venta en POS #${saleId} (${items.length} ítems)`, payment_method);

  logAudit({
    user: req.user,
    action: 'POS_SALE_COMPLETED',
    entity: 'sales',
    entityId: saleId,
    details: { total, payment_method, itemsCount: items.length },
    ipAddress: req.ip,
  });

  broadcast('SALE_COMPLETED', { saleId, total, itemsCount: items.length });
  res.status(201).json({ saleId, total, status: 'COMPLETADA' });
});

app.post('/api/cash/movements', authenticateRequest, requireRoles('ADMIN', 'RECEPTION'), (req, res) => {
  const { type, amount, description, payment_method = 'EFECTIVO' } = req.body;
  if (!type || amount === undefined) {
    return res.status(400).json({ error: 'Tipo y monto son obligatorios' });
  }
  if ((type === 'CIERRE' || type === 'APERTURA') && req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo el rol ADMIN puede realizar apertura o cierre/arqueo de caja' });
  }

  const stmt = db.prepare(`
    INSERT INTO cash_movements (type, amount, description, payment_method)
    VALUES (?, ?, ?, ?)
  `);
  const info = stmt.run(type, amount, description || '', payment_method);
  const movement = db.prepare('SELECT * FROM cash_movements WHERE id = ?').get(info.lastInsertRowid);

  logAudit({
    user: req.user,
    action: `CASH_${type}`,
    entity: 'cash_movements',
    entityId: movement.id,
    details: { amount, payment_method, description },
    ipAddress: req.ip,
  });

  broadcast('CASH_UPDATED', movement);
  res.status(201).json(movement);
});

app.get('/api/reports/summary', authenticateRequest, requireRoles('ADMIN'), (req, res) => {
  const { from, to } = req.query;
  if (!isValidIsoDate(from) || !isValidIsoDate(to)) {
    return res.status(400).json({ error: 'Debes indicar un rango de fechas válido' });
  }
  if (from > to) {
    return res.status(400).json({ error: 'La fecha inicial no puede ser posterior a la fecha final' });
  }

  res.json(getManagementReport(db, from, to));
});

server.listen(PORT, '0.0.0.0', () => {
  const localIp = getLocalIPAddress();
  console.log(`[VET-SERVER] Servidor Local iniciado en http://localhost:${PORT}`);
  console.log(`[VET-SERVER] Acceso LAN (Red Local): http://${localIp}:${PORT}`);
  console.log(`[VET-SERVER] WebSocket Server listo en ws://${localIp}:${PORT}`);
});
