import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, Clock3, Plus, Save, Syringe, X } from 'lucide-react';
import { api } from '../services/api';
import { canCreateSOAP } from '../config/permissions';
import type {
  InventoryItem,
  PreventiveCareDueStatus,
  PreventiveCareRecord,
  PreventiveCareType,
  UserRole,
} from '../types';

interface PreventiveCareSectionProps {
  patientId: number;
  inventory: InventoryItem[];
  userRole: UserRole;
}

interface PreventiveCareForm {
  type: PreventiveCareType;
  name: string;
  performed_date: string;
  next_due_date: string;
  inventory_id: string;
  batch_number: string;
  notes: string;
}

const getToday = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const createEmptyForm = (): PreventiveCareForm => ({
  type: 'VACUNA',
  name: '',
  performed_date: getToday(),
  next_due_date: '',
  inventory_id: '',
  batch_number: '',
  notes: '',
});

const STATUS_LABELS: Record<PreventiveCareDueStatus, string> = {
  VENCIDO: 'Vencido',
  PROXIMO: 'Vence dentro de 30 días',
  PENDIENTE: 'Pendiente',
  SIN_FECHA: 'Sin próxima fecha',
  FECHA_INVALIDA: 'Fecha no válida',
  HISTORICO: 'Atención anterior',
};

const TYPE_LABELS: Record<PreventiveCareType, string> = {
  VACUNA: 'Vacuna',
  DESPARASITACION: 'Desparasitación',
  CONTROL: 'Control preventivo',
  OTRO: 'Otro',
};

const STATUS_STYLES: Record<PreventiveCareDueStatus, string> = {
  VENCIDO: 'bg-red-50 text-red-700 border-red-200',
  PROXIMO: 'bg-amber-50 text-amber-800 border-amber-200',
  PENDIENTE: 'bg-vet-50 text-vet-800 border-vet-200',
  SIN_FECHA: 'bg-slate-50 text-slate-600 border-slate-200',
  FECHA_INVALIDA: 'bg-red-50 text-red-700 border-red-200',
  HISTORICO: 'bg-slate-50 text-slate-500 border-slate-200',
};

const formatDate = (value: string) => {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('es-CL');
};

export function PreventiveCareSection({ patientId, inventory, userRole }: PreventiveCareSectionProps) {
  const [records, setRecords] = useState<PreventiveCareRecord[]>([]);
  const [form, setForm] = useState<PreventiveCareForm>(createEmptyForm);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState<number | null>(null);
  const [editingDueDate, setEditingDueDate] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canEdit = canCreateSOAP(userRole);
  const preventiveInventory = inventory.filter(
    (item) => item.category === 'VACUNA' || item.category === 'MEDICAMENTO'
  );

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setRecords(await api.getPreventiveCare(patientId));
    } catch (loadError) {
      setLoadError(loadError instanceof Error ? loadError.message : 'Error al cargar el seguimiento preventivo');
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    const handleMobileSync = () => void loadRecords();
    window.addEventListener('appvet:mobile-sync-complete', handleMobileSync);
    return () => window.removeEventListener('appvet:mobile-sync-complete', handleMobileSync);
  }, [loadRecords]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await api.createPreventiveCare(patientId, {
        type: form.type,
        name: form.name.trim(),
        performed_date: form.performed_date,
        next_due_date: form.next_due_date || null,
        inventory_id: form.inventory_id ? Number(form.inventory_id) : null,
        batch_number: form.batch_number.trim(),
        notes: form.notes.trim(),
      });
      setRecords((current) => [created, ...current]);
      setForm(createEmptyForm());
      setShowForm(false);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Error al registrar la atención preventiva');
    } finally {
      setSaving(false);
    }
  };

  const handleReschedule = async (recordId: number) => {
    setSaving(true);
    setError(null);
    try {
      const updated = await api.updatePreventiveCareDueDate(recordId, editingDueDate || null);
      setRecords((current) => current.map((record) => record.id === recordId ? updated : record));
      setEditingRecordId(null);
      setEditingDueDate('');
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Error al reprogramar el seguimiento preventivo');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
            <Syringe className="w-5 h-5 text-vet-600" />
            Seguimiento preventivo
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Vacunas, desparasitaciones y controles registrados para esta mascota.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setShowForm((visible) => !visible);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-vet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-vet-700"
          >
            {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {showForm ? 'Cerrar' : 'Registrar atención'}
          </button>
        )}
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
        Para completar un seguimiento, registra la nueva aplicación; el evento anterior se conserva en el historial.
        Reprogramar modifica solo la próxima fecha.
      </p>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showForm && canEdit && (
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-vet-100 bg-vet-50/40 p-4">
          <label className="text-xs font-semibold text-slate-700">
            Tipo de atención
            <select
              value={form.type}
              onChange={(event) => setForm((current) => ({ ...current, type: event.target.value as PreventiveCareType }))}
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="VACUNA">Vacuna</option>
              <option value="DESPARASITACION">Desparasitación</option>
              <option value="CONTROL">Control preventivo</option>
              <option value="OTRO">Otro</option>
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Nombre de la atención *
            <input
              required
              maxLength={120}
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Ej.: Vacuna antirrábica"
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Fecha de aplicación *
            <input
              required
              type="date"
              value={form.performed_date}
              onChange={(event) => setForm((current) => ({ ...current, performed_date: event.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Próxima fecha (opcional)
            <input
              type="date"
              min={form.performed_date}
              value={form.next_due_date}
              onChange={(event) => setForm((current) => ({ ...current, next_due_date: event.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Producto (opcional)
            <select
              value={form.inventory_id}
              onChange={(event) => {
                const item = preventiveInventory.find((candidate) => candidate.id === Number(event.target.value));
                setForm((current) => ({
                  ...current,
                  inventory_id: event.target.value,
                  batch_number: item?.batch_number || current.batch_number,
                }));
              }}
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="">Sin asociar producto</option>
              {preventiveInventory.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
            <span className="mt-1 block font-normal text-slate-500">
              La asociación registra trazabilidad; no descuenta stock automáticamente.
            </span>
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Lote
            <input
              maxLength={100}
              value={form.batch_number}
              onChange={(event) => setForm((current) => ({ ...current, batch_number: event.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Notas
            <textarea
              maxLength={2000}
              rows={2}
              value={form.notes}
              onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </label>

          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-vet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-vet-800 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Guardando...' : 'Guardar atención'}
            </button>
          </div>
        </form>
      )}

      {loadError ? (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <p>{loadError}</p>
          <button
            type="button"
            onClick={loadRecords}
            disabled={loading}
            className="shrink-0 rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
          >
            {loading ? 'Cargando...' : 'Reintentar'}
          </button>
        </div>
      ) : loading ? (
        <p className="py-5 text-center text-sm text-slate-500">Cargando seguimiento...</p>
      ) : records.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          No hay atenciones preventivas registradas para esta mascota.
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((record) => (
            <article key={record.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-vet-50 px-2 py-1 text-[10px] font-bold text-vet-800">
                      {TYPE_LABELS[record.type]}
                    </span>
                    <h4 className="font-semibold text-slate-800">{record.name}</h4>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLES[record.due_status]}`}>
                      {STATUS_LABELS[record.due_status]}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      Aplicada: {formatDate(record.performed_date)}
                    </span>
                    {record.next_due_date && (
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5 text-slate-400" />
                        Próxima: {formatDate(record.next_due_date)}
                      </span>
                    )}
                  </div>
                  {(record.product_name || record.batch_number) && (
                    <p className="mt-2 text-xs text-slate-600">
                      {record.product_name && <>Producto: {record.product_name}</>}
                      {record.product_name && record.batch_number && ' · '}
                      {record.batch_number && <>Lote: {record.batch_number}</>}
                    </p>
                  )}
                  {record.notes && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-600">{record.notes}</p>}
                  <p className="mt-2 text-[11px] text-slate-500">
                    {record.sync_status
                      ? 'Guardado en este dispositivo; se atribuirá al perfil al sincronizar.'
                      : `Registrado por ${record.vet_name}`}
                  </p>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRecordId(record.id);
                      setEditingDueDate(record.next_due_date || '');
                      setError(null);
                    }}
                    className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Reprogramar
                  </button>
                )}
              </div>

              {editingRecordId === record.id && (
                <div className="mt-3 flex flex-col sm:flex-row items-stretch sm:items-end gap-2 border-t border-slate-100 pt-3">
                  <label className="flex-1 text-xs font-semibold text-slate-700">
                    Nueva próxima fecha
                    <input
                      type="date"
                      min={record.performed_date}
                      value={editingDueDate}
                      onChange={(event) => setEditingDueDate(event.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleReschedule(record.id)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-vet-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Guardar fecha
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRecordId(null);
                      setEditingDueDate('');
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancelar
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {records.some((record) => record.due_status === 'VENCIDO') && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Las fechas son recordatorios administrativos; confirma la indicación clínica con el profesional responsable.
        </p>
      )}
    </section>
  );
}
