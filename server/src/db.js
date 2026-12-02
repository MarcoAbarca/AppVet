import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { initPreventiveCareSchema } from './preventiveCare.js';
import { initTutorPortalSchema } from './tutorPortal.js';
import { initMobileSyncSchema } from './mobileSync.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

export const dbPath = path.join(dataDir, 'vet_database.sqlite');
const db = new Database(dbPath);

// Enable WAL mode for performance and concurrent reads
db.pragma('journal_mode = WAL');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tutors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      rut_or_dni TEXT,
      phone TEXT NOT NULL,
      email TEXT,
      address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tutor_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      species TEXT NOT NULL, -- 'Perro', 'Gato', 'Exótico', etc.
      breed TEXT,
      sex TEXT,              -- 'Macho', 'Hembra', 'Macho Castrado', 'Hembra Esterilizada'
      birth_date TEXT,
      chip_number TEXT,
      weight_kg REAL DEFAULT 0,
      allergies TEXT,
      notes TEXT,
      photo_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(tutor_id) REFERENCES tutors(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS medical_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      date DATETIME DEFAULT CURRENT_TIMESTAMP,
      reason TEXT NOT NULL,
      subjective TEXT,
      objective_weight REAL,
      objective_temp REAL,
      objective_heart_rate INTEGER,
      objective_respiratory_rate INTEGER,
      objective_mucous_membranes TEXT,
      objective_general_exam TEXT,
      assessment TEXT NOT NULL,
      plan TEXT NOT NULL,
      vet_name TEXT DEFAULT 'Dr. Médico Veterinario',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS prescriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medical_record_id INTEGER,
      patient_id INTEGER NOT NULL,
      medication_name TEXT NOT NULL,
      dose TEXT NOT NULL,
      frequency_hours INTEGER,
      duration_days INTEGER,
      instructions TEXT,
      is_retained INTEGER DEFAULT 0, -- 1 si es receta retenida (psicotrópicos, etc)
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER,
      tutor_id INTEGER,
      datetime TEXT NOT NULL, -- ISO string 'YYYY-MM-DD HH:mm'
      duration_minutes INTEGER DEFAULT 30,
      reason TEXT NOT NULL,
      vet_name TEXT DEFAULT 'Dr. Principal',
      status TEXT DEFAULT 'PROGRAMADA', -- 'PROGRAMADA', 'EN_ESPERA', 'EN_BOX', 'COMPLETADA', 'CANCELADA'
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(patient_id) REFERENCES patients(id),
      FOREIGN KEY(tutor_id) REFERENCES tutors(id)
    );

    CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL, -- 'MEDICAMENTO', 'VACUNA', 'INSUMO', 'ALIMENTO', 'SERVICIO'
      sku_barcode TEXT UNIQUE,
      stock REAL DEFAULT 0,
      min_stock REAL DEFAULT 5,
      unit TEXT DEFAULT 'unidad',
      price REAL NOT NULL,
      cost REAL DEFAULT 0,
      batch_number TEXT,
      expiry_date TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tutor_id INTEGER,
      total REAL NOT NULL,
      payment_method TEXT NOT NULL, -- 'EFECTIVO', 'TARJETA_DEBITO', 'TARJETA_CREDITO', 'TRANSFERENCIA'
      date DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL,
      inventory_id INTEGER,
      item_name TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit_price REAL NOT NULL,
      subtotal REAL NOT NULL,
      FOREIGN KEY(sale_id) REFERENCES sales(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cash_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL, -- 'APERTURA', 'INGRESO_VENTA', 'INGRESO_EXTRA', 'EGRESO_GASTO', 'CIERRE'
      amount REAL NOT NULL,
      description TEXT,
      payment_method TEXT DEFAULT 'EFECTIVO',
      date DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS hospitalization_stays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      cage_number TEXT NOT NULL,
      reason TEXT NOT NULL,
      entry_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      exit_date DATETIME,
      status TEXT DEFAULT 'ACTIVO', -- 'ACTIVO', 'ALTA', 'FALLECIDO'
      notes TEXT,
      FOREIGN KEY(patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS hospitalization_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stay_id INTEGER NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      temperature REAL,
      heart_rate INTEGER,
      medication_administered TEXT,
      food_water_intake TEXT,
      notes TEXT,
      vet_or_tech_name TEXT,
      FOREIGN KEY(stay_id) REFERENCES hospitalization_stays(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS patient_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      file_path TEXT NOT NULL,
      category TEXT DEFAULT 'EVOLUCION', -- 'EVOLUCION', 'EXAMEN', 'CIRUGIA', 'GENERAL'
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'VET', 'TECH', 'RECEPTION')),
      active INTEGER DEFAULT 1,
      pin_hash TEXT,
      password_hash TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS paired_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_name TEXT NOT NULL,
      device_token_hash TEXT NOT NULL UNIQUE,
      paired_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      revoked INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS pairing_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      created_by_user_id INTEGER,
      expires_at DATETIME NOT NULL,
      used INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      user_name TEXT,
      user_role TEXT,
      action TEXT NOT NULL,
      entity TEXT,
      entity_id TEXT,
      details TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  initPreventiveCareSchema(db);
  initMobileSyncSchema(db);
  initTutorPortalSchema(db);

  // Seed default users if users table is empty (independently of clinical data)
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (name, username, role, active)
      VALUES (?, ?, ?, 1)
    `);
    insertUser.run('Marco Abarca (Tester)', 'admin', 'ADMIN');
    insertUser.run('Dr. Pablo Rivas', 'vet', 'VET');
    insertUser.run('Dra. Yanara Guzmán', 'yguzman', 'VET');
    insertUser.run('Dr. Mirko', 'mirko', 'VET');
    insertUser.run('Téc. Lucas Silva', 'tech', 'TECH');
    insertUser.run('Camila Rojas', 'recepcion', 'RECEPTION');
  }

  // Seed sample data if database is empty
  const count = db.prepare('SELECT COUNT(*) as cnt FROM tutors').get().cnt;
  if (count === 0) {
    seedDatabase();
  }
}

function seedDatabase() {
  const insertTutor = db.prepare(`
    INSERT INTO tutors (name, rut_or_dni, phone, email, address)
    VALUES (?, ?, ?, ?, ?)
  `);

  const t1 = insertTutor.run('Valentina Gómez', '18.432.109-2', '+56 9 8765 4321', 'valentina.gomez@gmail.com', 'Av. Providencia 1234');
  const t2 = insertTutor.run('Carlos Muñoz', '15.987.654-K', '+56 9 9123 4567', 'carlos.m@vetmail.com', 'Los Leones 567');
  const t3 = insertTutor.run('Camila Soto', '19.234.567-8', '+56 9 7654 3210', 'camila.soto@vetmail.com', 'Calle El Roble 890');

  const insertPatient = db.prepare(`
    INSERT INTO patients (tutor_id, name, species, breed, sex, birth_date, chip_number, weight_kg, allergies, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const p1 = insertPatient.run(t1.lastInsertRowid, 'Luna', 'Perro', 'Golden Retriever', 'Hembra Esterilizada', '2021-04-15', '998877665544332', 28.5, 'Ninguna conocida', 'Paciente muy dócil, ansiosa con vacunas.');
  const p2 = insertPatient.run(t2.lastInsertRowid, 'Milo', 'Gato', 'Común Europeo', 'Macho Castrado', '2022-08-10', '998877112233445', 4.3, 'Sensible a antiparasitarios tópicos', 'Vive en departamento, carnet al día.');
  const p3 = insertPatient.run(t3.lastInsertRowid, 'Rocky', 'Perro', 'Bulldog Francés', 'Macho', '2023-01-20', '998877998877665', 12.1, 'Alergia alimentaria (pollo)', 'Control estricto de temperatura por braquicéfalo.');

  // Medical Record (SOAP)
  const insertRecord = db.prepare(`
    INSERT INTO medical_records (patient_id, reason, subjective, objective_weight, objective_temp, objective_heart_rate, objective_respiratory_rate, objective_mucous_membranes, objective_general_exam, assessment, plan, vet_name)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const r1 = insertRecord.run(
    p1.lastInsertRowid,
    'Control anual y vacuna óctuple',
    'Tutor refiere buen ánimo y apetito. Deposiciones normales. No presenta tos ni vómitos.',
    28.5, 38.3, 95, 24, 'Rosadas, húmedas, TLLC 1.5s',
    'Linfonódulos no reactivos. Campos pulmonares limpios bilateralmente. Sin soplos cardíacos auscultables. Abdomen blando, no doloroso.',
    'Paciente canino clínicamente sano para inmunización preventiva.',
    '1. Administración de vacuna Óctuple Nobivac DHPPi+L (Lote: V2981-A).\n2. Reforzar desparasitación interna en 3 meses con Praziquantel/Pirantel.\n3. Próximo control: Vacuna antirrábica en 15 días.',
    'Dra. Andrea Morales (Colmevet 4512)'
  );

  // Prescription
  db.prepare(`
    INSERT INTO prescriptions (medical_record_id, patient_id, medication_name, dose, frequency_hours, duration_days, instructions, is_retained)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(r1.lastInsertRowid, p1.lastInsertRowid, 'Meloxicam 0.1 mg/kg', '2.8 mg (gotas)', 24, 3, 'Administrar junto con comida cada 24 horas si presenta molestia post-inyección.', 0);

  // Inventory
  const insertItem = db.prepare(`
    INSERT INTO inventory (name, category, sku_barcode, stock, min_stock, unit, price, cost, batch_number, expiry_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertItem.run('Vacuna Óctuple Nobivac DHPPi+L', 'VACUNA', '7801234567890', 25, 5, 'dosis', 18000, 7500, 'NOB-2026-X1', '2027-06-30');
  insertItem.run('Vacuna Antirrábica Defensor 3', 'VACUNA', '7801234567891', 18, 5, 'dosis', 12000, 4800, 'DEF-9981-B', '2027-08-15');
  insertItem.run('Amoxicilina + Ác. Clavulánico 250mg', 'MEDICAMENTO', '7801234567892', 40, 10, 'comprimido', 1200, 450, 'AMX-4421', '2027-11-20');
  insertItem.run('Meloxicam Solución Oral 1.5 mg/ml', 'MEDICAMENTO', '7801234567893', 14, 4, 'frasco 10ml', 9500, 3900, 'MEL-8812', '2027-05-10');
  insertItem.run('Tramadol Gotas 50 mg/ml (Receta Retenida)', 'MEDICAMENTO', '7801234567894', 6, 3, 'frasco', 14500, 6200, 'TRA-3310-R', '2026-12-31');
  insertItem.run('Catéter Intravenoso 22G', 'INSUMO', '7801234567895', 85, 20, 'unidad', 1500, 400, 'CAT-22G-L8', '2028-01-01');
  insertItem.run('Suero Fisiológico 0.9% 500ml', 'INSUMO', '7801234567896', 30, 8, 'matraz', 4500, 1600, 'SF-500-26', '2027-10-15');
  insertItem.run('Consulta Médica General', 'SERVICIO', 'SRV-CONS-01', 999, 0, 'atención', 22000, 0, null, null);
  insertItem.run('Cirugía Esterilización Felina', 'SERVICIO', 'SRV-CIR-02', 999, 0, 'procedimiento', 65000, 12000, null, null);

  // Appointments
  const today = new Date().toISOString().slice(0, 10);
  const insertAppt = db.prepare(`
    INSERT INTO appointments (patient_id, tutor_id, datetime, duration_minutes, reason, vet_name, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertAppt.run(p1.lastInsertRowid, t1.lastInsertRowid, `${today} 09:30`, 30, 'Control Post-Operatorio', 'Dra. Andrea Morales', 'COMPLETADA', 'Evolución favorable');
  insertAppt.run(p2.lastInsertRowid, t2.lastInsertRowid, `${today} 11:00`, 30, 'Revisión por decaimiento y vómito', 'Dr. Pablo Rivas', 'EN_BOX', 'En atención en box 2');
  insertAppt.run(p3.lastInsertRowid, t3.lastInsertRowid, `${today} 12:30`, 45, 'Control Dermatológico y Vacuna', 'Dra. Andrea Morales', 'EN_ESPERA', 'Tutor en sala de espera');

  // Hospitalization Stay
  const insertStay = db.prepare(`
    INSERT INTO hospitalization_stays (patient_id, cage_number, reason, entry_date, status, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const stay = insertStay.run(p2.lastInsertRowid, 'Jaula Felina 1 (Oxígeno)', 'Gastroenteritis aguda y deshidratación moderada 6%', `${today} 08:30:00`, 'ACTIVO', 'Plan de fluidoterapia IV 15ml/h con Ringer Lactato.');

  db.prepare(`
    INSERT INTO hospitalization_logs (stay_id, timestamp, temperature, heart_rate, medication_administered, food_water_intake, notes, vet_or_tech_name)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(stay.lastInsertRowid, `${today} 09:00:00`, 38.6, 170, 'Maropitant 1mg/kg SC + Ranitidina', 'Ayuno estricto', 'Sin vómitos desde ingreso. Sensor de bomba de infusión ok.', 'Téc. Lucas Silva');

  // Initial cash movement
  db.prepare(`
    INSERT INTO cash_movements (type, amount, description, payment_method)
    VALUES (?, ?, ?, ?)
  `).run('APERTURA', 50000, 'Apertura de caja inicial en efectivo', 'EFECTIVO');
}

export default db;
