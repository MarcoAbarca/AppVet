import { useState, useEffect, useCallback } from 'react';
import { 
  Plus, Calendar as CalendarIcon, Clock, 
  CheckCircle2, XCircle, ArrowRight, User
} from 'lucide-react';
import { api } from '../services/api';
import { canManageAppointments } from '../config/permissions';
import type { Appointment, AppointmentStatus, Patient, UserRole } from '../types';

interface AppointmentsViewProps {
  userRole: UserRole;
  userName?: string;
}

export const AppointmentsView = ({ userRole, userName = '' }: AppointmentsViewProps) => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [_loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [filterDate, setFilterDate] = useState<string>(() => new Date().toISOString().slice(0, 10));

  const [newApptData, setNewApptData] = useState(() => ({
    patient_id: 0,
    date: new Date().toISOString().slice(0, 10),
    time: '10:00',
    duration_minutes: 30,
    reason: '',
    vet_name: userName,
    notes: '',
  }));

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [appts, pts] = await Promise.all([
        api.getAppointments(),
        api.getPatients(),
      ]);
      setAppointments(appts);
      setPatients(pts);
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

  const handleStatusChange = async (id: number, newStatus: AppointmentStatus) => {
    try {
      const updated = await api.updateAppointmentStatus(id, newStatus);
      setAppointments(appointments.map(a => a.id === id ? { ...a, status: updated.status } : a));
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const handleCreateAppointment = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (!newApptData.patient_id) {
      alert('Por favor selecciona una mascota.');
      return;
    }

    try {
      const selectedPatient = patients.find(p => p.id === newApptData.patient_id);
      const datetime = `${newApptData.date} ${newApptData.time}`;

      const created = await api.createAppointment({
        patient_id: newApptData.patient_id,
        tutor_id: selectedPatient?.tutor_id,
        datetime,
        duration_minutes: newApptData.duration_minutes,
        reason: newApptData.reason,
        vet_name: newApptData.vet_name,
        notes: newApptData.notes,
        status: 'PROGRAMADA',
      });

      setAppointments([...appointments, created]);
      setShowModal(false);
      setNewApptData({
        patient_id: 0,
        date: new Date().toISOString().slice(0, 10),
        time: '10:00',
        duration_minutes: 30,
        reason: '',
        vet_name: userName,
        notes: '',
      });
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const filteredAppointments = appointments.filter(a => {
    if (a.status === 'SOLICITADA' || !filterDate) return true;
    return a.datetime.startsWith(filterDate);
  });

  const columns: Array<{ status: AppointmentStatus; title: string; color: string; badge: string }> = [
    { status: 'SOLICITADA', title: 'Solicitudes Online', color: 'border-amber-200 bg-amber-50/40', badge: 'bg-amber-100 text-amber-800' },
    { status: 'PROGRAMADA', title: 'Agendadas', color: 'border-blue-200 bg-blue-50/40', badge: 'bg-blue-100 text-blue-800' },
    { status: 'EN_ESPERA', title: 'En Sala de Espera', color: 'border-amber-200 bg-amber-50/40', badge: 'bg-amber-100 text-amber-800' },
    { status: 'EN_BOX', title: 'En Box de Atención', color: 'border-vet-300 bg-vet-50/60', badge: 'bg-vet-600 text-white' },
    { status: 'COMPLETADA', title: 'Completadas', color: 'border-slate-200 bg-slate-50/40', badge: 'bg-slate-100 text-slate-700' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 gap-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center space-x-2">
            <span>Agenda & Flujo de Atención en Clínica</span>
          </h1>
          <p className="text-sm text-slate-500">
            Control de flujo en tiempo real: desde la llegada del tutor a sala de espera hasta el ingreso al box médico.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-xs shadow-xs">
            <CalendarIcon className="w-4 h-4 text-vet-600" />
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="bg-transparent font-medium text-slate-700 focus:outline-none"
            />
          </div>

          {canManageAppointments(userRole) && (
            <button
              onClick={() => setShowModal(true)}
              className="flex items-center space-x-2 bg-vet-600 hover:bg-vet-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Agendar Cita</span>
            </button>
          )}
        </div>
      </div>

      {/* Kanban Board of Appointments */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
        {columns.map((col) => {
          const colAppointments = filteredAppointments.filter(a => a.status === col.status);
          return (
            <div key={col.status} className={`rounded-2xl border p-4 flex flex-col min-h-[500px] ${col.color}`}>
              <div className="flex items-center justify-between pb-3 border-b border-slate-200/60 mb-3">
                <span className="font-bold text-slate-800 text-sm">{col.title}</span>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${col.badge}`}>
                  {colAppointments.length}
                </span>
              </div>

              <div className="space-y-3 flex-1 overflow-y-auto">
                {colAppointments.map((appt) => (
                  <div key={appt.id} className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs hover:border-vet-400 transition-all space-y-2.5">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="font-bold text-slate-800 text-base">{appt.patient_name || 'Paciente'}</span>
                        <span className="text-[11px] text-slate-500 block">
                          {appt.patient_species} • Tutor: {appt.tutor_name || 'N/A'}
                        </span>
                      </div>
                      <div className="flex items-center space-x-1 text-vet-700 font-mono text-xs font-bold bg-vet-50 px-2 py-0.5 rounded">
                        <Clock className="w-3 h-3" />
                        <span>{appt.datetime.split(' ')[1] || appt.datetime}</span>
                      </div>
                    </div>
                    {appt.sync_status && (
                      <p className={`text-xs font-semibold ${appt.sync_status === 'needs_attention' ? 'text-red-700' : 'text-amber-800'}`}>
                        {appt.sync_status === 'needs_attention' ? 'Requiere revisión de sincronización' : 'Pendiente de sincronización'}
                      </p>
                    )}

                    <div className="text-xs text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100">
                      <strong className="text-slate-800">Motivo:</strong> {appt.reason}
                    </div>

                    <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1">
                      <span>{appt.vet_name}</span>
                      <span>{appt.duration_minutes} min</span>
                    </div>

                    {/* Action buttons to transition status */}
                    {canManageAppointments(userRole) && !appt.sync_status && (
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                      {col.status === 'PROGRAMADA' && (
                        <button
                          onClick={() => handleStatusChange(appt.id, 'EN_ESPERA')}
                          className="w-full text-xs font-semibold text-amber-800 bg-amber-100/70 hover:bg-amber-200 py-1.5 px-2 rounded-lg flex items-center justify-center space-x-1 transition-colors"
                        >
                          <span>Llegó a Clínica</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {col.status === 'SOLICITADA' && (
                        <button
                          onClick={() => handleStatusChange(appt.id, 'PROGRAMADA')}
                          className="w-full text-xs font-semibold text-sky-800 bg-sky-100 hover:bg-sky-200 py-1.5 px-2 rounded-lg flex items-center justify-center space-x-1 transition-colors"
                        >
                          <span>Confirmar reserva</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {col.status === 'EN_ESPERA' && (
                        <button
                          onClick={() => handleStatusChange(appt.id, 'EN_BOX')}
                          className="w-full text-xs font-semibold text-white bg-vet-600 hover:bg-vet-700 py-1.5 px-2 rounded-lg flex items-center justify-center space-x-1 transition-colors shadow-xs"
                        >
                          <span>Pasar a Box Médico</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {col.status === 'EN_BOX' && (
                        <button
                          onClick={() => handleStatusChange(appt.id, 'COMPLETADA')}
                          className="w-full text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-vet-100 hover:text-vet-800 py-1.5 px-2 rounded-lg flex items-center justify-center space-x-1 transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                          <span>Finalizar Consulta</span>
                        </button>
                      )}

                      {col.status !== 'CANCELADA' && col.status !== 'COMPLETADA' && (
                        <button
                          onClick={() => handleStatusChange(appt.id, 'CANCELADA')}
                          className="text-[11px] text-slate-400 hover:text-red-600 p-1 rounded"
                          title="Cancelar cita"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                      </div>
                    )}
                  </div>
                ))}

                {colAppointments.length === 0 && (
                  <div className="text-center py-10 text-xs text-slate-400">
                    No hay pacientes en este estado
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Agendar Cita */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-vet-100 my-8 overflow-hidden animate-in fade-in">
            <div className="bg-gradient-to-r from-vet-800 to-vet-600 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="font-bold text-lg">Agendar Nueva Cita</h3>
              <button onClick={() => setShowModal(false)} className="text-white/80 hover:text-white text-sm font-semibold">
                Cerrar
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="p-6 space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 flex items-center space-x-1">
                  <User className="w-3.5 h-3.5 text-vet-600" />
                  <span>Paciente / Mascota *</span>
                </label>
                <select
                  required
                  value={newApptData.patient_id}
                  onChange={(e) => setNewApptData({ ...newApptData, patient_id: parseInt(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  <option value={0}>-- Selecciona un paciente registrado --</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.species} - Tutor: {p.tutor_name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700">Fecha de Cita</label>
                  <input
                    type="date"
                    required
                    value={newApptData.date}
                    onChange={(e) => setNewApptData({ ...newApptData, date: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Hora</label>
                  <input
                    type="time"
                    required
                    value={newApptData.time}
                    onChange={(e) => setNewApptData({ ...newApptData, time: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Motivo de la Cita *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Vacunación anual, Control post-cirugía, Dermatología"
                  value={newApptData.reason}
                  onChange={(e) => setNewApptData({ ...newApptData, reason: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700">Médico Veterinario</label>
                  <input
                    type="text"
                    value={newApptData.vet_name}
                    onChange={(e) => setNewApptData({ ...newApptData, vet_name: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Duración estimada</label>
                  <select
                    value={newApptData.duration_minutes}
                    onChange={(e) => setNewApptData({ ...newApptData, duration_minutes: parseInt(e.target.value) })}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  >
                    <option value={15}>15 minutos</option>
                    <option value={30}>30 minutos (Estándar)</option>
                    <option value={45}>45 minutos</option>
                    <option value={60}>60 minutos (Procedimiento)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Notas adicionales</label>
                <textarea
                  rows={2}
                  placeholder="Indicaciones para recepción o aviso especial..."
                  value={newApptData.notes}
                  onChange={(e) => setNewApptData({ ...newApptData, notes: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-vet-600 hover:bg-vet-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20"
                >
                  Confirmar Cita
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
