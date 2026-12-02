import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import { getManagementReport } from '../src/reports.js';
import { getPreventiveCareKey, initPreventiveCareSchema } from '../src/preventiveCare.js';

test('summarizes dated sales and appointments with current inventory and preventive alerts', () => {
  const database = new Database(':memory:');
  try {
    database.pragma('foreign_keys = ON');
    database.exec(`
      CREATE TABLE patients (id INTEGER PRIMARY KEY);
      CREATE TABLE inventory (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        stock REAL NOT NULL,
        min_stock REAL NOT NULL,
        unit TEXT NOT NULL,
        expiry_date TEXT
      );
      CREATE TABLE sales (
        id INTEGER PRIMARY KEY,
        total REAL NOT NULL,
        payment_method TEXT NOT NULL,
        date TEXT NOT NULL
      );
      CREATE TABLE sale_items (
        id INTEGER PRIMARY KEY,
        sale_id INTEGER NOT NULL,
        item_name TEXT NOT NULL,
        quantity REAL NOT NULL,
        subtotal REAL NOT NULL
      );
      CREATE TABLE appointments (
        id INTEGER PRIMARY KEY,
        datetime TEXT NOT NULL,
        status TEXT NOT NULL
      );
      INSERT INTO patients (id) VALUES (1);
      INSERT INTO inventory VALUES
        (1, 'Vacuna', 'VACUNA', 1, 5, 'dosis', '2026-12-20'),
        (2, 'Servicio', 'SERVICIO', 0, 0, 'atención', NULL);
      INSERT INTO sales VALUES
        (1, 12000, 'EFECTIVO', '2026-12-01 10:00:00'),
        (2, 5000, 'TRANSFERENCIA', '2026-11-30 10:00:00');
      INSERT INTO sale_items VALUES (1, 1, 'Vacuna', 1, 12000);
      INSERT INTO appointments VALUES
        (1, '2026-12-01 10:00', 'COMPLETADA'),
        (2, '2026-12-01 11:00', 'PROGRAMADA'),
        (3, '2026-11-30 11:00', 'CANCELADA');
    `);
    initPreventiveCareSchema(database);
    database.prepare(`
      INSERT INTO preventive_care_records (
        patient_id, type, name, care_key, performed_date, next_due_date, vet_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(1, 'VACUNA', 'Antirrábica', getPreventiveCareKey('Antirrábica'), '2026-11-01', '2026-12-10', 'Dra. Vet');

    const report = getManagementReport(database, '2026-12-01', '2026-12-02', '2026-12-02');

    assert.deepEqual(report.sales, {
      count: 1,
      total: 12000,
      byPaymentMethod: [{ payment_method: 'EFECTIVO', count: 1, total: 12000 }],
      topItems: [{ item_name: 'Vacuna', quantity: 1, total: 12000 }],
    });
    assert.deepEqual(report.appointments, {
      total: 2,
      byStatus: [
        { status: 'COMPLETADA', count: 1 },
        { status: 'PROGRAMADA', count: 1 },
      ],
    });
    assert.equal(report.inventory.lowStock.length, 1);
    assert.equal(report.inventory.expiringSoon.length, 1);
    assert.deepEqual(report.preventiveCare, { overdue: 0, upcoming: 1 });
  } finally {
    database.close();
  }
});
