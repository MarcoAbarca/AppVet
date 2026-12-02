import { useEffect, useState } from 'react';
import { CalendarDays, ClipboardList, Eye, LogOut, PawPrint, ShieldCheck } from 'lucide-react';
import {
  tutorPortalApi,
  type PortalAppointment,
  type PortalPatient,
  type PortalPatientDetail,
  type PortalTutor,
} from '../services/tutorPortalApi';

const previewTutor: PortalTutor = {
  id: 1,
  name: 'Camila Ejemplo',
  email: 'camila@example.test',
};

const previewPatient: PortalPatient = {
  id: 1,
  tutor_id: previewTutor.id,
  name: 'Milo',
  species: 'Perro',
  breed: 'Mestizo',
  sex: 'Macho',
  birth_date: '2021-04-12',
  weight_kg: 12.4,
  allergies: 'Sin alergias conocidas',
};

const previewPatients = [previewPatient];
const previewAppointments: PortalAppointment[] = [{
  id: 1,
  patient_id: previewPatient.id,
  datetime: '2026-12-08 10:30',
  reason: 'Control anual',
  status: 'SOLICITADA',
  patient_name: previewPatient.name,
}];

const previewPatientDetails: Record<number, PortalPatientDetail> = {
  [previewPatient.id]: {
    patient: previewPatient,
    records: [{
      id: 1,
      date: '2026-11-10',
      reason: 'Control general',
      assessment: 'Buen estado general. Signos vitales dentro de rango.',
      plan: 'Mantener controles preventivos y actividad habitual.',
      vet_name: 'Dra. Ejemplo',
    }],
    prescriptions: [{
      id: 1,
      medication_name: 'Antiparasitario de ejemplo',
      dose: '1 comprimido',
      instructions: 'Dato ficticio de demostración.',
      created_at: '2026-11-10',
    }],
    preventiveCare: [{
      id: 1,
      type: 'Vacunación',
      name: 'Vacuna anual (demo)',
      performed_date: '2026-11-10',
      next_due_date: '2027-11-10',
      due_status: 'AL_DIA',
    }],
  },
};

const localPreviewAvailable = import.meta.env.DEV
  && typeof window !== 'undefined'
  && ['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname);

function displayDate(value: string): string {
  const parsed = new Date(value.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString('es-CL');
}

export function TutorPortalView() {
  const [token, setToken] = useState<string | null>(() => tutorPortalApi.getToken());
  const [previewMode, setPreviewMode] = useState(false);
  const [tutor, setTutor] = useState<PortalTutor | null>(null);
  const [patients, setPatients] = useState<PortalPatient[]>([]);
  const [appointments, setAppointments] = useState<PortalAppointment[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<PortalPatientDetail | null>(null);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeRequested, setCodeRequested] = useState(false);
  const [bookingPatientId, setBookingPatientId] = useState('');
  const [bookingDateTime, setBookingDateTime] = useState('');
  const [bookingReason, setBookingReason] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token || previewMode) return;
    let active = true;
    setLoading(true);
    Promise.all([
      tutorPortalApi.getTutor(),
      tutorPortalApi.getPatients(),
      tutorPortalApi.getAppointments(),
    ]).then(([nextTutor, nextPatients, nextAppointments]) => {
      if (!active) return;
      setTutor(nextTutor);
      setPatients(nextPatients);
      setAppointments(nextAppointments);
      setBookingPatientId((current) => current || String(nextPatients[0]?.id || ''));
    }).catch((loadError: unknown) => {
      if (!active) return;
      setError((loadError as Error).message);
      if (!tutorPortalApi.getToken()) setToken(null);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [token, previewMode]);

  const enterLocalPreview = () => {
    setPreviewMode(true);
    setToken('local-preview-only');
    setTutor(previewTutor);
    setPatients(previewPatients);
    setAppointments(previewAppointments);
    setBookingPatientId(String(previewPatient.id));
    setError('');
    setNotice('');
  };

  const handleRequestCode = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      const response = await tutorPortalApi.requestCode(email);
      setNotice(response.message);
      setCodeRequested(true);
    } catch (requestError) {
      setError((requestError as Error).message);
    }
  };

  const handleVerifyCode = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    setError('');
    try {
      const response = await tutorPortalApi.verifyCode(email, code);
      tutorPortalApi.setToken(response.token);
      setTutor(response.tutor);
      setToken(response.token);
    } catch (verifyError) {
      setError((verifyError as Error).message);
    }
  };

  const handleLogout = async () => {
    if (previewMode) {
      setPreviewMode(false);
      setToken(null);
      setTutor(null);
      setPatients([]);
      setAppointments([]);
      setSelectedPatient(null);
      setNotice('');
      return;
    }

    setError('');
    try {
      await tutorPortalApi.logout();
    } catch (logoutError) {
      setError((logoutError as Error).message);
    } finally {
      tutorPortalApi.clearToken();
      setToken(null);
      setTutor(null);
      setPatients([]);
      setAppointments([]);
      setSelectedPatient(null);
    }
  };

  const handleBooking = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (previewMode) {
      const patient = previewPatients.find((item) => item.id === Number(bookingPatientId));
      setAppointments((current) => [{
        id: Date.now(),
        patient_id: Number(bookingPatientId),
        datetime: bookingDateTime.replace('T', ' '),
        reason: bookingReason.trim(),
        status: 'SOLICITADA',
        patient_name: patient?.name,
      }, ...current]);
      setBookingDateTime('');
      setBookingReason('');
      setNotice('Vista previa: solicitud ficticia; no se guardó en la clínica.');
      return;
    }

    try {
      const created = await tutorPortalApi.requestAppointment(
        Number(bookingPatientId),
        bookingDateTime,
        bookingReason,
      );
      setAppointments((current) => [created, ...current]);
      setBookingDateTime('');
      setBookingReason('');
      setNotice('Solicitud recibida. La clínica debe confirmar la hora antes de que la cita quede agendada.');
    } catch (bookingError) {
      setError((bookingError as Error).message);
    }
  };

  const openPatient = async (patientId: number) => {
    setError('');
    setSelectedPatient(null);
    if (previewMode) {
      setSelectedPatient(previewPatientDetails[patientId] || null);
      return;
    }

    try {
      setSelectedPatient(await tutorPortalApi.getPatient(patientId));
    } catch (patientError) {
      setError((patientError as Error).message);
    }
  };

  if (!token) {
    return (
      <main className="min-h-screen bg-sky-50 px-4 py-10 sm:px-6">
        <section className="mx-auto max-w-md rounded-3xl border border-sky-100 bg-white p-7 shadow-lg">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-2xl bg-sky-100 p-3 text-sky-700"><PawPrint /></div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-sky-700">AppVet</p>
              <h1 className="text-2xl font-bold text-slate-800">Portal de tutores</h1>
            </div>
          </div>
          <p className="mb-6 text-sm text-slate-600">
            Ingresa el correo registrado en la clínica. Te enviaremos un código de un solo uso para acceder a la información de tus mascotas.
          </p>
          {!codeRequested ? (
            <form onSubmit={handleRequestCode} className="space-y-4">
              <label className="block text-sm font-semibold text-slate-700">
                Correo electrónico
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </label>
              <button className="w-full rounded-xl bg-sky-700 py-2.5 font-semibold text-white hover:bg-sky-800">
                Enviar código
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <label className="block text-sm font-semibold text-slate-700">
                Código de acceso
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-lg tracking-[0.3em] outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </label>
              <button className="w-full rounded-xl bg-sky-700 py-2.5 font-semibold text-white hover:bg-sky-800">
                Verificar y entrar
              </button>
              <button
                type="button"
                onClick={() => { setCodeRequested(false); setCode(''); setNotice(''); }}
                className="w-full py-2 text-sm font-semibold text-sky-700 hover:text-sky-900"
              >
                Usar otro correo
              </button>
            </form>
          )}
          {localPreviewAvailable && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={enterLocalPreview}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 py-2.5 font-semibold text-sky-800 hover:bg-sky-100"
              >
                <Eye className="h-4 w-4" /> Entrar a vista previa
              </button>
              <p className="mt-2 text-center text-xs text-slate-500">
                Usa datos ficticios; no accede a fichas reales ni guarda cambios.
              </p>
            </div>
          )}
          {notice && <p role="status" className="mt-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">{notice}</p>}
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <p className="mt-6 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-sky-700" />
            El código vence en 10 minutos y solo puede utilizarse una vez.
          </p>
        </section>
      </main>
    );
  }

  if (loading && !tutor) {
    return <main className="grid min-h-screen place-items-center text-sm text-slate-500">Cargando portal seguro…</main>;
  }

  return (
    <main className="min-h-screen bg-sky-50 px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-sky-700">AppVet · Portal de tutores</p>
            <h1 className="mt-1 text-xl font-bold text-slate-800">Hola, {tutor?.name || 'tutor/a'}</h1>
          </div>
          <button onClick={handleLogout} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <LogOut className="h-4 w-4" /> {previewMode ? 'Salir de la vista previa' : 'Cerrar sesión'}
          </button>
        </header>

        {previewMode && (
          <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Vista previa con datos ficticios. Las solicitudes se simulan y no se guardan.
          </p>
        )}
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-xl bg-sky-100 p-3 text-sm text-sky-900">{notice}</p>}

        {selectedPatient ? (
          <section className="space-y-4">
            <button onClick={() => setSelectedPatient(null)} className="text-sm font-semibold text-sky-800 hover:underline">← Volver a mis mascotas</button>
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <h2 className="text-xl font-bold text-slate-800">{selectedPatient.patient.name}</h2>
              <p className="text-sm text-slate-500">{selectedPatient.patient.species} · {selectedPatient.patient.breed || 'Raza no especificada'}</p>
              {selectedPatient.patient.allergies && <p className="mt-3 text-sm"><strong>Alergias:</strong> {selectedPatient.patient.allergies}</p>}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <section className="rounded-2xl bg-white p-5 shadow-sm">
                <h3 className="mb-3 flex items-center gap-2 font-bold text-slate-800"><ClipboardList className="h-4 w-4 text-sky-700" /> Historial clínico</h3>
                {selectedPatient.records.length ? selectedPatient.records.map((record) => (
                  <article key={record.id} className="border-t border-slate-100 py-3 text-sm">
                    <p className="font-semibold">{displayDate(record.date)} · {record.reason}</p>
                    <p className="mt-1 text-slate-600">{record.assessment}</p>
                    <p className="mt-1 text-slate-600"><strong>Plan:</strong> {record.plan}</p>
                    <p className="mt-1 text-xs text-slate-500">{record.vet_name}</p>
                  </article>
                )) : <p className="text-sm text-slate-500">Sin atenciones registradas.</p>}
              </section>
              <div className="space-y-4">
                <section className="rounded-2xl bg-white p-5 shadow-sm">
                  <h3 className="mb-3 font-bold text-slate-800">Medicina preventiva</h3>
                  {selectedPatient.preventiveCare.length ? selectedPatient.preventiveCare.map((record) => (
                    <article key={record.id} className="border-t border-slate-100 py-3 text-sm">
                      <p className="font-semibold">{record.name} · {record.type}</p>
                      <p className="text-slate-600">Realizada: {record.performed_date}</p>
                      {record.next_due_date && <p className="text-slate-600">Próxima: {record.next_due_date} ({record.due_status})</p>}
                    </article>
                  )) : <p className="text-sm text-slate-500">Sin registros preventivos.</p>}
                </section>
                <section className="rounded-2xl bg-white p-5 shadow-sm">
                  <h3 className="mb-3 font-bold text-slate-800">Recetas</h3>
                  {selectedPatient.prescriptions.length ? selectedPatient.prescriptions.map((prescription) => (
                    <article key={prescription.id} className="border-t border-slate-100 py-3 text-sm">
                      <p className="font-semibold">{prescription.medication_name} · {prescription.dose}</p>
                      {prescription.instructions && <p className="text-slate-600">{prescription.instructions}</p>}
                    </article>
                  )) : <p className="text-sm text-slate-500">Sin recetas registradas.</p>}
                </section>
              </div>
            </div>
          </section>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
            <section className="rounded-2xl bg-white p-5 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-800"><PawPrint className="h-5 w-5 text-sky-700" /> Mis mascotas</h2>
              {patients.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {patients.map((patient) => (
                    <button key={patient.id} onClick={() => openPatient(patient.id)} className="rounded-xl border border-slate-200 p-4 text-left hover:border-sky-400 hover:bg-sky-50">
                      <p className="font-bold text-slate-800">{patient.name}</p>
                      <p className="mt-1 text-sm text-slate-500">{patient.species} · {patient.breed || 'Raza no especificada'}</p>
                      <span className="mt-3 inline-block text-xs font-semibold text-sky-800">Ver historial →</span>
                    </button>
                  ))}
                </div>
              ) : <p className="text-sm text-slate-500">No hay mascotas asociadas a esta cuenta.</p>}
            </section>

            <section className="space-y-5">
              <form onSubmit={handleBooking} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800"><CalendarDays className="h-5 w-5 text-sky-700" /> Solicitar una hora</h2>
                <p className="text-xs text-slate-500">La hora queda pendiente hasta que la clínica la confirme.</p>
                <select required value={bookingPatientId} onChange={(event) => setBookingPatientId(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  {patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.name}</option>)}
                </select>
                <input type="datetime-local" required value={bookingDateTime} onChange={(event) => setBookingDateTime(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <textarea required maxLength={500} value={bookingReason} onChange={(event) => setBookingReason(event.target.value)} placeholder="Motivo de la consulta" className="min-h-20 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <button disabled={!patients.length} className="w-full rounded-xl bg-sky-700 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-slate-300">Enviar solicitud</button>
              </form>

              <section className="rounded-2xl bg-white p-5 shadow-sm">
                <h2 className="mb-3 font-bold text-slate-800">Mis solicitudes y citas</h2>
                {appointments.length ? appointments.map((appointment) => (
                  <article key={appointment.id} className="border-t border-slate-100 py-3 text-sm">
                    <p className="font-semibold">{appointment.patient_name || 'Mascota'} · {displayDate(appointment.datetime)}</p>
                    <p className="text-slate-600">{appointment.reason}</p>
                    <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${appointment.status === 'SOLICITADA' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'}`}>
                      {appointment.status === 'SOLICITADA' ? 'Pendiente de confirmación' : appointment.status}
                    </span>
                  </article>
                )) : <p className="text-sm text-slate-500">Aún no tienes citas.</p>}
              </section>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
