import { useState, useEffect, useCallback } from 'react';
import type { FormEvent } from 'react';
import { 
  Plus, Bed, HeartPulse, Thermometer, 
  AlertCircle, User, Activity
} from 'lucide-react';
import { api } from '../services/api';
import { canAdmitOrDischargeHospital } from '../config/permissions';
import { clearZeroForEditing, restoreNumericDefault } from '../utils/numericInput';
import type { HospitalizationStay, Patient, UserRole } from '../types';

export const HospitalizationView = ({ userRole }: { userRole: UserRole }) => {
  const [stays, setStays] = useState<HospitalizationStay[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(false);

  // Modals
  const [showNewStayModal, setShowNewStayModal] = useState(false);
  const [showLogModal, setShowLogModal] = useState(false);
  const [activeStayId, setActiveStayId] = useState<number | null>(null);
  const [logError, setLogError] = useState('');
  const [logMessage, setLogMessage] = useState('');

  // New Stay Form
  const [newStayData, setNewStayData] = useState({
    patient_id: 0,
    cage_number: 'Jaula Canina 1',
    reason: '',
    notes: '',
  });

  // New Clinical Log Form
  const [logData, setLogData] = useState({
    temperature: '',
    heart_rate: '',
    medication_administered: '',
    food_water_intake: '',
    notes: '',
    vet_or_tech_name: '',
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [stayData, ptData] = await Promise.all([
        api.getHospitalization(),
        api.getPatients(),
      ]);
      setStays(stayData);
      setPatients(ptData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const handleMobileSync = () => void loadData();
    window.addEventListener('appvet:mobile-sync-complete', handleMobileSync);
    return () => window.removeEventListener('appvet:mobile-sync-complete', handleMobileSync);
  }, [loadData]);

  const handleCreateStay = async (e: FormEvent) => {
    e.preventDefault();
    if (!newStayData.patient_id) {
      alert('Selecciona un paciente para ingresar a hospitalización.');
      return;
    }

    try {
      await api.createHospitalizationStay(newStayData);
      setShowNewStayModal(false);
      setNewStayData({
        patient_id: 0,
        cage_number: 'Jaula Canina 1',
        reason: '',
        notes: '',
      });
      await loadData();
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const handleAddLog = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeStayId) return;
    const hasClinicalEntry = [
      logData.temperature,
      logData.heart_rate,
      logData.medication_administered,
      logData.food_water_intake,
      logData.notes,
    ].some((value) => value.trim() !== '');
    if (!hasClinicalEntry) {
      setLogError('Ingresa al menos un signo, tratamiento, ingesta o nota observada.');
      return;
    }

    try {
      setLogError('');
      const savedLog = await api.addHospitalizationLog(activeStayId, {
        temperature: logData.temperature ? Number(logData.temperature) : null,
        heart_rate: logData.heart_rate ? Number(logData.heart_rate) : null,
        medication_administered: logData.medication_administered.trim(),
        food_water_intake: logData.food_water_intake.trim(),
        notes: logData.notes.trim(),
        vet_or_tech_name: logData.vet_or_tech_name.trim(),
      });

      setShowLogModal(false);
      setActiveStayId(null);
      setLogMessage(savedLog.sync_status === 'pending'
        ? 'Control cifrado en el dispositivo; queda pendiente de sincronización.'
        : 'Control hospitalario guardado.');
      setLogData({
        temperature: '',
        heart_rate: '',
        medication_administered: '',
        food_water_intake: '',
        notes: '',
        vet_or_tech_name: '',
      });
      await loadData();
    } catch (err) {
      setLogError(err instanceof Error ? err.message : 'No se pudo guardar el control.');
    }
  };

  const handleDischarge = async (stayId: number, patientName: string) => {
    const confirmDischarge = window.confirm(`¿Confirmas el alta médica de ${patientName}?`);
    if (!confirmDischarge) return;

    try {
      await api.dischargePatient(stayId);
      await loadData();
    } catch (err) {
      alert((err as Error).message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 gap-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center space-x-2">
            <span>Pizarra Digital de Hospitalización & UCI (OkVet)</span>
          </h1>
          <p className="text-sm text-slate-500">
            Monitoreo horario de signos vitales, administración de fármacos y alertas de pacientes internados.
          </p>
        </div>

        {canAdmitOrDischargeHospital(userRole) && (
          <button
            onClick={() => setShowNewStayModal(true)}
            className="flex items-center space-x-2 bg-vet-600 hover:bg-vet-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Ingresar Paciente</span>
          </button>
        )}
      </div>

      {logMessage && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {logMessage}
        </p>
      )}

      {/* Hospitalization Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading && stays.length === 0 ? (
          <div className="col-span-full py-12 text-center text-slate-400">
            Cargando pacientes internados...
          </div>
        ) : stays.length === 0 ? (
          <div className="col-span-full py-16 bg-white rounded-2xl border border-dashed border-slate-200 text-center text-slate-400">
            No hay pacientes hospitalizados en este momento. Todas las jaulas están disponibles.
          </div>
        ) : (
          stays.map((stay) => {
            const latestLog = stay.logs && stay.logs.length > 0 ? stay.logs[0] : null;
            return (
              <div 
                key={stay.id} 
                className="bg-white rounded-2xl border-2 border-vet-100 shadow-sm overflow-hidden flex flex-col justify-between hover:border-vet-300 transition-all"
              >
                {/* Cage Header */}
                <div className="bg-gradient-to-r from-vet-800 to-vet-600 p-4 text-white flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Bed className="w-5 h-5 text-vet-200" />
                    <div>
                      <h3 className="font-bold text-base">{stay.cage_number}</h3>
                      <p className="text-[11px] text-vet-100">Ingreso: {new Date(stay.entry_date).toLocaleDateString('es-CL')}</p>
                    </div>
                  </div>
                  <span className="bg-white/20 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                    {stay.status}
                  </span>
                </div>

                {/* Patient Body */}
                <div className="p-5 space-y-4 flex-1">
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="text-xl font-black text-slate-800">{stay.patient_name}</h4>
                      <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                        {stay.patient_species} • {stay.patient_weight} kg
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">Tutor: {stay.tutor_name} ({stay.tutor_phone})</p>
                  </div>

                  <div className="bg-amber-50/70 border border-amber-200 p-3 rounded-xl text-xs space-y-1">
                    <span className="font-bold text-amber-900 flex items-center space-x-1">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                      <span>Diagnóstico de Ingreso:</span>
                    </span>
                    <p className="text-amber-800 font-medium">{stay.reason}</p>
                    {stay.notes && (
                      <p className="text-slate-600 text-[11px] pt-1">
                        <strong>Plan:</strong> {stay.notes}
                      </p>
                    )}
                  </div>

                  {/* Latest Vital Signs */}
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-2">
                    <div className="flex items-center justify-between text-slate-500 font-semibold text-[10px] uppercase tracking-wider">
                      <span>Último Control</span>
                      {latestLog && <span>{new Date(latestLog.timestamp).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}</span>}
                    </div>

                    {latestLog ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center space-x-1 text-slate-600">
                            <Thermometer className="w-3.5 h-3.5 text-vet-600" />
                            <span>Temperatura:</span>
                          </span>
                          <strong className="text-slate-800 font-bold">{latestLog.temperature} °C</strong>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center space-x-1 text-slate-600">
                            <HeartPulse className="w-3.5 h-3.5 text-red-500" />
                            <span>Frec. Cardíaca:</span>
                          </span>
                          <strong className="text-slate-800 font-bold">{latestLog.heart_rate} lpm</strong>
                        </div>
                        {latestLog.medication_administered && (
                          <div className="text-[11px] pt-1 text-vet-800 bg-vet-50 p-1.5 rounded border border-vet-100">
                            <strong>Fármaco:</strong> {latestLog.medication_administered}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-slate-400 text-center py-2 text-[11px]">
                        Sin controles registrados hoy
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Action Footer */}
                <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => {
                      setActiveStayId(stay.id);
                      setShowLogModal(true);
                    }}
                    className="flex-1 bg-vet-600 hover:bg-vet-700 text-white text-xs font-bold py-2 px-3 rounded-xl transition-colors flex items-center justify-center space-x-1 shadow-xs"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>+ Registrar Control</span>
                  </button>

                  {canAdmitOrDischargeHospital(userRole) && (
                    <button
                      onClick={() => handleDischarge(stay.id, stay.patient_name || 'paciente')}
                      className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold py-2 px-3 rounded-xl transition-colors"
                    >
                      Dar Alta
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal: Registrar Signos & Fármacos Horarios */}
      {showLogModal && activeStayId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-vet-100 my-8 overflow-hidden animate-in fade-in">
            <div className="bg-gradient-to-r from-vet-800 to-vet-600 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="font-bold text-lg">Registrar Signos & Dosis</h3>
              <button onClick={() => setShowLogModal(false)} className="min-h-12 px-2 text-white/90 hover:text-white text-sm font-semibold">
                Cerrar
              </button>
            </div>

            <form onSubmit={handleAddLog} className="p-6 space-y-4 text-xs">
              {logError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{logError}</p>}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700">Temperatura (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={logData.temperature}
                    onFocus={() => setLogData((current) => ({ ...current, temperature: clearZeroForEditing(current.temperature) }))}
                    onBlur={() => setLogData((current) => ({ ...current, temperature: restoreNumericDefault(current.temperature, '') }))}
                    onChange={(e) => setLogData((current) => ({ ...current, temperature: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Frec. Cardíaca (lpm)</label>
                  <input
                    type="number"
                    value={logData.heart_rate}
                    onFocus={() => setLogData((current) => ({ ...current, heart_rate: clearZeroForEditing(current.heart_rate) }))}
                    onBlur={() => setLogData((current) => ({ ...current, heart_rate: restoreNumericDefault(current.heart_rate, '') }))}
                    onChange={(e) => setLogData((current) => ({ ...current, heart_rate: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Medicamento / Dosis administrada</label>
                <input
                  type="text"
                  placeholder="Ej. Ampicilina 20mg/kg IV + Tramadol 2mg/kg SC"
                  value={logData.medication_administered}
                  onChange={(e) => setLogData({ ...logData, medication_administered: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-vet-800"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Ingesta de Comida / Agua / Deposiciones</label>
                <input
                  type="text"
                  value={logData.food_water_intake}
                  onChange={(e) => setLogData({ ...logData, food_water_intake: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Notas / Evolución</label>
                <textarea
                  rows={2}
                  placeholder="Paciente tranquilo, bomba de infusión pasando sin incidentes..."
                  value={logData.notes}
                  onChange={(e) => setLogData({ ...logData, notes: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Responsable del Control</label>
                <input
                  type="text"
                  value={logData.vet_or_tech_name}
                  onChange={(e) => setLogData({ ...logData, vet_or_tech_name: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowLogModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-vet-600 hover:bg-vet-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20"
                >
                  Guardar Control
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ingresar a Hospitalización */}
      {showNewStayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-vet-100 my-8 overflow-hidden animate-in fade-in">
            <div className="bg-gradient-to-r from-vet-800 to-vet-600 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="font-bold text-lg">Ingreso a Hospitalización</h3>
              <button onClick={() => setShowNewStayModal(false)} className="text-white/80 hover:text-white text-sm font-semibold">
                Cerrar
              </button>
            </div>

            <form onSubmit={handleCreateStay} className="p-6 space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 flex items-center space-x-1">
                  <User className="w-3.5 h-3.5 text-vet-600" />
                  <span>Paciente a Internar *</span>
                </label>
                <select
                  required
                  value={newStayData.patient_id}
                  onChange={(e) => setNewStayData({ ...newStayData, patient_id: parseInt(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  <option value={0}>-- Selecciona paciente --</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.species} - Tutor: {p.tutor_name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Identificador de Jaula / Canil *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Jaula Canina 1 / Canil UCI / Jaula Felina Oxígeno"
                  value={newStayData.cage_number}
                  onChange={(e) => setNewStayData({ ...newStayData, cage_number: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Motivo / Diagnóstico de Internación *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Pancreatitis aguda, Monitoreo post-operatorio, Intoxicación"
                  value={newStayData.reason}
                  onChange={(e) => setNewStayData({ ...newStayData, reason: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Plan de Fluidoterapia o Cuidados Especiales</label>
                <textarea
                  rows={2}
                  placeholder="Ej. Suero Ringer Lactato 25ml/h, analgesia horaria, ayuno 12 horas..."
                  value={newStayData.notes}
                  onChange={(e) => setNewStayData({ ...newStayData, notes: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewStayModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-vet-600 hover:bg-vet-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20"
                >
                  Ingresar Paciente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
