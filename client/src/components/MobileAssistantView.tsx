import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Camera, Bed, Phone, CheckCircle2, 
  Smartphone, Upload, RefreshCw
} from 'lucide-react';
import { api } from '../services/api';
import { APP_CONFIG } from '../config/brand';
import type { Patient, HospitalizationStay } from '../types';

export const MobileAssistantView: React.FC = () => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [stays, setStays] = useState<HospitalizationStay[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'camara' | 'ronda' | 'pacientes'>('camara');

  // Camera upload state
  const [selectedPatientId, setSelectedPatientId] = useState<number>(0);
  const [photoCategory, setPhotoCategory] = useState<string>('EVOLUCION');
  const [photoDescription, setPhotoDescription] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [pts, hsp] = await Promise.all([
        api.getPatients(),
        api.getHospitalization(),
      ]);
      setPatients(pts);
      setStays(hsp);
      setSelectedPatientId((curr) => (curr === 0 && pts.length > 0 ? pts[0].id : curr));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setUploadSuccess(false);
    }
  };

  const handleUploadPhoto = async () => {
    if (!selectedPatientId || !selectedFile) {
      alert('Por favor selecciona una mascota y toma o sube una foto.');
      return;
    }

    try {
      setUploading(true);
      await api.uploadPatientPhoto(selectedPatientId, selectedFile, photoCategory, photoDescription);
      setUploadSuccess(true);
      setSelectedFile(null);
      setPreviewUrl(null);
      setPhotoDescription('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleQuickMedLog = async (stayId: number, medText: string) => {
    try {
      await api.addHospitalizationLog(stayId, {
        medication_administered: medText || 'Tratamiento horario aplicado en ronda',
        temperature: 38.5,
        vet_or_tech_name: 'Móvil / Ronda',
      });
      alert('¡Dosis registrada en tiempo real en la pantalla del PC!');
      await loadData();
    } catch (err) {
      alert((err as Error).message);
    }
  };

  return (
    <div className="max-w-md mx-auto min-h-screen bg-slate-50 flex flex-col justify-between pb-8">
      {/* Mobile App Header */}
      <div className="bg-gradient-to-r from-emerald-800 to-emerald-600 px-5 py-4 text-white shadow-md sticky top-0 z-30">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Smartphone className="w-5 h-5 text-emerald-200" />
            <div>
              <h2 className="font-bold text-base tracking-tight">{APP_CONFIG.appName} Móvil</h2>
              <p className="text-[10px] text-emerald-100">Asistente Clínico Operativo en LAN</p>
            </div>
          </div>
          <button onClick={loadData} className="p-1 rounded-full hover:bg-white/10">
            <RefreshCw className={`w-4 h-4 text-emerald-100 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Mobile Subtabs */}
        <div className="grid grid-cols-3 gap-1 mt-3 bg-emerald-950/30 p-1 rounded-xl text-xs font-semibold">
          <button
            onClick={() => setActiveTab('camara')}
            className={`py-1.5 rounded-lg text-center transition-all ${
              activeTab === 'camara' ? 'bg-white text-emerald-900 shadow-xs' : 'text-emerald-100 hover:text-white'
            }`}
          >
            Cámara
          </button>
          <button
            onClick={() => setActiveTab('ronda')}
            className={`py-1.5 rounded-lg text-center transition-all ${
              activeTab === 'ronda' ? 'bg-white text-emerald-900 shadow-xs' : 'text-emerald-100 hover:text-white'
            }`}
          >
            Ronda ({stays.length})
          </button>
          <button
            onClick={() => setActiveTab('pacientes')}
            className={`py-1.5 rounded-lg text-center transition-all ${
              activeTab === 'pacientes' ? 'bg-white text-emerald-900 shadow-xs' : 'text-emerald-100 hover:text-white'
            }`}
          >
            Fichas ({patients.length})
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="p-4 flex-1 space-y-4">
        {/* TAB 1: CÁMARA MÉDICA DIRECTA */}
        {activeTab === 'camara' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <h3 className="font-bold text-slate-800 text-sm flex items-center space-x-2">
                <Camera className="w-4 h-4 text-emerald-600" />
                <span>Captura de Imagen Clínica al PC</span>
              </h3>
              <p className="text-xs text-slate-500">
                Toma una foto de una herida, examen o cirugía; se transferirá en directo a la ficha del paciente en tu PC.
              </p>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Selecciona Paciente:
                </label>
                <select
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                >
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.species} - Tutor: {p.tutor_name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Categoría de la Foto:
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {['EVOLUCION', 'EXAMEN', 'CIRUGIA', 'GENERAL'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPhotoCategory(cat)}
                      className={`py-1.5 px-2 rounded-lg font-semibold border text-[11px] transition-colors ${
                        photoCategory === cat
                          ? 'bg-emerald-600 text-white border-emerald-600'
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
                  className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-emerald-300 rounded-2xl bg-emerald-50/50 hover:bg-emerald-50 cursor-pointer transition-colors text-center space-y-2"
                >
                  <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/30">
                    <Camera className="w-6 h-6" />
                  </div>
                  <span className="font-bold text-emerald-800 text-sm">Abrir Cámara o Galería</span>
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
                      className="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded-md"
                    >
                      Cambiar
                    </button>
                  </div>

                  <input
                    type="text"
                    placeholder="Descripción o nota rápida (opcional)..."
                    value={photoDescription}
                    onChange={(e) => setPhotoDescription(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />

                  <button
                    onClick={handleUploadPhoto}
                    disabled={uploading}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl text-sm flex items-center justify-center space-x-2 shadow-md shadow-emerald-600/20"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{uploading ? 'Enviando al PC...' : 'Enviar Foto al PC Ahora'}</span>
                  </button>
                </div>
              )}

              {uploadSuccess && (
                <div className="bg-emerald-100 text-emerald-800 p-3 rounded-xl text-xs font-semibold flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>¡Foto subida con éxito! Ya se visualiza en la pantalla de tu PC.</span>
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
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-sm">
                      <Bed className="w-5 h-5 text-emerald-700" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-800 text-base">{stay.patient_name}</h4>
                      <span className="text-[11px] text-emerald-700 font-semibold">{stay.cage_number}</span>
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

                {/* Quick actions for nursing / rounds */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => handleQuickMedLog(stay.id, 'Antibiótico / Analgésico administrado según indicación')}
                    className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 py-2 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center space-x-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Marcar Dosis</span>
                  </button>

                  <button
                    onClick={() => {
                      const temp = prompt('Ingresa la Temperatura actual (°C):', '38.5');
                      if (temp) {
                        api.addHospitalizationLog(stay.id, {
                          temperature: parseFloat(temp),
                          notes: 'Control rápido tomado desde el móvil a pie de jaula',
                        }).then(() => {
                          alert('Temperatura actualizada en el PC');
                          loadData();
                        });
                      }
                    }}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 py-2 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center space-x-1"
                  >
                    <span>Medir T°</span>
                  </button>
                </div>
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
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-sm">
                      {p.name.charAt(0)}
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-800 text-sm">{p.name}</h4>
                      <span className="text-[11px] text-slate-500">{p.species} • {p.weight_kg} kg</span>
                    </div>
                  </div>
                  <a
                    href={`tel:${p.tutor_phone}`}
                    className="flex items-center space-x-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-xl text-xs font-bold"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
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
