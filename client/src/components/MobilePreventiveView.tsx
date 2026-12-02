import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Syringe } from 'lucide-react';
import { api } from '../services/api';
import type { InventoryItem, Patient, UserRole } from '../types';
import { PreventiveCareSection } from './PreventiveCareSection';

interface MobilePreventiveViewProps {
  userRole: UserRole;
}

export function MobilePreventiveView({ userRole }: MobilePreventiveViewProps) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [patientData, inventoryData] = await Promise.all([
        api.getPatients(),
        api.getInventory(),
      ]);
      setPatients(patientData);
      setInventory(inventoryData);
      setSelectedPatientId((current) => (
        patientData.some((patient) => patient.id === current)
          ? current
          : patientData[0]?.id ?? null
      ));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los datos preventivos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const handleMobileSync = () => void loadData();
    window.addEventListener('appvet:mobile-sync-complete', handleMobileSync);
    return () => window.removeEventListener('appvet:mobile-sync-complete', handleMobileSync);
  }, [loadData]);

  const selectedPatient = patients.find((patient) => patient.id === selectedPatientId);

  return (
    <section className="space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <Syringe className="h-5 w-5 text-vet-700" />
            Seguimiento preventivo
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Consulta y registra vacunas, desparasitaciones y controles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          aria-label="Actualizar pacientes e inventario"
          className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="min-h-12 shrink-0 rounded-lg border border-red-300 bg-white px-4 font-semibold text-red-800 hover:bg-red-100"
          >
            Reintentar
          </button>
        </div>
      )}

      <label className="block text-sm font-semibold text-slate-800">
        Paciente
        <select
          value={selectedPatientId ?? ''}
          onChange={(event) => setSelectedPatientId(event.target.value ? Number(event.target.value) : null)}
          disabled={loading || patients.length === 0}
          className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-vet-700 focus:outline-none focus:ring-2 focus:ring-vet-200"
        >
          {patients.length === 0 && <option value="">No hay pacientes disponibles</option>}
          {patients.map((patient) => (
            <option key={patient.id} value={patient.id}>
              {patient.name} · {patient.species} · Tutor: {patient.tutor_name}
            </option>
          ))}
        </select>
      </label>

      {selectedPatient ? (
        <PreventiveCareSection
          patientId={selectedPatient.id}
          inventory={inventory}
          userRole={userRole}
        />
      ) : !loading && !error ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
          No hay pacientes disponibles para mostrar el seguimiento preventivo.
        </p>
      ) : null}
    </section>
  );
}
