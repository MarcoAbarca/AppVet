const IDEMPOTENT_TABLES = [
  'appointments',
  'preventive_care_records',
  'hospitalization_logs',
  'patient_photos',
];

const OPERATION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidMobileOperationId(value) {
  return typeof value === 'string' && OPERATION_ID_PATTERN.test(value);
}

export function initMobileSyncSchema(database) {
  for (const table of IDEMPOTENT_TABLES) {
    const columns = database.prepare(`PRAGMA table_info(${table})`).all();
    if (!columns.some((column) => column.name === 'client_operation_id')) {
      database.exec(`ALTER TABLE ${table} ADD COLUMN client_operation_id TEXT`);
    }

    database.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_${table}_client_operation_id
      ON ${table} (client_operation_id)
      WHERE client_operation_id IS NOT NULL
    `);
  }
}
