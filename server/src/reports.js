import { getLocalIsoDate, getPreventiveCareSelectSql, getPreventiveCareStatus } from './preventiveCare.js';

function addIsoDays(date, days) {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function getManagementReport(database, fromDate, toDate, today = getLocalIsoDate()) {
  const sales = database.prepare(`
    SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS total
    FROM sales
    WHERE date(date) BETWEEN date(?) AND date(?)
  `).get(fromDate, toDate);

  const salesByPaymentMethod = database.prepare(`
    SELECT payment_method, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total
    FROM sales
    WHERE date(date) BETWEEN date(?) AND date(?)
    GROUP BY payment_method
    ORDER BY total DESC
  `).all(fromDate, toDate);

  const appointmentsByStatus = database.prepare(`
    SELECT status, COUNT(*) AS count
    FROM appointments
    WHERE date(datetime) BETWEEN date(?) AND date(?)
    GROUP BY status
    ORDER BY status
  `).all(fromDate, toDate);

  const topItems = database.prepare(`
    SELECT si.item_name, SUM(si.quantity) AS quantity, SUM(si.subtotal) AS total
    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id
    WHERE date(s.date) BETWEEN date(?) AND date(?)
    GROUP BY si.item_name
    ORDER BY total DESC
    LIMIT 5
  `).all(fromDate, toDate);

  const lowStock = database.prepare(`
    SELECT id, name, category, stock, min_stock, unit, expiry_date
    FROM inventory
    WHERE category != 'SERVICIO' AND stock <= min_stock
    ORDER BY (min_stock - stock) DESC, name ASC
    LIMIT 10
  `).all();

  const expiringSoon = database.prepare(`
    SELECT id, name, category, stock, min_stock, unit, expiry_date
    FROM inventory
    WHERE category != 'SERVICIO'
      AND expiry_date IS NOT NULL
      AND date(expiry_date) BETWEEN date(?) AND date(?)
    ORDER BY date(expiry_date) ASC, name ASC
    LIMIT 10
  `).all(today, addIsoDays(today, 30));

  const currentPreventiveRecords = database.prepare(`
    SELECT * FROM (${getPreventiveCareSelectSql()})
    WHERE is_current = 1 AND next_due_date IS NOT NULL
  `).all();
  const preventiveSummary = currentPreventiveRecords.reduce((summary, record) => {
    const status = getPreventiveCareStatus(record.next_due_date, today);
    if (status === 'VENCIDO') summary.overdue += 1;
    if (status === 'PROXIMO') summary.upcoming += 1;
    return summary;
  }, { overdue: 0, upcoming: 0 });

  const appointmentsTotal = appointmentsByStatus.reduce((total, row) => total + row.count, 0);

  return {
    from: fromDate,
    to: toDate,
    sales: {
      count: sales.count,
      total: sales.total,
      byPaymentMethod: salesByPaymentMethod,
      topItems,
    },
    appointments: {
      total: appointmentsTotal,
      byStatus: appointmentsByStatus,
    },
    inventory: {
      lowStock,
      expiringSoon,
    },
    preventiveCare: preventiveSummary,
  };
}
