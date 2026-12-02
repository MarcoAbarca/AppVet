import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import {
  isLoopbackAddress,
  isTutorEmailConfigured,
  isTutorPortalDevMode,
} from '../src/tutorEmail.js';
import {
  createTutorBooking,
  createTutorPortalService,
  initTutorPortalSchema,
  TutorPortalInputError,
  TutorPortalNotFoundError,
  TutorPortalRateLimitError,
} from '../src/tutorPortal.js';
import {
  projectTutorAppointment,
  projectTutorPatientDetail,
  projectTutorPatientSummary,
} from '../src/tutorPortalResponse.js';

function createPortalDatabase() {
  const database = new Database(':memory:');
  database.exec(`
    CREATE TABLE tutors (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT
    );
    CREATE TABLE patients (
      id INTEGER PRIMARY KEY,
      tutor_id INTEGER NOT NULL,
      name TEXT NOT NULL
    );
    CREATE TABLE appointments (
      id INTEGER PRIMARY KEY,
      patient_id INTEGER,
      tutor_id INTEGER,
      datetime TEXT NOT NULL,
      duration_minutes INTEGER,
      reason TEXT NOT NULL,
      vet_name TEXT,
      status TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO tutors (id, name, email, phone) VALUES (1, 'Tutor Demo', 'tutor@example.test', '+56900000000');
    INSERT INTO patients (id, tutor_id, name) VALUES (10, 1, 'Mascota Demo');
  `);
  initTutorPortalSchema(database);
  return database;
}

test('requires a valid SMTP endpoint and paired optional credentials', () => {
  const baseConfig = {
    SMTP_HOST: 'mail.example.test',
    SMTP_PORT: '587',
    TUTOR_EMAIL_FROM: 'AppVet <noreply@example.test>',
  };
  assert.equal(isTutorEmailConfigured(baseConfig), true);
  assert.equal(isTutorEmailConfigured({ ...baseConfig, SMTP_USER: 'demo' }), false);
  assert.equal(isTutorEmailConfigured({ ...baseConfig, SMTP_USER: 'demo', SMTP_PASSWORD: 'secret' }), true);
  assert.equal(isTutorEmailConfigured({ ...baseConfig, SMTP_PORT: '70000' }), false);
});

test('allows development code mode only when explicitly enabled outside production and on loopback', () => {
  assert.equal(isTutorPortalDevMode({ TUTOR_PORTAL_DEV_MODE: 'true' }), true);
  assert.equal(isTutorPortalDevMode({ TUTOR_PORTAL_DEV_MODE: 'true', NODE_ENV: 'production' }), false);
  assert.equal(isTutorPortalDevMode({ TUTOR_PORTAL_DEV_MODE: 'false' }), false);
  assert.equal(isLoopbackAddress('127.0.0.1'), true);
  assert.equal(isLoopbackAddress('::1'), true);
  assert.equal(isLoopbackAddress('::ffff:127.0.0.1'), true);
  assert.equal(isLoopbackAddress('192.168.1.20'), false);
});

test('issues a one-time code only for a unique registered email and revokes sessions', () => {
  const database = createPortalDatabase();
  try {
    let currentTime = new Date('2026-12-02T12:00:00.000Z');
    let sentCode = '';
    const portal = createTutorPortalService(database, {
      now: () => currentTime,
      generateCode: () => '123456',
      generateSessionToken: () => 'a'.repeat(43),
      sendCode: (_email, code) => { sentCode = code; },
    });

    portal.requestCode(' TUTOR@EXAMPLE.TEST ', '127.0.0.1');
    assert.equal(sentCode, '123456');
    const session = portal.verifyCode('tutor@example.test', '123456');
    assert.equal(session.tutor.id, 1);
    assert.equal(portal.getTutorForSession(session.token).email, 'tutor@example.test');
    assert.equal(portal.verifyCode('tutor@example.test', '123456'), null);

    portal.revokeSession(session.token);
    assert.equal(portal.getTutorForSession(session.token), null);
    currentTime = new Date('2026-12-10T12:00:00.000Z');
    assert.equal(portal.getTutorForSession(session.token), null);
  } finally {
    database.close();
  }
});

test('creates a pending booking only for a patient owned by the authenticated tutor', () => {
  const database = createPortalDatabase();
  try {
    const appointment = createTutorBooking(database, {
      tutorId: 1,
      patientId: 10,
      datetime: '2026-12-03T10:30',
      reason: 'Control anual',
      now: new Date('2026-12-02T12:00:00'),
    });
    assert.equal(appointment.status, 'SOLICITADA');
    assert.equal(appointment.tutor_id, 1);
    assert.equal(appointment.patient_name, 'Mascota Demo');
    assert.equal(appointment.vet_name, 'Por confirmar');

    assert.throws(
      () => createTutorBooking(database, {
        tutorId: 2,
        patientId: 10,
        datetime: '2026-12-04T10:30',
        reason: 'Control anual',
        now: new Date('2026-12-02T12:00:00'),
      }),
      TutorPortalNotFoundError,
    );
    assert.throws(
      () => createTutorBooking(database, {
        tutorId: 1,
        patientId: 10,
        datetime: '2026-02-30T10:30',
        reason: 'Control anual',
        now: new Date('2026-12-02T12:00:00'),
      }),
      TutorPortalInputError,
    );
  } finally {
    database.close();
  }
});

test('limits code retries, resend frequency, and requests per IP', () => {
  const database = createPortalDatabase();
  try {
    let currentTime = new Date('2026-12-02T12:00:00.000Z');
    const portal = createTutorPortalService(database, {
      now: () => currentTime,
      generateCode: () => '654321',
      sendCode: () => {},
    });

    portal.requestCode('tutor@example.test', '192.168.1.20');
    assert.throws(
      () => portal.requestCode('tutor@example.test', '192.168.1.20'),
      TutorPortalRateLimitError,
    );
    for (let attempt = 0; attempt < 5; attempt += 1) {
      assert.equal(portal.verifyCode('tutor@example.test', '000000'), null);
    }
    assert.equal(portal.verifyCode('tutor@example.test', '654321'), null);

    currentTime = new Date(currentTime.getTime() + 61_000);
    for (let request = 0; request < 10; request += 1) {
      portal.requestCode(`unknown${request}@example.test`, '192.168.1.21');
    }
    assert.throws(
      () => portal.requestCode('eleventh@example.test', '192.168.1.21'),
      TutorPortalRateLimitError,
    );
    assert.throws(
      () => portal.requestCode('not-an-email', '192.168.1.22'),
      TutorPortalInputError,
    );
  } finally {
    database.close();
  }
});

test('does not send access codes for missing or ambiguous tutor emails', () => {
  const database = createPortalDatabase();
  try {
    database.prepare('INSERT INTO tutors (id, name, email, phone) VALUES (?, ?, ?, ?)').run(2, 'Otro Tutor', 'tutor@example.test', '+56911111111');
    const sentTo = [];
    const portal = createTutorPortalService(database, {
      generateCode: () => '555555',
      sendCode: (email) => sentTo.push(email),
    });

    portal.requestCode('missing@example.test', '192.168.1.30');
    portal.requestCode('tutor@example.test', '192.168.1.31');
    assert.deepEqual(sentTo, []);
  } finally {
    database.close();
  }
});

test('projects tutor portal responses to the fields displayed in the portal', () => {
  assert.deepEqual(projectTutorPatientSummary({
    id: 10,
    tutor_id: 1,
    name: 'Mascota Demo',
    species: 'Perro',
    breed: 'Mestizo',
    notes: 'Nota interna',
  }), {
    id: 10,
    name: 'Mascota Demo',
    species: 'Perro',
    breed: 'Mestizo',
  });

  assert.deepEqual(projectTutorPatientDetail({
    patient: {
      id: 10,
      tutor_id: 1,
      name: 'Mascota Demo',
      species: 'Perro',
      breed: 'Mestizo',
      allergies: 'Polen',
      notes: 'Nota interna',
    },
    records: [{
      id: 20,
      date: '2026-12-01',
      reason: 'Control',
      subjective: 'Antecedente privado',
      objective_weight: 10,
      assessment: 'Estable',
      plan: 'Control anual',
      vet_name: 'Dra. Demo',
    }],
    prescriptions: [{
      id: 30,
      medication_name: 'Medicamento',
      dose: '1 comprimido',
      frequency_hours: 12,
      duration_days: 5,
      instructions: 'Con alimento',
    }],
    preventiveCare: [{
      id: 40,
      type: 'VACUNA',
      name: 'Vacuna',
      performed_date: '2026-11-01',
      next_due_date: '2027-11-01',
      due_status: 'PENDIENTE',
      notes: 'Nota interna',
      vet_name: 'Dra. Demo',
    }],
  }), {
    patient: {
      id: 10,
      name: 'Mascota Demo',
      species: 'Perro',
      breed: 'Mestizo',
      allergies: 'Polen',
    },
    records: [{
      id: 20,
      date: '2026-12-01',
      reason: 'Control',
      assessment: 'Estable',
      plan: 'Control anual',
      vet_name: 'Dra. Demo',
    }],
    prescriptions: [{
      id: 30,
      medication_name: 'Medicamento',
      dose: '1 comprimido',
      instructions: 'Con alimento',
    }],
    preventiveCare: [{
      id: 40,
      type: 'VACUNA',
      name: 'Vacuna',
      performed_date: '2026-11-01',
      next_due_date: '2027-11-01',
      due_status: 'PENDIENTE',
    }],
  });

  assert.deepEqual(projectTutorAppointment({
    id: 50,
    patient_id: 10,
    tutor_id: 1,
    datetime: '2026-12-08 10:30',
    reason: 'Control',
    status: 'SOLICITADA',
    patient_name: 'Mascota Demo',
    tutor_phone: '+56900000000',
    notes: 'Interno',
  }), {
    id: 50,
    patient_id: 10,
    datetime: '2026-12-08 10:30',
    reason: 'Control',
    status: 'SOLICITADA',
    patient_name: 'Mascota Demo',
  });
});
