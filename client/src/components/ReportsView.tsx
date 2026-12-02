import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, Calendar, Package, PawPrint, TrendingUp } from 'lucide-react';
import { api } from '../services/api';
import type { ManagementReport } from '../types';

const getLocalDate = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatCurrency = (value: number) => new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
}).format(value);

const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('es-CL');

const STATUS_LABELS: Record<string, string> = {
  PROGRAMADA: 'Programada',
  EN_ESPERA: 'En espera',
  EN_BOX: 'En box',
  COMPLETADA: 'Completada',
  CANCELADA: 'Cancelada',
};

export function ReportsView() {
  const today = getLocalDate();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [report, setReport] = useState<ManagementReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    if (from > to) {
      setError('La fecha inicial no puede ser posterior a la fecha final');
      setReport(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setReport(await api.getManagementReport(from, to));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Error al cargar los reportes de gestión');
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-800">
            <BarChart3 className="h-6 w-6 text-vet-600" />
            Reportes de gestión
          </h1>
          <p className="mt-1 text-sm text-slate-500">Ventas, agenda, inventario y seguimiento preventivo.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-slate-600">
            Desde
            <input
              type="date"
              value={from}
              max={to}
              onChange={(event) => setFrom(event.target.value)}
              className="mt-1 block rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Hasta
            <input
              type="date"
              value={to}
              min={from}
              onChange={(event) => setTo(event.target.value)}
              className="mt-1 block rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </label>
        </div>
      </header>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Cargando reportes...</div>
      ) : report ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><TrendingUp className="h-4 w-4 text-vet-600" /> Ventas del período</div>
              <p className="mt-3 text-2xl font-bold text-slate-800">{formatCurrency(report.sales.total)}</p>
              <p className="mt-1 text-xs text-slate-500">{report.sales.count} ventas</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><Calendar className="h-4 w-4 text-vet-600" /> Citas del período</div>
              <p className="mt-3 text-2xl font-bold text-slate-800">{report.appointments.total}</p>
              <p className="mt-1 text-xs text-slate-500">Incluye todos los estados registrados</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><PawPrint className="h-4 w-4 text-amber-600" /> Seguimientos vencidos</div>
              <p className="mt-3 text-2xl font-bold text-amber-800">{report.preventiveCare.overdue}</p>
              <p className="mt-1 text-xs text-slate-500">{report.preventiveCare.upcoming} vencen dentro de 30 días</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><Package className="h-4 w-4 text-red-600" /> Alertas de inventario</div>
              <p className="mt-3 text-2xl font-bold text-slate-800">{report.inventory.lowStock.length + report.inventory.expiringSoon.length}</p>
              <p className="mt-1 text-xs text-slate-500">Stock crítico y productos por vencer</p>
            </article>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="font-bold text-slate-800">Ventas por medio de pago</h2>
              {report.sales.byPaymentMethod.length ? (
                <div className="mt-4 divide-y divide-slate-100">
                  {report.sales.byPaymentMethod.map((item) => (
                    <div key={item.payment_method} className="flex justify-between gap-4 py-3 text-sm">
                      <span className="text-slate-600">{item.payment_method.replaceAll('_', ' ')}</span>
                      <span className="text-right font-semibold text-slate-800">{formatCurrency(item.total)} <span className="font-normal text-slate-500">({item.count})</span></span>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-4 text-sm text-slate-500">No hay ventas en este período.</p>}

              <h3 className="mt-6 border-t border-slate-100 pt-4 text-sm font-bold text-slate-800">Productos y servicios más vendidos</h3>
              {report.sales.topItems.length ? (
                <div className="mt-2 divide-y divide-slate-100">
                  {report.sales.topItems.map((item) => (
                    <div key={item.item_name} className="flex justify-between gap-4 py-2.5 text-xs">
                      <span className="text-slate-600">{item.item_name} · {item.quantity} un.</span>
                      <span className="font-semibold text-slate-800">{formatCurrency(item.total)}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-2 text-sm text-slate-500">No hay ítems vendidos en este período.</p>}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="font-bold text-slate-800">Citas por estado</h2>
              {report.appointments.byStatus.length ? (
                <div className="mt-4 divide-y divide-slate-100">
                  {report.appointments.byStatus.map((item) => (
                    <div key={item.status} className="flex justify-between py-3 text-sm">
                      <span className="text-slate-600">{STATUS_LABELS[item.status] || item.status}</span>
                      <span className="font-semibold text-slate-800">{item.count}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-4 text-sm text-slate-500">No hay citas en este período.</p>}
            </section>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 font-bold text-slate-800"><AlertTriangle className="h-4 w-4 text-amber-600" /> Stock crítico</h2>
              {report.inventory.lowStock.length ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500"><tr><th className="pb-2">Producto</th><th className="pb-2">Stock</th><th className="pb-2">Mínimo</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.inventory.lowStock.map((item) => (
                        <tr key={item.id}><td className="py-2.5 font-medium text-slate-700">{item.name}</td><td className="py-2.5 text-red-700">{item.stock} {item.unit}</td><td className="py-2.5 text-slate-500">{item.min_stock}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="mt-4 text-sm text-slate-500">No hay productos bajo el stock mínimo.</p>}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 font-bold text-slate-800"><AlertTriangle className="h-4 w-4 text-amber-600" /> Vencimientos próximos (30 días)</h2>
              {report.inventory.expiringSoon.length ? (
                <div className="mt-4 divide-y divide-slate-100">
                  {report.inventory.expiringSoon.map((item) => (
                    <div key={item.id} className="flex flex-col sm:flex-row sm:justify-between gap-1 py-3 text-xs">
                      <span className="font-medium text-slate-700">{item.name}</span>
                      <span className="text-amber-800">{item.expiry_date ? formatDate(item.expiry_date) : ''} · {item.stock} {item.unit}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-4 text-sm text-slate-500">No hay vencimientos durante los próximos 30 días.</p>}
            </section>
          </div>

          <p className="text-[11px] text-slate-400">
            Período financiero y de citas: {formatDate(report.from)} – {formatDate(report.to)}. Las alertas de inventario y prevención reflejan el estado actual.
          </p>
        </>
      ) : null}
    </div>
  );
}
