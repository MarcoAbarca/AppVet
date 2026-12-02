import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, Bed, Phone, CheckCircle2, Upload, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import type { Patient, HospitalizationStay } from '../types';

export const MobileAssistantView: React.FC = () => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [stays, setStays] = useState<HospitalizationStay[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'camara' | 'ronda' | 'pacientes'>('camara');
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  // Camera upload state
  const [selectedPatientId, setSelectedPatientId] = useState<number>(0);
  const [photoCategory, setPhotoCategory] = useState<string>('EVOLUCION');
  const [photoDescription, setPhotoDescription] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeLogStayId, setActiveLogStayId] = useState<number | null>(null);
  const [savingLog, setSavingLog] = useState(false);
  const [logData, setLogData] = useState({
    temperature: '',
    heart_rate: '',
    medication_administered: '',
    food_water_intake: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      setLoading(true);
      const [pts, hsp] = await Promise.all([
        api.getPatients(),
        api.getHospitalization(),
      ]);
      setPatients(pts);
      setStays(hsp);
      setSelectedPatientId((curr) => (
        pts.some((patient) => patient.id === curr) ? curr : pts[0]?.id ?? 0
      ));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'No se pudieron cargar los datos móviles.');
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

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
      setUploadSuccess(false);
      setUploadMessage('');
      setActionError('');
    }
  };

  const handleUploadPhoto = async () => {
    if (!selectedPatientId || !selectedFile) {
      setActionError('Selecciona un paciente y toma o elige una foto antes de continuar.');
      return;
    }

    try {
      setActionError('');
      setActionMessage('');
      setUploading(true);
      const result = await api.uploadPatientPhoto(
        selectedPatientId,
        selectedFile,
        photoCategory,
        photoDescription
      );
      setUploadSuccess(true);
      setUploadMessage(result.status === 'pending'
        ? 'Foto cifrada y guardada en la cola. Se enviará al recuperar la conexión.'
        : 'Foto enviada al servidor de la clínica.');
      setSelectedFile(null);
      setPreviewUrl(null);
      setPhotoDescription('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo guardar la foto.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveRound = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeLogStayId) return;
    if (!Object.values(logData).some((value) => value.trim() !== '')) {
      setActionError('Ingresa al menos un signo, tratamiento, ingesta o nota observada.');
      return;
    }

    try {
      setActionError('');
      setActionMessage('');
      setSavingLog(true);
      const result = await api.addHospitalizationLog(activeLogStayId, {
        temperature: logData.temperature ? Number(logData.temperature) : null,
        heart_rate: logData.heart_rate ? Number(logData.heart_rate) : null,
        medication_administered: logData.medication_administered.trim(),
        food_water_intake: logData.food_water_intake.trim(),
        notes: logData.notes.trim(),
      });
      setActionMessage(result.sync_status === 'pending'
        ? 'Control cifrado y guardado en la cola para sincronizar.'
        : 'Control guardado en la ficha de hospitalización.');
      setActiveLogStayId(null);
      setLogData({
        temperature: '',
        heart_rate: '',
        medication_administered: '',
        food_water_intake: '',
        notes: '',
      });
      await loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo guardar el control.');
    } finally {
      setSavingLog(false);
    }
  };

  return (
    <div className="space-y-4 pb-4">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Ingreso rápido</h2>
          <p className="mt-1 text-sm text-slate-600">Fotos clínicas y controles de ronda.</p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          aria-label="Actualizar datos móviles"
          className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      <nav aria-label="Acciones rápidas" className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-white p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('camara')}
            aria-current={activeTab === 'camara' ? 'page' : undefined}
            className={`min-h-12 rounded-lg px-2 text-center ${
              activeTab === 'camara' ? 'bg-vet-50 text-vet-900' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Cámara
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ronda')}
            aria-current={activeTab === 'ronda' ? 'page' : undefined}
            className={`min-h-12 rounded-lg px-2 text-center ${
              activeTab === 'ronda' ? 'bg-vet-50 text-vet-900' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Ronda ({stays.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pacientes')}
            aria-current={activeTab === 'pacientes' ? 'page' : undefined}
            className={`min-h-12 rounded-lg px-2 text-center ${
              activeTab === 'pacientes' ? 'bg-vet-50 text-vet-900' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Fichas ({patients.length})
          </button>
      </nav>

      {loadError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>{loadError}</span>
          <button type="button" onClick={() => void loadData()} className="min-h-12 shrink-0 rounded-lg border border-red-300 bg-white px-3 font-semibold">
            Reintentar
          </button>
        </div>
      )}
      {actionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{actionError}</p>}
      {actionMessage && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{actionMessage}</p>}

      {/* Main Content */}
      <div className="space-y-4">
        {/* TAB 1: CÁMARA MÉDICA DIRECTA */}
        {activeTab === 'camara' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <h3 className="font-bold text-slate-800 text-sm flex items-center space-x-2">
                <Camera className="w-4 h-4 text-vet-600" />
                <span>Captura de Imagen Clínica al PC</span>
              </h3>
              <p className="text-sm text-slate-600">
                Adjunta una imagen a la ficha del paciente. Sin conexión, quedará cifrada en el dispositivo para sincronizar después.
              </p>

              <div>
                <label className="text-sm font-semibold text-slate-800 block mb-1">
                  Selecciona Paciente:
                </label>
                <select
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(Number(e.target.value))}
                  disabled={patients.length === 0}
                  className="min-h-12 w-full px-3 bg-white border border-slate-300 rounded-xl text-sm font-medium"
                >
                  {patients.length === 0 && <option value={0}>No hay pacientes disponibles</option>}
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.species} - Tutor: {p.tutor_name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-sm font-semibold text-slate-800 block mb-1">
                  Categoría de la Foto:
                </label>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {['EVOLUCION', 'EXAMEN', 'CIRUGIA', 'GENERAL'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPhotoCategory(cat)}
                      className={`min-h-12 px-2 rounded-lg font-semibold border text-xs transition-colors ${
                        photoCategory === cat
                          ? 'bg-vet-600 text-white border-vet-600'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Native Mobile Camera trigger */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
                id="cameraInput"
              />

              {!previewUrl ? (
                <label
                  htmlFor="cameraInput"
                  className="flex min-h-40 flex-col items-center justify-center p-6 border-2 border-dashed border-vet-300 rounded-2xl bg-vet-50/50 hover:bg-vet-50 cursor-pointer text-center space-y-2"
                >
                  <div className="w-12 h-12 rounded-full bg-vet-600 text-white flex items-center justify-center shadow-md shadow-vet-600/30">
                    <Camera className="w-6 h-6" />
                  </div>
                  <span className="font-bold text-vet-800 text-sm">Abrir Cámara o Galería</span>
                  <span className="text-[11px] text-slate-500">Toca aquí para disparar la cámara del teléfono</span>
                </label>
              ) : (
                <div className="space-y-3">
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 aspect-video bg-black">
                    <img src={previewUrl} alt="Vista previa" className="w-full h-full object-contain" />
                    <button
                      onClick={() => {
                        setSelectedFile(null);
                        setPreviewUrl(null);
                      }}
                      type="button"
                      className="absolute top-2 right-2 min-h-12 bg-black/70 text-white text-sm px-3 rounded-md"
                    >
                      Cambiar
                    </button>
                  </div>

                  <input
                    type="text"
                    placeholder="Descripción o nota rápida (opcional)..."
                    value={photoDescription}
                    onChange={(e) => setPhotoDescription(e.target.value)}
                    className="min-h-12 w-full px-3 bg-white border border-slate-300 rounded-xl text-sm"
                  />

                  <button
                    onClick={handleUploadPhoto}
                    disabled={uploading}
                    type="button"
                    className="min-h-12 w-full bg-vet-700 hover:bg-vet-800 disabled:opacity-50 text-white font-bold rounded-xl text-sm flex items-center justify-center space-x-2"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{uploading ? 'Enviando al PC...' : 'Enviar Foto al PC Ahora'}</span>
                  </button>
                </div>
              )}

              {uploadSuccess && (
                <div className="bg-green-100 text-green-800 p-3 rounded-xl text-xs font-semibold flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" />
                  <span>{uploadMessage}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: RONDA DE HOSPITALIZACIÓN A PIE DE JAULA */}
        {activeTab === 'ronda' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="text-xs text-slate-500 font-medium px-1 flex items-center justify-between">
              <span>Pacientes en Jaulas / Camas</span>
              <span>{stays.length} internados</span>
            </div>

            {stays.map((stay) => (
              <div key={stay.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-9 h-9 rounded-xl bg-vet-100 text-vet-800 flex items-center justify-center font-bold text-sm">
                      <Bed className="w-5 h-5 text-vet-700" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-800 text-base">{stay.patient_name}</h4>
                      <span className="text-[11px] text-vet-700 font-semibold">{stay.cage_number}</span>
                    </div>
                  </div>
                  <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">
                    {stay.patient_weight} kg
                  </span>
                </div>

                <div className="text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-slate-700">
                  <span className="font-bold text-slate-800">Diagnóstico: </span>
                  {stay.reason}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActionError('');
                    setActiveLogStayId((current) => current === stay.id ? null : stay.id);
                    setLogData({
                      temperature: '',
                      heart_rate: '',
                      medication_administered: '',
                      food_water_intake: '',
                      notes: '',
                    });
                  }}
                  className="min-h-12 w-full rounded-xl border border-vet-300 bg-vet-50 px-4 text-sm font-semibold text-vet-900 hover:bg-vet-100"
                >
                  {activeLogStayId === stay.id ? 'Cerrar control' : 'Registrar control observado'}
                </button>

                {activeLogStayId === stay.id && (
                  <form onSubmit={handleSaveRound} className="space-y-3 border-t border-slate-200 pt-3">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="text-sm font-semibold text-slate-800">
                        Temperatura (°C)
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.1"
                          value={logData.temperature}
                          onChange={(event) => setLogData((current) => ({ ...current, temperature: event.target.value }))}
                          className="mt-1 min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base"
                        />
                      </label>
                      <label className="text-sm font-semibold text-slate-800">
                        Frecuencia cardíaca
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          value={logData.heart_rate}
                          onChange={(event) => setLogData((current) => ({ ...current, heart_rate: event.target.value }))}
                          className="mt-1 min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base"
                        />
                      </label>
                    </div>
                    <label className="block text-sm font-semibold text-slate-800">
                      Tratamiento o dosis efectivamente administrada
                      <input
                        type="text"
                        value={logData.medication_administered}
                        onChange={(event) => setLogData((current) => ({ ...current, medication_administered: event.target.value }))}
                        className="mt-1 min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base"
                      />
                    </label>
                    <label className="block text-sm font-semibold text-slate-800">
                      Ingesta observada
                      <input
                        type="text"
                        value={logData.food_water_intake}
                        onChange={(event) => setLogData((current) => ({ ...current, food_water_intake: event.target.value }))}
                        className="mt-1 min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base"
                      />
                    </label>
                    <label className="block text-sm font-semibold text-slate-800">
                      Notas de evolución
                      <textarea
                        rows={2}
                        value={logData.notes}
                        onChange={(event) => setLogData((current) => ({ ...current, notes: event.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={savingLog}
                      className="min-h-12 w-full rounded-xl bg-vet-700 px-4 text-sm font-semibold text-white hover:bg-vet-800 disabled:opacity-60"
                    >
                      {savingLog ? 'Guardando…' : 'Guardar control'}
                    </button>
                  </form>
                )}
              </div>
            ))}

            {stays.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
                No hay pacientes internados actualmente
              </div>
            )}
          </div>
        )}

        {/* TAB 3: LISTA RÁPIDA DE PACIENTES & LLAMADA A TUTOR */}
        {activeTab === 'pacientes' && (
          <div className="space-y-3 animate-in fade-in">
            {patients.map((p) => (
              <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-9 h-9 rounded-xl bg-vet-600 text-white flex items-center justify-center font-bold text-sm">
                      {p.name.charAt(0)}
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-800 text-sm">{p.name}</h4>
                      <span className="text-[11px] text-slate-500">{p.species} • {p.weight_kg} kg</span>
                    </div>
                  </div>
                  <a
                    href={`tel:${p.tutor_phone}`}
                    className="flex items-center space-x-1 bg-vet-50 hover:bg-vet-100 text-vet-800 border border-vet-200 px-3 py-1.5 rounded-xl text-xs font-bold"
                  >
                    <Phone className="w-3.5 h-3.5 text-vet-600" />
                    <span>Llamar</span>
                  </a>
                </div>

                <div className="text-[11px] text-slate-600 pt-1 border-t border-slate-100 flex items-center justify-between">
                  <span>Tutor: {p.tutor_name}</span>
                  <span className="text-slate-400 font-mono">{p.chip_number ? `Chip: ${p.chip_number.slice(-4)}` : 'Sin chip'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
