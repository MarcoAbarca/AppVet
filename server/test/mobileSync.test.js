import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import { initMobileSyncSchema, isValidMobileOperationId } from '../src/mobileSync.js';

const OPERATION_ID = 'e3f6e5f4-4e75-4b2d-9e45-8b5a24f922a1';

function createDatabase() {
  const database = new Database(':memory:');
  database.exec(`
    CREATE TABLE appointments (id INTEGER PRIMARY KEY);
    CREATE TABLE preventive_care_records (id INTEGER PRIMARY KEY);
    CREATE TABLE hospitalization_logs (id INTEGER PRIMARY KEY);
    CREATE TABLE patient_photos (id INTEGER PRIMARY KEY);
  `);
  return database;
}

test('validates mobile operation IDs', () => {
  assert.equal(isValidMobileOperationId(OPERATION_ID), true);
  assert.equal(isValidMobileOperationId('not-an-id'), false);
  assert.equal(isValidMobileOperationId(null), false);
});

test('adds idempotency columns and unique indexes without changing existing rows', () => {
  const database = createDatabase();
  try {
    database.prepare('INSERT INTO appointments (id) VALUES (?)').run(1);
    initMobileSyncSchema(database);
    initMobileSyncSchema(database);

    const columns = database.prepare('PRAGMA table_info(appointments)').all();
    assert.ok(columns.some((column) => column.name === 'client_operation_id'));
    assert.equal(database.prepare('SELECT id FROM appointments').get().id, 1);

    const insert = database.prepare('INSERT INTO appointments (client_operation_id) VALUES (?)');
    insert.run(OPERATION_ID);
    assert.throws(() => insert.run(OPERATION_ID), /UNIQUE constraint failed/);
  } finally {
    database.close();
  }
});
