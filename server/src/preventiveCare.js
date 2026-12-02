export const PREVENTIVE_CARE_TYPES = Object.freeze([
  'VACUNA',
  'DESPARASITACION',
  'CONTROL',
  'OTRO',
]);

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_IN_MS = 24 * 60 * 60 * 1000;
const UPCOMING_WINDOW_DAYS = 30;

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function getPreventiveCareKey(name) {
  return name
    .trim()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export function getLocalIsoDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPreventiveCareStatus(nextDueDate, today = getLocalIsoDate()) {
  if (!nextDueDate) {
    return 'SIN_FECHA';
  }
  if (!isValidIsoDate(nextDueDate) || !isValidIsoDate(today)) {
    return 'FECHA_INVALIDA';
  }

  const daysUntilDue = Math.floor(
    (Date.parse(`${nextDueDate}T00:00:00.000Z`) - Date.parse(`${today}T00:00:00.000Z`)) / DAY_IN_MS
  );

  if (daysUntilDue < 0) {
    return 'VENCIDO';
  }
  if (daysUntilDue <= UPCOMING_WINDOW_DAYS) {
    return 'PROXIMO';
  }
  return 'PENDIENTE';
}

export function initPreventiveCareSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS preventive_care_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('VACUNA', 'DESPARASITACION', 'CONTROL', 'OTRO')),
      name TEXT NOT NULL,
      care_key TEXT NOT NULL,
      performed_date TEXT NOT NULL,
      next_due_date TEXT,
      inventory_id INTEGER,
      product_name TEXT,
      batch_number TEXT,
      vet_name TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY(inventory_id) REFERENCES inventory(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_preventive_care_patient_date
      ON preventive_care_records (patient_id, performed_date DESC, id DESC);
  `);
}

export function getPreventiveCareSelectSql() {
  return `
    SELECT pcr.*, i.name AS inventory_name,
      CASE WHEN EXISTS (
        SELECT 1
        FROM preventive_care_records newer
        WHERE newer.patient_id = pcr.patient_id
          AND newer.type = pcr.type
          AND newer.care_key = pcr.care_key
          AND (
            newer.performed_date > pcr.performed_date
            OR (newer.performed_date = pcr.performed_date AND newer.id > pcr.id)
          )
      ) THEN 0 ELSE 1 END AS is_current
    FROM preventive_care_records pcr
    LEFT JOIN inventory i ON i.id = pcr.inventory_id
  `;
}
