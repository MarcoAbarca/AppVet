import { useState, useEffect, useCallback, type FormEvent } from 'react';
import { 
  Plus, Search, FileText, Download, 
  AlertTriangle, Phone, Mail, User, ShieldAlert,
  Calendar, Camera, CheckCircle2, ChevronRight, Scale
} from 'lucide-react';
import { api, getAuthorizedFileUrl } from '../services/api';
import { generatePrescriptionPDF } from '../services/pdf';
import { PreventiveCareSection } from './PreventiveCareSection';
import { canCreateOrEditPatient, canCreateSOAP } from '../config/permissions';
import {
  formatChileanRut,
  getRutCaretPosition,
  isChileanRutInput,
  normalizeChileanRut,
} from '../utils/rut';
import { clearZeroForEditing, restoreNumericDefault } from '../utils/numericInput';
import type { Patient, Tutor, InventoryItem, UserRole } from '../types';

const createSoapForm = (userName: string) => ({
  reason: '',
  subjective: '',
  objective_temp: '',
  objective_heart_rate: '',
  objective_respiratory_rate: '',
  objective_mucous_membranes: '',
  objective_general_exam: '',
  assessment: '',
  plan: '',
  vet_name: userName,
  prescriptions: [
    { medication_name: '', dose: '', frequency_hours: '24', duration_days: '5', instructions: '', is_retained: false }
  ],
  selected_inventory_id: 0,
});

interface PatientsViewProps {
  userRole: UserRole;
  userName?: string;
}

export const PatientsView = ({ userRole, userName = '' }: PatientsViewProps) => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [tutors, setTutors] = useState<Tutor[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [patientDetail, setPatientDetail] = useState<Patient | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // Modals
  const [showNewPatientModal, setShowNewPatientModal] = useState(false);
  const [showSoapModal, setShowSoapModal] = useState(false);

  // New Patient Form
  const [newPatientData, setNewPatientData] = useState({
    tutor_id: 0,
    name: '',
    species: 'Perro',
    breed: '',
    sex: 'Macho',
    birth_date: '',
    chip_number: '',
    weight_kg: '',
    allergies: '',
    notes: '',
  });

  // New Tutor Form inline
  const [showNewTutorInline, setShowNewTutorInline] = useState(false);
  const [newTutorData, setNewTutorData] = useState({
    name: '',
    rut_or_dni: '',
    phone: '',
    email: '',
    address: '',
  });

  // SOAP Record Form State
  const [soapData, setSoapData] = useState(() => createSoapForm(userName));
  const [soapWeightInput, setSoapWeightInput] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const canManagePatients = canCreateOrEditPatient(userRole);
      const [pts, tuts, inv] = await Promise.all([
        api.getPatients(),
        canManagePatients ? api.getTutors() : Promise.resolve([] as Tutor[]),
        api.getInventory(),
      ]);
      setPatients(pts);
      setTutors(tuts);
      setInventory(inv);

      setSelectedPatientId((curr) => (curr ? curr : (pts[0]?.id || null)));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [userRole]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadPatientDetail = useCallback(async (id: number) => {
    try {
      const detail = await api.getPatient(id);
      setPatientDetail(detail);
      setSoapWeightInput(detail.weight_kg > 0 ? String(detail.weight_kg) : '');
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    if (selectedPatientId) {
      loadPatientDetail(selectedPatientId);
    }
  }, [selectedPatientId, loadPatientDetail]);

  useEffect(() => {
    const handleMobileSync = () => {
      void loadData();
      if (selectedPatientId) void loadPatientDetail(selectedPatientId);
    };
    window.addEventListener('appvet:mobile-sync-complete', handleMobileSync);
    return () => window.removeEventListener('appvet:mobile-sync-complete', handleMobileSync);
  }, [loadData, loadPatientDetail, selectedPatientId]);

  const filteredPatients = patients.filter(p => {
    const term = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(term) ||
      p.species.toLowerCase().includes(term) ||
      (p.breed && p.breed.toLowerCase().includes(term)) ||
      (p.chip_number && p.chip_number.includes(term)) ||
      (p.tutor_name && p.tutor_name.toLowerCase().includes(term))
    );
  });

  // Fast Dosage Calculator based on weight
  const handleMedicationSelect = (medName: string, defaultMgPerKg: number, index: number) => {
    const weight = Number(soapWeightInput) || patientDetail?.weight_kg || 1;
    const calculatedMg = (weight * defaultMgPerKg).toFixed(1);
    const updated = [...soapData.prescriptions];
    updated[index] = {
      ...updated[index],
      medication_name: medName,
      dose: `${calculatedMg} mg (${(Number(calculatedMg) / 10).toFixed(1)} ml)`,
    };
    setSoapData({ ...soapData, prescriptions: updated });
  };

  const handleCreatePatient = async (e: FormEvent) => {
    e.preventDefault();
    try {
      let tutorId = newPatientData.tutor_id;
      if (showNewTutorInline) {
        const createdTutor = await api.createTutor(newTutorData);
        tutorId = createdTutor.id;
        setTutors([...tutors, createdTutor]);
      }

      if (!tutorId) {
        alert('Por favor selecciona o crea un tutor primero.');
        return;
      }

      const created = await api.createPatient({
        ...newPatientData,
        tutor_id: tutorId,
        weight_kg: Number(newPatientData.weight_kg) || 0,
      });

      setPatients([created, ...patients]);
      setSelectedPatientId(created.id);
      setShowNewPatientModal(false);
      // Reset
      setNewPatientData({
        tutor_id: 0,
        name: '',
        species: 'Perro',
        breed: '',
        sex: 'Macho',
        birth_date: '',
        chip_number: '',
        weight_kg: '',
        allergies: '',
        notes: '',
      });
      setShowNewTutorInline(false);
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const handleSaveSoapRecord = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId || !patientDetail) return;

    try {
      const inventory_deductions = [];
      if (soapData.selected_inventory_id > 0) {
        inventory_deductions.push({
          inventory_id: Number(soapData.selected_inventory_id),
          quantity: 1,
        });
      }

      const validPrescriptions = soapData.prescriptions
        .filter((prescription) => prescription.medication_name.trim() !== '')
        .map((prescription) => ({
          ...prescription,
          frequency_hours: parseInt(prescription.frequency_hours, 10) || 24,
          duration_days: parseInt(prescription.duration_days, 10) || 5,
        }));

      const result = await api.createMedicalRecord(selectedPatientId, {
        reason: soapData.reason,
        subjective: soapData.subjective,
        objective_weight: Number(soapWeightInput),
        objective_temp: parseFloat(soapData.objective_temp) || 0,
        objective_heart_rate: parseInt(soapData.objective_heart_rate, 10) || 0,
        objective_respiratory_rate: parseInt(soapData.objective_respiratory_rate, 10) || 0,
        objective_mucous_membranes: soapData.objective_mucous_membranes,
        objective_general_exam: soapData.objective_general_exam,
        assessment: soapData.assessment,
        plan: soapData.plan,
        vet_name: soapData.vet_name || userName,
        prescriptions: validPrescriptions,
        inventory_deductions,
      });

      // Reload patient detail & inventory
      await loadPatientDetail(selectedPatientId);
      const updatedInv = await api.getInventory();
      setInventory(updatedInv);

      setShowSoapModal(false);
      setSoapData(createSoapForm(userName));
      setSoapWeightInput('');

      // Offer PDF download if prescriptions were created
      if (result.prescriptions && result.prescriptions.length > 0) {
        const confirmPdf = window.confirm('¿Deseas descargar la receta médica oficial en PDF ahora?');
        if (confirmPdf) {
          generatePrescriptionPDF(patientDetail, result.prescriptions, soapData.vet_name);
        }
      }
    } catch (err) {
      alert((err as Error).message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Top action header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 gap-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center space-x-2">
            <span>Control de Pacientes & Ficha Clínica SOAP</span>
          </h1>
          <p className="text-sm text-slate-500">
            Registro ágil en box de consulta, cálculo automático de dosis según peso e historial médico completo.
          </p>
        </div>
        {canCreateOrEditPatient(userRole) && (
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setShowNewPatientModal(true)}
              className="flex items-center space-x-2 bg-vet-600 hover:bg-vet-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Paciente</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Grid: Patients List (Left) + Detailed Patient Box (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
        {/* Left Column: Search & List */}
        <div className="lg:col-span-4 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              placeholder="Buscar por mascota, chip o tutor..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-vet-500/20 focus:border-vet-500 transition-all shadow-xs"
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 max-h-[calc(100vh-250px)] overflow-y-auto">
            {loading && patients.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">Cargando pacientes...</div>
            ) : filteredPatients.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">No se encontraron pacientes</div>
            ) : (
              filteredPatients.map((p) => {
                const isSelected = p.id === selectedPatientId;
                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPatientId(p.id)}
                    className={`p-4 cursor-pointer transition-colors flex items-center justify-between ${
                      isSelected ? 'bg-vet-50/80 border-l-4 border-vet-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-11 h-11 rounded-xl bg-vet-100 text-vet-800 flex items-center justify-center font-bold text-base">
                        {p.name.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <h4 className="font-semibold text-slate-800 text-sm">{p.name}</h4>
                          <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium">
                            {p.species}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {p.breed || 'Mestizo'} • {p.weight_kg} kg
                        </p>
                        <p className="text-[11px] text-vet-700 font-medium">
                          Tutor: {p.tutor_name}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 ${isSelected ? 'text-vet-700' : 'text-slate-300'}`} />
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Active Patient Detail & SOAP Record Engine */}
        <div className="lg:col-span-8">
          {patientDetail ? (
            <div className="space-y-6">
              {/* Patient Banner Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-vet-50 rounded-bl-full -z-0 pointer-events-none" />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
                  <div className="flex items-center space-x-4">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-vet-700 to-vet-500 text-white flex items-center justify-center text-2xl font-bold shadow-md shadow-vet-600/20">
                      {patientDetail.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center space-x-3">
                        <h2 className="text-2xl font-bold text-slate-800">{patientDetail.name}</h2>
                        <span className="bg-vet-100 text-vet-800 text-xs font-semibold px-2.5 py-1 rounded-full">
                          {patientDetail.species}
                        </span>
                        <span className="text-xs text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                          {patientDetail.sex}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 mt-1">
                        Raza: <strong className="text-slate-800">{patientDetail.breed || 'Mestizo'}</strong> | 
                        Peso Actual: <strong className="text-vet-700">{patientDetail.weight_kg} kg</strong>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Microchip: <span className="font-mono text-slate-700">{patientDetail.chip_number || 'Sin chip registrado'}</span>
                      </p>
                    </div>
                  </div>

                  {/* Actions for this patient */}
                  {canCreateSOAP(userRole) && (
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => {
                          setSoapData(createSoapForm(userName));
                          setSoapWeightInput(patientDetail.weight_kg > 0 ? String(patientDetail.weight_kg) : '');
                          setShowSoapModal(true);
                        }}
                        className="flex items-center space-x-2 bg-vet-600 hover:bg-vet-700 text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-sm transition-colors"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Nueva Atención SOAP</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Tutor & Allergies info cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6 pt-5 border-t border-slate-100">
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/70 text-xs space-y-1">
                    <span className="font-semibold text-slate-700 flex items-center space-x-1.5">
                      <User className="w-3.5 h-3.5 text-slate-500" />
                      <span>Tutor Responsable:</span>
                    </span>
                    <p className="font-medium text-slate-800">{patientDetail.tutor_name}</p>
                    <p className="text-slate-600 flex items-center space-x-1">
                      <Phone className="w-3 h-3 text-vet-600" />
                      <span>{patientDetail.tutor_phone}</span>
                    </p>
                    {patientDetail.tutor_email && (
                      <p className="text-slate-600 flex items-center space-x-1">
                        <Mail className="w-3 h-3 text-vet-600" />
                        <span>{patientDetail.tutor_email}</span>
                      </p>
                    )}
                  </div>

                  <div className="bg-amber-50/70 p-3.5 rounded-xl border border-amber-200 text-xs space-y-1">
                    <span className="font-semibold text-amber-900 flex items-center space-x-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      <span>Alertas Clínicas & Alergias:</span>
                    </span>
                    <p className="text-amber-800">
                      {patientDetail.allergies || 'Sin alergias registradas.'}
                    </p>
                    {patientDetail.notes && (
                      <p className="text-slate-600 text-[11px] pt-1">
                        Nota: {patientDetail.notes}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Medical Photos Section (Live Synced with Mobile Assistant) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-slate-800 text-base flex items-center space-x-2">
                    <Camera className="w-5 h-5 text-vet-600" />
                    <span>Galería de Imágenes Médicas (Sincronizada con Celular)</span>
                  </h3>
                  <span className="text-xs text-slate-400">
                    {patientDetail.photos?.length || 0} fotos
                  </span>
                </div>

                {patientDetail.photos && patientDetail.photos.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {patientDetail.photos.map((ph) => (
                      <div key={ph.id} className="group relative rounded-xl overflow-hidden border border-slate-200 aspect-square bg-slate-100 shadow-2xs">
                        <img
                          src={getAuthorizedFileUrl(ph.file_path)}
                          alt="Foto médica"
                          className="w-full h-full object-cover transition-transform group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-2 text-white text-[11px]">
                          <span className="font-semibold">{ph.category}</span>
                          <span className="text-[10px] text-slate-200">{ph.description || 'Sin notas'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
                    No hay fotos adjuntas todavía. Puedes tomar fotos desde el celular en el <strong>Modo Asistente</strong> y aparecerán aquí al instante.
                  </div>
                )}
              </div>

              <PreventiveCareSection
                patientId={patientDetail.id}
                inventory={inventory}
                userRole={userRole}
              />

              {/* Chronological Medical Records (SOAP History) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="font-bold text-slate-800 text-base flex items-center space-x-2">
                    <FileText className="w-5 h-5 text-vet-600" />
                    <span>Historial Clínico (Fichas SOAP)</span>
                  </h3>
                  <span className="text-xs text-slate-400">
                    {patientDetail.records?.length || 0} atenciones registradas
                  </span>
                </div>

                {patientDetail.records && patientDetail.records.length > 0 ? (
                  <div className="space-y-4">
                    {patientDetail.records.map((r) => (
                      <div key={r.id} className="border border-slate-200 rounded-xl p-5 hover:border-vet-300 transition-colors bg-white">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-slate-800 text-base">{r.reason}</span>
                              <span className="text-[11px] bg-vet-50 text-vet-800 font-medium px-2 py-0.5 rounded-md">
                                Atendido por: {r.vet_name}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5 flex items-center space-x-1">
                              <Calendar className="w-3 h-3" />
                              <span>{new Date(r.date).toLocaleString('es-CL')}</span>
                            </p>
                          </div>
                          
                          {patientDetail.prescriptions && patientDetail.prescriptions.filter(p => p.medical_record_id === r.id).length > 0 && (
                            <button
                              onClick={() => {
                                const prescs = patientDetail.prescriptions?.filter(p => p.medical_record_id === r.id) || [];
                                generatePrescriptionPDF(patientDetail, prescs, r.vet_name);
                              }}
                              className="inline-flex items-center space-x-1.5 text-xs font-semibold text-vet-700 bg-vet-50 hover:bg-vet-100 border border-vet-200 px-3 py-1.5 rounded-lg transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Descargar Receta PDF</span>
                            </button>
                          )}
                        </div>

                        {/* SOAP Body */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-xs">
                          <div className="space-y-1">
                            <span className="font-bold text-vet-800 uppercase tracking-wider text-[11px]">
                              S - Subjetivo (Anamnesis):
                            </span>
                            <p className="text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                              {r.subjective || 'Sin antecedentes referidos.'}
                            </p>
                          </div>

                          <div className="space-y-1">
                            <span className="font-bold text-vet-800 uppercase tracking-wider text-[11px]">
                              O - Objetivo (Examen Clínico):
                            </span>
                            <div className="text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100 space-y-1">
                              <div className="flex flex-wrap gap-2 text-[11px]">
                                {r.objective_weight && <span className="bg-white px-2 py-0.5 rounded border border-slate-200 font-medium">Peso: {r.objective_weight} kg</span>}
                                {r.objective_temp && <span className="bg-white px-2 py-0.5 rounded border border-slate-200 font-medium">T°: {r.objective_temp} °C</span>}
                                {r.objective_heart_rate && <span className="bg-white px-2 py-0.5 rounded border border-slate-200 font-medium">FC: {r.objective_heart_rate} lpm</span>}
                                {r.objective_respiratory_rate && <span className="bg-white px-2 py-0.5 rounded border border-slate-200 font-medium">FR: {r.objective_respiratory_rate} rpm</span>}
                              </div>
                              <p className="text-slate-600 pt-1">{r.objective_general_exam}</p>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <span className="font-bold text-vet-800 uppercase tracking-wider text-[11px]">
                              A - Diagnóstico / Evaluación:
                            </span>
                            <p className="text-slate-800 font-semibold bg-vet-50/50 p-2.5 rounded-lg border border-vet-100">
                              {r.assessment}
                            </p>
                          </div>

                          <div className="space-y-1">
                            <span className="font-bold text-vet-800 uppercase tracking-wider text-[11px]">
                              P - Plan & Tratamiento:
                            </span>
                            <p className="text-slate-700 whitespace-pre-line bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                              {r.plan}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 text-center text-sm text-slate-400">
                    No hay atenciones médicas registradas para este paciente. Presiona "+ Nueva Atención SOAP" para comenzar la primera consulta.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
              Selecciona un paciente de la lista de la izquierda o crea uno nuevo.
            </div>
          )}
        </div>
      </div>

      {/* MODAL: Nueva Atención Médica SOAP (Motor ACVet / OpenVPM) */}
      {showSoapModal && patientDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full border border-vet-100 my-8 overflow-hidden animate-in fade-in">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-vet-800 to-vet-600 px-6 py-4 flex items-center justify-between text-white">
              <div className="flex items-center space-x-3">
                <FileText className="w-6 h-6" />
                <div>
                  <h3 className="font-bold text-lg">Nueva Ficha Clínica SOAP</h3>
                  <p className="text-xs text-vet-100">
                    Paciente: {patientDetail.name} ({patientDetail.species}) | Peso base: {patientDetail.weight_kg} kg
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowSoapModal(false)}
                className="text-white/80 hover:text-white text-sm font-semibold"
              >
                Cerrar
              </button>
            </div>

            <form onSubmit={handleSaveSoapRecord} className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
              {/* Motivo de Consulta & Veterinario */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-slate-700">Motivo de la Atención *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Control de Vacunación / Decaimiento y Vómito / Control Post Quirúrgico"
                    value={soapData.reason}
                    onChange={(e) => setSoapData({ ...soapData, reason: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-vet-500/20 focus:border-vet-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Médico a Cargo</label>
                  <input
                    type="text"
                    value={soapData.vet_name}
                    onChange={(e) => setSoapData({ ...soapData, vet_name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>

              {/* S: Subjetivo */}
              <div className="space-y-1.5 bg-vet-50/30 p-4 rounded-xl border border-vet-100">
                <label className="text-xs font-bold text-vet-800 flex items-center space-x-1.5 uppercase">
                  <span>S — Subjetivo (Anamnesis y motivo referido por el tutor)</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="El tutor relata que la mascota comenzó con..."
                  value={soapData.subjective}
                  onChange={(e) => setSoapData({ ...soapData, subjective: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-vet-500/20"
                />
              </div>

              {/* O: Objetivo (Constantes Fisiológicas y Examen) */}
              <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <label className="text-xs font-bold text-slate-800 flex items-center space-x-1.5 uppercase">
                  <Scale className="w-4 h-4 text-vet-600" />
                  <span>O — Objetivo (Constantes Fisiológicas y Examen Físico)</span>
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="text-slate-600 font-medium">Peso Actual (kg)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={soapWeightInput}
                      onChange={(e) => setSoapWeightInput(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-bold text-vet-800"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 font-medium">Temperatura (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={soapData.objective_temp}
                      onFocus={() => setSoapData((current) => ({ ...current, objective_temp: clearZeroForEditing(current.objective_temp) }))}
                      onBlur={() => setSoapData((current) => ({ ...current, objective_temp: restoreNumericDefault(current.objective_temp, '') }))}
                      onChange={(e) => setSoapData((current) => ({ ...current, objective_temp: e.target.value }))}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 font-medium">Frec. Cardíaca (lpm)</label>
                    <input
                      type="number"
                      value={soapData.objective_heart_rate}
                      onFocus={() => setSoapData((current) => ({ ...current, objective_heart_rate: clearZeroForEditing(current.objective_heart_rate) }))}
                      onBlur={() => setSoapData((current) => ({ ...current, objective_heart_rate: restoreNumericDefault(current.objective_heart_rate, '') }))}
                      onChange={(e) => setSoapData((current) => ({ ...current, objective_heart_rate: e.target.value }))}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 font-medium">Frec. Resp. (rpm)</label>
                    <input
                      type="number"
                      value={soapData.objective_respiratory_rate}
                      onFocus={() => setSoapData((current) => ({ ...current, objective_respiratory_rate: clearZeroForEditing(current.objective_respiratory_rate) }))}
                      onBlur={() => setSoapData((current) => ({ ...current, objective_respiratory_rate: restoreNumericDefault(current.objective_respiratory_rate, '') }))}
                      onChange={(e) => setSoapData((current) => ({ ...current, objective_respiratory_rate: e.target.value }))}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-bold"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-600 font-medium">Hallazgos del Examen Físico</label>
                  <textarea
                    rows={2}
                    value={soapData.objective_general_exam}
                    onChange={(e) => setSoapData({ ...soapData, objective_general_exam: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              {/* A: Diagnóstico / Assessment */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 uppercase">
                  A — Análisis / Diagnóstico *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Gastroenteritis infecciosa canina / Dermatitis atópica / Paciente Sano"
                  value={soapData.assessment}
                  onChange={(e) => setSoapData({ ...soapData, assessment: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-semibold text-slate-800 focus:bg-white focus:border-vet-500"
                />
              </div>

              {/* P: Plan Terapéutico & Prescripciones con Cálculo de Dosis */}
              <div className="space-y-3 bg-vet-50/20 p-4 rounded-xl border border-vet-100">
                <label className="text-xs font-bold text-vet-900 uppercase">
                  P — Plan Terapéutico, Receta & Insumos Utilizados *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="Indicaciones para el tutor o indicaciones de enfermería..."
                  value={soapData.plan}
                  onChange={(e) => setSoapData({ ...soapData, plan: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                />

                {/* Insumo a descontar del inventario */}
                <div className="pt-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Descontar vacuna o medicamento aplicado en box del stock:
                  </label>
                  <select
                    value={soapData.selected_inventory_id}
                    onChange={(e) => setSoapData({ ...soapData, selected_inventory_id: Number(e.target.value) })}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
                  >
                    <option value={0}>-- Ninguno (No descontar insumos) --</option>
                    {inventory.map(item => (
                      <option key={item.id} value={item.id}>
                        [{item.category}] {item.name} (Stock: {item.stock} {item.unit} | Lote: {item.batch_number || 'N/A'})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Prescriptions with instant calculator */}
                <div className="pt-3 border-t border-vet-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-vet-800">
                      Prescripción Médica (Generación de Receta):
                    </span>
                    <div className="flex items-center space-x-1">
                      <span className="text-[10px] text-slate-500 font-medium">Calculadora rápida:</span>
                      <button
                        type="button"
                        onClick={() => handleMedicationSelect('Meloxicam 0.1 mg/kg', 0.1, 0)}
                        className="text-[10px] bg-vet-100 text-vet-800 px-2 py-0.5 rounded hover:bg-vet-200 font-semibold"
                      >
                        Meloxicam
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMedicationSelect('Amoxicilina + Ác. Clavulánico 12.5 mg/kg', 12.5, 0)}
                        className="text-[10px] bg-vet-100 text-vet-800 px-2 py-0.5 rounded hover:bg-vet-200 font-semibold"
                      >
                        Amoxi+Clav
                      </button>
                    </div>
                  </div>

                  {soapData.prescriptions.map((presc, idx) => (
                    <div key={idx} className="bg-white p-3 rounded-lg border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                      <div className="sm:col-span-4">
                        <label className="text-[10px] text-slate-500 font-medium">Medicamento</label>
                        <input
                          type="text"
                          placeholder="Nombre fármaco"
                          value={presc.medication_name}
                          onChange={(e) => {
                            const updated = [...soapData.prescriptions];
                            updated[idx].medication_name = e.target.value;
                            setSoapData({ ...soapData, prescriptions: updated });
                          }}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] text-slate-500 font-medium">Dosis</label>
                        <input
                          type="text"
                          placeholder="Ej. 2.8 mg"
                          value={presc.dose}
                          onChange={(e) => {
                            const updated = [...soapData.prescriptions];
                            updated[idx].dose = e.target.value;
                            setSoapData({ ...soapData, prescriptions: updated });
                          }}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded font-semibold text-vet-800"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] text-slate-500 font-medium">Cada (hrs)</label>
                        <input
                          type="number"
                          value={presc.frequency_hours}
                          onFocus={() => setSoapData((current) => ({
                            ...current,
                            prescriptions: current.prescriptions.map((prescription, prescriptionIndex) => (
                              prescriptionIndex === idx
                                ? { ...prescription, frequency_hours: clearZeroForEditing(prescription.frequency_hours) }
                                : prescription
                            )),
                          }))}
                          onBlur={() => setSoapData((current) => ({
                            ...current,
                            prescriptions: current.prescriptions.map((prescription, prescriptionIndex) => (
                              prescriptionIndex === idx
                                ? { ...prescription, frequency_hours: restoreNumericDefault(prescription.frequency_hours, '24') }
                                : prescription
                            )),
                          }))}
                          onChange={(e) => {
                            setSoapData((current) => ({
                              ...current,
                              prescriptions: current.prescriptions.map((prescription, prescriptionIndex) => (
                                prescriptionIndex === idx
                                  ? { ...prescription, frequency_hours: e.target.value }
                                  : prescription
                              )),
                            }));
                          }}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] text-slate-500 font-medium">Días</label>
                        <input
                          type="number"
                          value={presc.duration_days}
                          onFocus={() => setSoapData((current) => ({
                            ...current,
                            prescriptions: current.prescriptions.map((prescription, prescriptionIndex) => (
                              prescriptionIndex === idx
                                ? { ...prescription, duration_days: clearZeroForEditing(prescription.duration_days) }
                                : prescription
                            )),
                          }))}
                          onBlur={() => setSoapData((current) => ({
                            ...current,
                            prescriptions: current.prescriptions.map((prescription, prescriptionIndex) => (
                              prescriptionIndex === idx
                                ? { ...prescription, duration_days: restoreNumericDefault(prescription.duration_days, '5') }
                                : prescription
                            )),
                          }))}
                          onChange={(e) => {
                            setSoapData((current) => ({
                              ...current,
                              prescriptions: current.prescriptions.map((prescription, prescriptionIndex) => (
                                prescriptionIndex === idx
                                  ? { ...prescription, duration_days: e.target.value }
                                  : prescription
                              )),
                            }));
                          }}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded"
                        />
                      </div>
                      <div className="sm:col-span-2 flex items-center pt-3">
                        <label className="flex items-center space-x-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={presc.is_retained}
                            onChange={(e) => {
                              const updated = [...soapData.prescriptions];
                              updated[idx].is_retained = e.target.checked;
                              setSoapData({ ...soapData, prescriptions: updated });
                            }}
                            className="rounded text-vet-600 focus:ring-vet-500"
                          />
                          <span className="text-[10px] text-red-700 font-bold">Retenida</span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSoapModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-sm font-medium transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex items-center space-x-2 bg-vet-600 hover:bg-vet-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Guardar Ficha Médica SOAP</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Nuevo Paciente */}
      {showNewPatientModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full border border-vet-100 my-8 overflow-hidden animate-in fade-in">
            <div className="bg-gradient-to-r from-vet-800 to-vet-600 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="font-bold text-lg">Registrar Nuevo Paciente</h3>
              <button onClick={() => setShowNewPatientModal(false)} className="text-white/80 hover:text-white text-sm font-semibold">
                Cerrar
              </button>
            </div>

            <form onSubmit={handleCreatePatient} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              {/* Tutor Selection / Creation */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800">Tutor Responsable *</label>
                  <button
                    type="button"
                    onClick={() => setShowNewTutorInline(!showNewTutorInline)}
                    className="text-vet-700 hover:text-vet-800 font-semibold text-[11px]"
                  >
                    {showNewTutorInline ? '← Seleccionar de la lista' : '+ Crear nuevo tutor'}
                  </button>
                </div>

                {!showNewTutorInline ? (
                  <select
                    value={newPatientData.tutor_id}
                    onChange={(e) => setNewPatientData({ ...newPatientData, tutor_id: parseInt(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  >
                    <option value={0}>-- Selecciona un tutor existente --</option>
                    {tutors.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.phone})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <input
                      type="text"
                      required
                      placeholder="Nombre completo *"
                      value={newTutorData.name}
                      onChange={(e) => setNewTutorData({ ...newTutorData, name: e.target.value })}
                      className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                    <input
                      type="text"
                      placeholder="RUT / DNI"
                      value={formatChileanRut(newTutorData.rut_or_dni)}
                      onChange={(e) => {
                        const input = e.currentTarget;
                        const inputValue = input.value;
                        const cursorPosition = input.selectionStart ?? inputValue.length;
                        const rawValue = normalizeChileanRut(inputValue);
                        const formattedValue = formatChileanRut(rawValue);
                        const cursorCharacters = isChileanRutInput(inputValue)
                          ? normalizeChileanRut(inputValue.slice(0, cursorPosition)).length
                          : cursorPosition;

                        setNewTutorData({ ...newTutorData, rut_or_dni: rawValue });
                        requestAnimationFrame(() => {
                          const nextPosition = isChileanRutInput(inputValue)
                            ? getRutCaretPosition(formattedValue, cursorCharacters)
                            : Math.min(cursorPosition, formattedValue.length);
                          input.setSelectionRange(nextPosition, nextPosition);
                        });
                      }}
                      className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Teléfono móvil *"
                      value={newTutorData.phone}
                      onChange={(e) => setNewTutorData({ ...newTutorData, phone: e.target.value })}
                      className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                    <input
                      type="email"
                      placeholder="Correo electrónico"
                      value={newTutorData.email}
                      onChange={(e) => setNewTutorData({ ...newTutorData, email: e.target.value })}
                      className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Patient Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700">Nombre de la Mascota *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Max, Luna, Toby"
                    value={newPatientData.name}
                    onChange={(e) => setNewPatientData({ ...newPatientData, name: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Especie *</label>
                  <select
                    value={newPatientData.species}
                    onChange={(e) => setNewPatientData({ ...newPatientData, species: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="Perro">Perro</option>
                    <option value="Gato">Gato</option>
                    <option value="Conejo">Conejo</option>
                    <option value="Hurón">Hurón</option>
                    <option value="Ave">Ave</option>
                    <option value="Exótico">Exótico</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Raza</label>
                  <input
                    type="text"
                    placeholder="Ej. Poodle, Siames, Mestizo"
                    value={newPatientData.breed}
                    onChange={(e) => setNewPatientData({ ...newPatientData, breed: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Sexo</label>
                  <select
                    value={newPatientData.sex}
                    onChange={(e) => setNewPatientData({ ...newPatientData, sex: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="Macho">Macho</option>
                    <option value="Hembra">Hembra</option>
                    <option value="Macho Castrado">Macho Castrado</option>
                    <option value="Hembra Esterilizada">Hembra Esterilizada</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Peso Inicial (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 4.5"
                    value={newPatientData.weight_kg}
                    onChange={(e) => setNewPatientData({ ...newPatientData, weight_kg: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Número de Microchip</label>
                  <input
                    type="text"
                    placeholder="15 dígitos"
                    value={newPatientData.chip_number}
                    onChange={(e) => setNewPatientData({ ...newPatientData, chip_number: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 flex items-center space-x-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                  <span>Alergias Conocidas</span>
                </label>
                <input
                  type="text"
                  placeholder="Ej. Alergia a Penicilina / Intolerancia al pollo"
                  value={newPatientData.allergies}
                  onChange={(e) => setNewPatientData({ ...newPatientData, allergies: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewPatientModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-vet-600 hover:bg-vet-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-vet-600/20"
                >
                  Registrar Mascota
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
