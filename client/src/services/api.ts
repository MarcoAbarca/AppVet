import type { 
  Tutor, Patient, MedicalRecord, Prescription, 
  Appointment, AppointmentStatus, InventoryItem, 
  HospitalizationStay, HospitalizationLog, PatientPhoto, CashMovement,
  SystemInfo, UserProfile, PairedDevice, AuditLog, UserRole,
  PreventiveCareDueStatus, PreventiveCareRecord, PreventiveCareType, ManagementReport,
} from '../types';
import { getServerApiOrigin, setServerApiOrigin } from '../utils/serverConnection';
import {
  createMobileOperationId,
  enqueueMobileOperation,
  enqueuePhotoOperation,
  getMobileOperations,
  isAndroidOfflineStoreAvailable,
  readOfflineSnapshot,
  saveOfflineSnapshot,
} from './mobileOffline';
import type { MobilePendingOperation } from './mobileOffline';

export class NetworkUnavailableError extends Error {
  constructor() {
    super('No se pudo conectar con el servidor de la clínica.');
    this.name = 'NetworkUnavailableError';
  }
}

export interface MobileWriteOptions {
  operationId?: string;
  queueIfOffline?: boolean;
}

const configuredApiOrigin = getServerApiOrigin();
let BASE_URL = configuredApiOrigin ? `${configuredApiOrigin}/api` : '/api';
const AUTH_TOKEN_KEY = 'vet_auth_token';
const DEVICE_TOKEN_KEY = 'vet_device_token';

export function configureServerApiOrigin(origin: string): void {
  BASE_URL = `${setServerApiOrigin(origin)}/api`;
}

export const authStorage = {
  getToken(): string | null {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  },
  setToken(token: string) {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  },
  clearToken() {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  },
  getDeviceToken(): string | null {
    return localStorage.getItem(DEVICE_TOKEN_KEY);
  },
  setDeviceToken(token: string) {
    localStorage.setItem(DEVICE_TOKEN_KEY, token);
  },
  clearDeviceToken() {
    localStorage.removeItem(DEVICE_TOKEN_KEY);
  },
};

export function getAuthorizedFileUrl(filePath: string): string {
  const token = authStorage.getToken();
  const normalized = filePath.startsWith('/uploads/')
    ? `${BASE_URL}${filePath}`
    : filePath;
  if (!token) return normalized;
  const separator = normalized.includes('?') ? '&' : '?';
  return `${normalized}${separator}token=${encodeURIComponent(token)}`;
}

async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const token = authStorage.getToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch (error) {
    if (error instanceof TypeError) throw new NetworkUnavailableError();
    throw error;
  }
  if (res.status === 401) {
    authStorage.clearToken();
    window.dispatchEvent(new CustomEvent('vet:unauthorized'));
  }
  return res;
}

async function getResponseError(res: Response, fallback: string): Promise<string> {
  const body: unknown = await res.json().catch(() => null);
  if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
    return body.error;
  }
  if (res.status === 404) {
    return `${fallback} (HTTP 404). La ruta no está disponible en el servidor; reinicia el backend para cargar la versión actual.`;
  }
  return `${fallback} (HTTP ${res.status})`;
}

function getAuthenticatedUserClaims(): { id: number; role: UserRole; expiresAt: number | null } | null {
  const token = authStorage.getToken();
  const encodedPayload = token?.split('.')[1];
  if (!encodedPayload) return null;
  try {
    const base64 = encodedPayload.replace(/-/g, '+').replace(/_/g, '/');
    const paddedBase64 = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(paddedBase64)) as {
      sub?: number | string;
      role?: UserRole;
      exp?: number;
    };
    const userId = Number(payload.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0 || !payload.role) return null;
    return {
      id: userId,
      role: payload.role,
      expiresAt: typeof payload.exp === 'number' && Number.isFinite(payload.exp)
        ? payload.exp * 1000
        : null,
    };
  } catch {
    return null;
  }
}

export async function cacheMobileUserProfile(user: UserProfile): Promise<void> {
  if (!isAndroidOfflineStoreAvailable()) return;
  const claims = getAuthenticatedUserClaims();
  if (!claims || claims.id !== user.id || claims.role !== user.role) return;
  await saveSnapshotWithoutBlocking('profile', user);
}

export async function getCachedMobileUserProfile(): Promise<UserProfile | null> {
  if (!isAndroidOfflineStoreAvailable()) return null;
  const claims = getAuthenticatedUserClaims();
  if (!claims?.expiresAt || claims.expiresAt <= Date.now()) return null;

  const snapshot = await readMobileSnapshot<UserProfile>('profile');
  if (!snapshot || snapshot.value.id !== claims.id || snapshot.value.role !== claims.role) return null;
  return snapshot.value;
}

function getMobileSnapshotKey(key: string): string | null {
  const claims = getAuthenticatedUserClaims();
  if (!claims) return null;
  return `mobile:${claims.id}:${claims.role}:${key}`;
}

async function readMobileSnapshot<T>(key: string) {
  const scopedKey = getMobileSnapshotKey(key);
  return scopedKey ? readOfflineSnapshot<T>(scopedKey) : null;
}

async function saveSnapshotWithoutBlocking<T>(key: string, value: T): Promise<void> {
  if (!isAndroidOfflineStoreAvailable()) return;
  const scopedKey = getMobileSnapshotKey(key);
  if (!scopedKey) return;
  try {
    await saveOfflineSnapshot(scopedKey, value);
  } catch (error) {
    console.error('No se pudo actualizar la copia offline cifrada.', error);
    window.dispatchEvent(new CustomEvent('appvet:offline-storage-error', {
      detail: 'No se pudo actualizar la copia offline cifrada.',
    }));
  }
}

async function getJsonWithOfflineCache<T>(key: string, url: string, fallback: string): Promise<T> {
  try {
    const res = await authFetch(url);
    if (!res.ok) throw new Error(await getResponseError(res, fallback));
    const value = await res.json() as T;
    await saveSnapshotWithoutBlocking(key, value);
    return value;
  } catch (error) {
    if (!(error instanceof NetworkUnavailableError) || !isAndroidOfflineStoreAvailable()) throw error;
    const claims = getAuthenticatedUserClaims();
    if (!claims?.expiresAt || claims.expiresAt <= Date.now()) {
      throw new Error('La sesión móvil venció; conéctate a la clínica para volver a autenticarte.');
    }
    const snapshot = await readMobileSnapshot<T>(key);
    if (!snapshot) {
      throw new Error(`${fallback}. No hay conexión ni una copia local disponible.`);
    }
    window.dispatchEvent(new CustomEvent('appvet:offline-cache-used', {
      detail: { key, savedAt: snapshot.savedAt },
    }));
    return snapshot.value;
  }
}

function requireOfflineRole(allowedRoles: UserRole[]): number {
  const claims = getAuthenticatedUserClaims();
  if (!claims) throw new Error('No se pudo verificar el perfil para guardar la operación offline.');
  if (!claims.expiresAt || claims.expiresAt <= Date.now()) {
    throw new Error('La sesión móvil venció; conéctate a la clínica para volver a autenticarte.');
  }
  if (!allowedRoles.includes(claims.role)) {
    throw new Error(`El perfil ${claims.role} no tiene permiso para esta acción offline.`);
  }
  return claims.id;
}

function getPendingOperations() {
  const userId = getAuthenticatedUserClaims()?.id;
  return getMobileOperations().then((operations) => (
    operations.filter((operation) => operation.ownerId === userId)
  ));
}

function getTemporaryId(operationId: string): number {
  const hex = operationId.replace(/-/g, '').slice(-8);
  return -Math.max(1, Number.parseInt(hex, 16));
}

function normalizePreventiveName(value: string): string {
  return value.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function getLocalPreventiveStatus(nextDueDate: string | null): PreventiveCareDueStatus {
  if (!nextDueDate) return 'SIN_FECHA';
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const daysUntilDue = Math.floor(
    (Date.parse(`${nextDueDate}T00:00:00`) - Date.parse(`${todayIso}T00:00:00`)) / 86_400_000
  );
  if (!Number.isFinite(daysUntilDue)) return 'FECHA_INVALIDA';
  if (daysUntilDue < 0) return 'VENCIDO';
  return daysUntilDue <= 30 ? 'PROXIMO' : 'PENDIENTE';
}

export const api = {
  // System Info & QR
  async getSystemInfo(): Promise<SystemInfo> {
    const res = await fetch(`${BASE_URL}/system/info`);
    if (!res.ok) throw new Error('Error al obtener información de red del sistema');
    return res.json();
  },

  // Auth & Profiles
  async getAuthProfiles(): Promise<UserProfile[]> {
    const res = await fetch(`${BASE_URL}/auth/profiles`);
    if (!res.ok) throw new Error('Error al cargar perfiles de usuario');
    return res.json();
  },

  async selectProfile(userId: number, deviceToken?: string | null): Promise<{ token: string; user: UserProfile; deviceId: number | null }> {
    const res = await fetch(`${BASE_URL}/auth/select-profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, deviceToken: deviceToken || undefined }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Error al iniciar sesión con el perfil');
    }
    const data = await res.json();
    authStorage.setToken(data.token);
    return data;
  },

  async getMe(): Promise<{ user: UserProfile; deviceId: number | null }> {
    const res = await authFetch(`${BASE_URL}/auth/me`);
    if (!res.ok) throw new Error('Sesión inválida o expirada');
    return res.json();
  },

  // Secure QR Pairing & Devices
  async generateQrToken(): Promise<{ pairingToken: string; expiresAt: string }> {
    const res = await authFetch(`${BASE_URL}/pairing/qr-token`, { method: 'POST' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Error al generar token QR');
    }
    return res.json();
  },

  async exchangePairingToken(pairingToken: string, deviceName: string): Promise<{ deviceToken: string; token: string; user: UserProfile; device: PairedDevice }> {
    const res = await fetch(`${BASE_URL}/pairing/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingToken, deviceName }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Error al vincular dispositivo con QR');
    }
    const data = await res.json();
    authStorage.setDeviceToken(data.deviceToken);
    authStorage.setToken(data.token);
    return data;
  },

  async getDevices(): Promise<PairedDevice[]> {
    const res = await authFetch(`${BASE_URL}/devices`);
    if (!res.ok) throw new Error('Error al cargar dispositivos vinculados');
    return res.json();
  },

  async revokeDevice(id: number): Promise<void> {
    const res = await authFetch(`${BASE_URL}/devices/${id}/revoke`, { method: 'PATCH' });
    if (!res.ok) throw new Error('Error al revocar dispositivo');
  },

  // Users Management (ADMIN)
  async getUsers(): Promise<UserProfile[]> {
    const res = await authFetch(`${BASE_URL}/users`);
    if (!res.ok) throw new Error('Error al cargar usuarios');
    return res.json();
  },

  async createUser(data: { name: string; username: string; role: UserRole }): Promise<UserProfile> {
    const res = await authFetch(`${BASE_URL}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Error al crear usuario');
    }
    return res.json();
  },

  async updateUser(id: number, data: { name?: string; role?: UserRole; active?: boolean }): Promise<UserProfile> {
    const res = await authFetch(`${BASE_URL}/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Error al actualizar usuario');
    }
    return res.json();
  },

  // Audit & Backup (ADMIN)
  async getAuditLogs(): Promise<AuditLog[]> {
    const res = await authFetch(`${BASE_URL}/audit-logs`);
    if (!res.ok) throw new Error('Error al cargar registro de auditoría');
    return res.json();
  },

  async downloadBackup(): Promise<void> {
    const res = await authFetch(`${BASE_URL}/system/backup`);
    if (!res.ok) throw new Error('Error al generar respaldo de base de datos');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `vet_backup_${stamp}.sqlite`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  // Tutors
  async getTutors(): Promise<Tutor[]> {
    const res = await authFetch(`${BASE_URL}/tutors`);
    if (!res.ok) throw new Error('Error al cargar tutores');
    return res.json();
  },

  async createTutor(data: Partial<Tutor>): Promise<Tutor> {
    const res = await authFetch(`${BASE_URL}/tutors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al crear tutor');
    }
    return res.json();
  },

  // Patients
  async getPatients(): Promise<Patient[]> {
    return getJsonWithOfflineCache<Patient[]>('patients', `${BASE_URL}/patients`, 'Error al cargar pacientes');
  },

  async getPatient(id: number): Promise<Patient> {
    return getJsonWithOfflineCache<Patient>(`patient:${id}`, `${BASE_URL}/patients/${id}`, 'Error al cargar detalle del paciente');
  },

  async createPatient(data: Partial<Patient>): Promise<Patient> {
    const res = await authFetch(`${BASE_URL}/patients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al registrar paciente');
    }
    return res.json();
  },

  async updatePatient(id: number, data: Partial<Patient>): Promise<Patient> {
    const res = await authFetch(`${BASE_URL}/patients/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al actualizar paciente');
    return res.json();
  },

  // Medical Record (SOAP)
  async createMedicalRecord(
    patientId: number, 
    data: {
      reason: string;
      subjective?: string;
      objective_weight?: number;
      objective_temp?: number;
      objective_heart_rate?: number;
      objective_respiratory_rate?: number;
      objective_mucous_membranes?: string;
      objective_general_exam?: string;
      assessment: string;
      plan: string;
      vet_name?: string;
      prescriptions?: Array<{
        medication_name: string;
        dose: string;
        frequency_hours: number;
        duration_days: number;
        instructions: string;
        is_retained: boolean;
      }>;
      inventory_deductions?: Array<{
        inventory_id: number;
        quantity: number;
      }>;
    }
  ): Promise<{ record: MedicalRecord; prescriptions: Prescription[] }> {
    const res = await authFetch(`${BASE_URL}/patients/${patientId}/records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al guardar ficha clínica SOAP');
    }
    return res.json();
  },

  // Preventive care
  async getPreventiveCare(patientId: number): Promise<PreventiveCareRecord[]> {
    const records = await getJsonWithOfflineCache<PreventiveCareRecord[]>(
      `preventive:${patientId}`,
      `${BASE_URL}/patients/${patientId}/preventive-care`,
      'Error al cargar el seguimiento preventivo'
    );
    if (!isAndroidOfflineStoreAvailable()) return records;

    const pending = (await getPendingOperations()).filter(
      (operation): operation is Extract<MobilePendingOperation, { kind: 'preventive.create' }> => (
        operation.kind === 'preventive.create' && operation.payload.patientId === patientId
      )
    );
    const pendingNames = new Set(pending.map((operation) => (
      `${operation.payload.data.type}:${normalizePreventiveName(operation.payload.data.name)}`
    )));
    const existing = records.map((record) => (
      record.is_current && pendingNames.has(`${record.type}:${normalizePreventiveName(record.name)}`)
        ? { ...record, is_current: false, due_status: 'HISTORICO' as const }
        : record
    ));
    const pendingRecords = pending.map((operation) => {
      const data = operation.payload.data;
      return {
        id: getTemporaryId(operation.id),
        patient_id: patientId,
        type: data.type,
        name: data.name,
        performed_date: data.performed_date,
        next_due_date: data.next_due_date,
        inventory_id: data.inventory_id,
        inventory_name: undefined,
        product_name: undefined,
        batch_number: data.batch_number,
        vet_name: '',
        notes: data.notes,
        created_at: operation.createdAt,
        is_current: true,
        due_status: getLocalPreventiveStatus(data.next_due_date),
        sync_status: operation.status,
      };
    });
    return [...pendingRecords, ...existing];
  },

  async createPreventiveCare(patientId: number, data: {
    type: PreventiveCareType;
    name: string;
    performed_date: string;
    next_due_date: string | null;
    inventory_id: number | null;
    batch_number: string;
    notes: string;
  }, options: MobileWriteOptions = {}): Promise<PreventiveCareRecord> {
    const operationId = options.operationId || createMobileOperationId();
    try {
      const res = await authFetch(`${BASE_URL}/patients/${patientId}/preventive-care`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, client_operation_id: operationId }),
      });
      if (!res.ok) throw new Error(await getResponseError(res, 'Error al registrar la atención preventiva'));
      const created = await res.json() as PreventiveCareRecord;
      const previous = await readMobileSnapshot<PreventiveCareRecord[]>(`preventive:${patientId}`);
      await saveSnapshotWithoutBlocking(`preventive:${patientId}`, [created, ...(previous?.value || [])]);
      return created;
    } catch (error) {
      if (!(error instanceof NetworkUnavailableError)
        || !isAndroidOfflineStoreAvailable()
        || options.queueIfOffline === false) {
        throw error;
      }

      const ownerId = requireOfflineRole(['ADMIN', 'VET']);
      const operation = { id: operationId, kind: 'preventive.create' as const, ownerId, createdAt: new Date().toISOString(), payload: { patientId, data } };
      await enqueueMobileOperation(operation);
      return {
        id: getTemporaryId(operationId),
        patient_id: patientId,
        ...data,
        vet_name: '',
        created_at: operation.createdAt,
        is_current: true,
        due_status: getLocalPreventiveStatus(data.next_due_date),
        sync_status: 'pending',
      };
    }
  },

  async updatePreventiveCareDueDate(id: number, nextDueDate: string | null): Promise<PreventiveCareRecord> {
    const res = await authFetch(`${BASE_URL}/preventive-care/${id}/schedule`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ next_due_date: nextDueDate }),
    });
    if (!res.ok) throw new Error(await getResponseError(res, 'Error al reprogramar el seguimiento preventivo'));
    return res.json();
  },

  // Patient Photos (Mobile Upload)
  async uploadPatientPhoto(
    patientId: number,
    file: File,
    category = 'EVOLUCION',
    description = '',
    options: MobileWriteOptions = {}
  ): Promise<{ status: 'uploaded' | 'pending'; operationId: string; photo?: PatientPhoto }> {
    const operationId = options.operationId || createMobileOperationId();
    const formData = new FormData();
    formData.append('photo', file);
    formData.append('category', category);
    formData.append('description', description);
    formData.append('client_operation_id', operationId);

    try {
      const res = await authFetch(`${BASE_URL}/patients/${patientId}/photos`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Error al subir foto médica');
      }
      const photo = await res.json() as PatientPhoto;
      const cachedPatient = await readMobileSnapshot<Patient>(`patient:${patientId}`);
      if (cachedPatient) {
        await saveSnapshotWithoutBlocking(`patient:${patientId}`, {
          ...cachedPatient.value,
          photos: [photo, ...(cachedPatient.value.photos || [])],
        });
      }
      return { status: 'uploaded', operationId, photo };
    } catch (error) {
      if (!(error instanceof NetworkUnavailableError)
        || !isAndroidOfflineStoreAvailable()
        || options.queueIfOffline === false) {
        throw error;
      }

      const ownerId = requireOfflineRole(['ADMIN', 'VET', 'TECH']);
      const createdAt = new Date().toISOString();
      await enqueuePhotoOperation({
        id: operationId,
        kind: 'photo.upload',
        ownerId,
        createdAt,
        payload: {
          patientId,
          category,
          description,
          photo_name: file.name || 'foto-clinica.jpg',
          photo_mime_type: file.type || 'image/jpeg',
        },
      }, file);
      return { status: 'pending', operationId };
    }
  },

  // Appointments
  async getAppointments(): Promise<Appointment[]> {
    const appointments = await getJsonWithOfflineCache<Appointment[]>(
      'appointments',
      `${BASE_URL}/appointments`,
      'Error al cargar agenda de citas'
    );
    if (!isAndroidOfflineStoreAvailable()) return appointments;

    const pending = (await getPendingOperations()).filter((operation) => operation.kind === 'appointment.create');
    const patients = await readMobileSnapshot<Patient[]>('patients');
    const patientById = new Map((patients?.value || []).map((patient) => [patient.id, patient]));
    const pendingAppointments = pending.map((operation) => {
      const data = operation.payload;
      const patient = patientById.get(data.patient_id);
      return {
        id: getTemporaryId(operation.id),
        patient_id: data.patient_id,
        tutor_id: data.tutor_id,
        datetime: data.datetime,
        duration_minutes: data.duration_minutes,
        reason: data.reason,
        vet_name: data.vet_name,
        status: data.status,
        notes: data.notes,
        created_at: operation.createdAt,
        patient_name: patient?.name,
        patient_species: patient?.species,
        tutor_name: patient?.tutor_name,
        tutor_phone: patient?.tutor_phone,
        sync_status: operation.status,
      };
    });
    return [...appointments, ...pendingAppointments];
  },

  async createAppointment(data: Partial<Appointment>, options: MobileWriteOptions = {}): Promise<Appointment> {
    const operationId = options.operationId || createMobileOperationId();
    try {
      const res = await authFetch(`${BASE_URL}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, client_operation_id: operationId }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Error al agendar cita');
      }
      const created = await res.json() as Appointment;
      const previous = await readMobileSnapshot<Appointment[]>('appointments');
      await saveSnapshotWithoutBlocking('appointments', [created, ...(previous?.value || [])]);
      return created;
    } catch (error) {
      if (!(error instanceof NetworkUnavailableError)
        || !isAndroidOfflineStoreAvailable()
        || options.queueIfOffline === false) {
        throw error;
      }

      if (!data.datetime || !data.reason || (!data.patient_id && !data.tutor_id)) {
        throw new Error('Completa paciente/tutor, fecha y motivo antes de guardar una cita offline.');
      }
      const ownerId = requireOfflineRole(['ADMIN', 'VET']);
      const payload = {
        patient_id: data.patient_id || 0,
        tutor_id: data.tutor_id,
        datetime: data.datetime,
        duration_minutes: data.duration_minutes || 30,
        reason: data.reason,
        vet_name: data.vet_name || '',
        status: data.status || 'PROGRAMADA',
        notes: data.notes || '',
      };
      const createdAt = new Date().toISOString();
      await enqueueMobileOperation({
        id: operationId,
        kind: 'appointment.create',
        ownerId,
        createdAt,
        payload,
      });
      const patients = await readMobileSnapshot<Patient[]>('patients');
      const patient = patients?.value.find((item) => item.id === payload.patient_id);
      return {
        ...payload,
        id: getTemporaryId(operationId),
        created_at: createdAt,
        patient_name: patient?.name,
        patient_species: patient?.species,
        tutor_name: patient?.tutor_name,
        tutor_phone: patient?.tutor_phone,
        sync_status: 'pending',
      };
    }
  },

  async updateAppointmentStatus(id: number, status: AppointmentStatus): Promise<Appointment> {
    if (id < 0) {
      throw new Error('La cita está pendiente de sincronización; actualiza su estado cuando vuelva la conexión.');
    }
    const res = await authFetch(`${BASE_URL}/appointments/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error('Error al actualizar estado de la cita');
    return res.json();
  },

  // Inventory
  async getInventory(): Promise<InventoryItem[]> {
    return getJsonWithOfflineCache<InventoryItem[]>('inventory', `${BASE_URL}/inventory`, 'Error al cargar inventario');
  },

  async createInventoryItem(data: Partial<InventoryItem>): Promise<InventoryItem> {
    const res = await authFetch(`${BASE_URL}/inventory`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Error al crear ítem de inventario');
    }
    return res.json();
  },

  async updateStock(id: number, delta?: number, newStock?: number): Promise<InventoryItem> {
    const res = await authFetch(`${BASE_URL}/inventory/${id}/stock`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delta, new_stock: newStock }),
    });
    if (!res.ok) throw new Error('Error al actualizar stock');
    return res.json();
  },

  // Hospitalization
  async getHospitalization(): Promise<HospitalizationStay[]> {
    const stays = await getJsonWithOfflineCache<HospitalizationStay[]>(
      'hospitalization',
      `${BASE_URL}/hospitalization`,
      'Error al cargar pacientes internados'
    );
    if (!isAndroidOfflineStoreAvailable()) return stays;

    const pending = (await getPendingOperations()).filter((operation) => operation.kind === 'hospitalization.log');
    const logsByStay = new Map<number, HospitalizationLog[]>();
    pending.forEach((operation) => {
      const stayId = operation.payload.stayId;
      const logs = logsByStay.get(stayId) || [];
      logs.push({
        ...operation.payload.data,
        id: getTemporaryId(operation.id),
        stay_id: stayId,
        timestamp: operation.createdAt,
        vet_or_tech_name: operation.payload.data.vet_or_tech_name || '',
        sync_status: operation.status,
      });
      logsByStay.set(stayId, logs);
    });
    return stays.map((stay) => ({
      ...stay,
      logs: [...(logsByStay.get(stay.id) || []), ...(stay.logs || [])]
        .sort((left, right) => right.timestamp.localeCompare(left.timestamp)),
    }));
  },

  async createHospitalizationStay(data: { patient_id: number; cage_number: string; reason: string; notes?: string }): Promise<HospitalizationStay> {
    const res = await authFetch(`${BASE_URL}/hospitalization`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al ingresar paciente a hospitalización');
    return res.json();
  },

  async addHospitalizationLog(
    stayId: number,
    data: Partial<HospitalizationLog>,
    options: MobileWriteOptions = {}
  ): Promise<HospitalizationLog> {
    const operationId = options.operationId || createMobileOperationId();
    try {
      const res = await authFetch(`${BASE_URL}/hospitalization/${stayId}/logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, client_operation_id: operationId }),
      });
      if (!res.ok) throw new Error(await getResponseError(res, 'Error al registrar signos vitales/medicamento'));
      const created = await res.json() as HospitalizationLog;
      const previous = await readMobileSnapshot<HospitalizationStay[]>('hospitalization');
      if (previous) {
        await saveSnapshotWithoutBlocking('hospitalization', previous.value.map((stay) => (
          stay.id === stayId ? { ...stay, logs: [created, ...(stay.logs || [])] } : stay
        )));
      }
      return created;
    } catch (error) {
      if (!(error instanceof NetworkUnavailableError)
        || !isAndroidOfflineStoreAvailable()
        || options.queueIfOffline === false) {
        throw error;
      }

      const hasEntry = data.temperature !== undefined
        || data.heart_rate !== undefined
        || Boolean(data.medication_administered?.trim())
        || Boolean(data.food_water_intake?.trim())
        || Boolean(data.notes?.trim());
      if (!hasEntry) throw new Error('Registra al menos un signo, tratamiento, ingesta o nota.');

      const ownerId = requireOfflineRole(['ADMIN', 'VET', 'TECH']);
      const createdAt = new Date().toISOString();
      const payloadData = {
        temperature: data.temperature ?? null,
        heart_rate: data.heart_rate ?? null,
        medication_administered: data.medication_administered || '',
        food_water_intake: data.food_water_intake || '',
        notes: data.notes || '',
        vet_or_tech_name: data.vet_or_tech_name || '',
      };
      await enqueueMobileOperation({
        id: operationId,
        kind: 'hospitalization.log',
        ownerId,
        createdAt,
        payload: { stayId, data: payloadData },
      });
      return {
        ...payloadData,
        id: getTemporaryId(operationId),
        stay_id: stayId,
        timestamp: createdAt,
        sync_status: 'pending',
      };
    }
  },

  async dischargePatient(stayId: number): Promise<void> {
    const res = await authFetch(`${BASE_URL}/hospitalization/${stayId}/discharge`, {
      method: 'PATCH',
    });
    if (!res.ok) throw new Error('Error al dar de alta al paciente');
  },

  // POS Sales & Cash
  async getCashStatus(): Promise<{ balance: number; total_in: number; total_out: number; movements: CashMovement[] }> {
    const res = await authFetch(`${BASE_URL}/cash/status`);
    if (!res.ok) throw new Error('Error al cargar estado de caja');
    return res.json();
  },

  async getManagementReport(from: string, to: string): Promise<ManagementReport> {
    const params = new URLSearchParams({ from, to });
    const res = await authFetch(`${BASE_URL}/reports/summary?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Error al cargar los reportes de gestión');
    }
    return res.json();
  },

  async processSale(data: {
    tutor_id?: number;
    items: Array<{ inventory_id?: number; item_name: string; quantity: number; unit_price: number }>;
    payment_method: string;
  }): Promise<{ saleId: number; total: number }> {
    const res = await authFetch(`${BASE_URL}/sales`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al procesar venta');
    }
    return res.json();
  },

  async addCashMovement(data: { type: string; amount: number; description?: string; payment_method?: string }): Promise<CashMovement> {
    const res = await authFetch(`${BASE_URL}/cash/movements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Error al registrar movimiento de caja');
    }
    return res.json();
  }
};
