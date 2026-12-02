import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import {
  getPreventiveCareSelectSql,
  getPreventiveCareKey,
  getPreventiveCareStatus,
  initPreventiveCareSchema,
  isValidIsoDate,
} from '../src/preventiveCare.js';

test('validates real ISO calendar dates', () => {
  assert.equal(isValidIsoDate('2026-12-02'), true);
  assert.equal(isValidIsoDate('2026-02-29'), false);
  assert.equal(isValidIsoDate('02-12-2026'), false);
  assert.equal(isValidIsoDate(null), false);
});

test('classifies due dates at overdue and 30-day boundaries', () => {
  const today = '2026-12-02';

  assert.equal(getPreventiveCareStatus(null, today), 'SIN_FECHA');
  assert.equal(getPreventiveCareStatus('2026-12-01', today), 'VENCIDO');
  assert.equal(getPreventiveCareStatus(today, today), 'PROXIMO');
  assert.equal(getPreventiveCareStatus('2027-01-01', today), 'PROXIMO');
  assert.equal(getPreventiveCareStatus('2027-01-02', today), 'PENDIENTE');
  assert.equal(getPreventiveCareStatus('2026-02-30', today), 'FECHA_INVALIDA');
});

test('creates the schema and distinguishes superseded events from current follow-ups', () => {
  const database = new Database(':memory:');
  try {
    database.pragma('foreign_keys = ON');
    database.exec(`
      CREATE TABLE patients (id INTEGER PRIMARY KEY);
      CREATE TABLE inventory (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
      INSERT INTO patients (id) VALUES (1);
      INSERT INTO inventory (id, name) VALUES (1, 'Vacuna ejemplo');
    `);
    initPreventiveCareSchema(database);

    const insertRecord = database.prepare(`
      INSERT INTO preventive_care_records (
        patient_id, type, name, care_key, performed_date, next_due_date,
        inventory_id, product_name, batch_number, vet_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertRecord.run(1, 'VACUNA', 'Antirrábica', getPreventiveCareKey('Antirrábica'), '2025-12-01', '2026-12-01', 1, 'Vacuna ejemplo', 'L-1', 'Dra. Vet');
    insertRecord.run(1, 'VACUNA', 'ANTIRRÁBICA', getPreventiveCareKey('ANTIRRÁBICA'), '2026-12-02', '2027-12-02', 1, 'Vacuna ejemplo', 'L-2', 'Dra. Vet');

    const records = database.prepare(`
      ${getPreventiveCareSelectSql()}
      WHERE pcr.patient_id = ?
      ORDER BY pcr.id ASC
    `).all(1);

    assert.equal(records.length, 2);
    assert.equal(records[0].is_current, 0);
    assert.equal(records[1].is_current, 1);
    assert.equal(records[1].inventory_name, 'Vacuna ejemplo');
    assert.throws(() => insertRecord.run(99, 'VACUNA', 'Inválida', getPreventiveCareKey('Inválida'), '2026-12-02', null, null, null, null, 'Dra. Vet'));
  } finally {
    database.close();
  }
});
