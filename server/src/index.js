import express from 'express';
import cors from 'cors';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import multer from 'multer';
import fs from 'fs';
import { fileURLToPath } from 'url';
import db, { initDatabase } from './db.js';
import { getLocalIPAddress } from './network.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize DB schema & sample data
initDatabase();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 4000;
const CLIENT_PORT = process.env.CLIENT_PORT || 5173;

app.use(cors());
app.use(express.json());

// Serve uploaded photos
const uploadsDir = path.join(__dirname, '..', 'uploads');
app.use('/uploads', express.static(uploadsDir));

// Multer storage for mobile camera uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `pet_${Date.now()}_${Math.round(Math.random() * 1e4)}${ext}`);
  }
});
const upload = multer({ storage });

// Broadcast to all connected WebSocket clients (PC + Mobile)
function broadcast(event, data) {
  const payload = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

wss.on('connection', (ws) => {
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

// 2. Tutors
app.get('/api/tutors', (req, res) => {
  const tutors = db.prepare('SELECT * FROM tutors ORDER BY name ASC').all();
  res.json(tutors);
});

app.post('/api/tutors', (req, res) => {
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
app.get('/api/patients', (req, res) => {
  const patients = db.prepare(`
    SELECT p.*, t.name as tutor_name, t.phone as tutor_phone, t.email as tutor_email
    FROM patients p
    JOIN tutors t ON p.tutor_id = t.id
    ORDER BY p.name ASC
  `).all();
  res.json(patients);
});

app.get('/api/patients/:id', (req, res) => {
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

app.post('/api/patients', (req, res) => {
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

app.put('/api/patients/:id', (req, res) => {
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
app.post('/api/patients/:id/records', (req, res) => {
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
    assessment, plan, vet_name || 'Dr. Médico Veterinario'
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

  broadcast('RECORD_CREATED', { patientId, record: completeRecord, prescriptions: createdPrescriptions });
  res.status(201).json({ record: completeRecord, prescriptions: createdPrescriptions });
});

// 5. Patient Photos Upload (Mobile Camera Direct Upload)
app.post('/api/patients/:id/photos', upload.single('photo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No se subió ningún archivo de imagen' });
  }

  const patientId = req.params.id;
  const { category = 'EVOLUCION', description = '' } = req.body;
  const relativePath = `/uploads/${req.file.filename}`;

  const stmt = db.prepare(`
    INSERT INTO patient_photos (patient_id, file_path, category, description)
    VALUES (?, ?, ?, ?)
  `);
  const info = stmt.run(patientId, relativePath, category, description);
  const photo = db.prepare('SELECT * FROM patient_photos WHERE id = ?').get(info.lastInsertRowid);

  broadcast('PHOTO_UPLOADED', { patientId, photo });
  res.status(201).json(photo);
});

// 6. Appointments & Status Management
app.get('/api/appointments', (req, res) => {
  const appts = db.prepare(`
    SELECT a.*, p.name as patient_name, p.species as patient_species, t.name as tutor_name, t.phone as tutor_phone
    FROM appointments a
    LEFT JOIN patients p ON a.patient_id = p.id
    LEFT JOIN tutors t ON a.tutor_id = t.id
    ORDER BY a.datetime ASC
  `).all();
  res.json(appts);
});

app.post('/api/appointments', (req, res) => {
  const { patient_id, tutor_id, datetime, duration_minutes = 30, reason, vet_name, status = 'PROGRAMADA', notes = '' } = req.body;
  if (!datetime || !reason) {
    return res.status(400).json({ error: 'Fecha/Hora y motivo son requeridos' });
  }

  const stmt = db.prepare(`
    INSERT INTO appointments (patient_id, tutor_id, datetime, duration_minutes, reason, vet_name, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(patient_id || null, tutor_id || null, datetime, duration_minutes, reason, vet_name || 'Dr. Médico Veterinario', status, notes);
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

app.patch('/api/appointments/:id/status', (req, res) => {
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
app.get('/api/inventory', (req, res) => {
  const items = db.prepare('SELECT * FROM inventory ORDER BY category, name ASC').all();
  res.json(items);
});

app.post('/api/inventory', (req, res) => {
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
  broadcast('INVENTORY_UPDATED', item);
  res.status(201).json(item);
});

app.patch('/api/inventory/:id/stock', (req, res) => {
  const { delta, new_stock } = req.body;
  if (new_stock !== undefined) {
    db.prepare('UPDATE inventory SET stock = ? WHERE id = ?').run(new_stock, req.params.id);
  } else if (delta !== undefined) {
    db.prepare('UPDATE inventory SET stock = MAX(0, stock + ?) WHERE id = ?').run(delta, req.params.id);
  }
  const item = db.prepare('SELECT * FROM inventory WHERE id = ?').get(req.params.id);
  broadcast('INVENTORY_UPDATED', item);
  res.json(item);
});

// 8. Hospitalization Board & Clinical Logs
app.get('/api/hospitalization', (req, res) => {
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

app.post('/api/hospitalization', (req, res) => {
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
  broadcast('HOSPITALIZATION_UPDATED', stay);
  res.status(201).json(stay);
});

app.post('/api/hospitalization/:id/logs', (req, res) => {
  const stayId = req.params.id;
  const { temperature, heart_rate, medication_administered, food_water_intake, notes, vet_or_tech_name } = req.body;
  
  const stmt = db.prepare(`
    INSERT INTO hospitalization_logs (stay_id, temperature, heart_rate, medication_administered, food_water_intake, notes, vet_or_tech_name)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(stayId, temperature || null, heart_rate || null, medication_administered || '', food_water_intake || '', notes || '', vet_or_tech_name || 'Enfermería Vet');
  const log = db.prepare('SELECT * FROM hospitalization_logs WHERE id = ?').get(info.lastInsertRowid);

  broadcast('HOSPITALIZATION_LOG_ADDED', { stayId, log });
  res.status(201).json(log);
});

app.patch('/api/hospitalization/:id/discharge', (req, res) => {
  db.prepare(`
    UPDATE hospitalization_stays
    SET status = 'ALTA', exit_date = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(req.params.id);
  broadcast('HOSPITALIZATION_UPDATED', { id: req.params.id, status: 'ALTA' });
  res.json({ success: true, message: 'Paciente dado de alta' });
});

// 9. Point of Sale (POS) & Cash Movements
app.get('/api/cash/status', (req, res) => {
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

app.post('/api/sales', (req, res) => {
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

  broadcast('SALE_COMPLETED', { saleId, total, itemsCount: items.length });
  res.status(201).json({ saleId, total, status: 'COMPLETADA' });
});

app.post('/api/cash/movements', (req, res) => {
  const { type, amount, description, payment_method = 'EFECTIVO' } = req.body;
  if (!type || !amount) {
    return res.status(400).json({ error: 'Tipo y monto son obligatorios' });
  }
  const stmt = db.prepare(`
    INSERT INTO cash_movements (type, amount, description, payment_method)
    VALUES (?, ?, ?, ?)
  `);
  const info = stmt.run(type, amount, description || '', payment_method);
  const movement = db.prepare('SELECT * FROM cash_movements WHERE id = ?').get(info.lastInsertRowid);
  broadcast('CASH_UPDATED', movement);
  res.status(201).json(movement);
});

server.listen(PORT, '0.0.0.0', () => {
  const localIp = getLocalIPAddress();
  console.log(`[VET-SERVER] Servidor Local iniciado en http://localhost:${PORT}`);
  console.log(`[VET-SERVER] Acceso LAN (Red Local): http://${localIp}:${PORT}`);
  console.log(`[VET-SERVER] WebSocket Server listo en ws://${localIp}:${PORT}`);
});
