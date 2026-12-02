import { Capacitor, registerPlugin } from '@capacitor/core';
import type {
  AppointmentStatus,
  HospitalizationLog,
  PreventiveCareType,
} from '../types';

interface MobilePendingOperationBase {
  id: string;
  ownerId: number;
  createdAt: string;
  status: 'pending' | 'needs_attention';
  attempts: number;
  lastError?: string;
}

export type MobilePendingOperation =
  | (MobilePendingOperationBase & {
    kind: 'appointment.create';
    payload: {
      patient_id: number;
      tutor_id?: number;
      datetime: string;
      duration_minutes: number;
      reason: string;
      vet_name: string;
      status: AppointmentStatus;
      notes: string;
    };
  })
  | (MobilePendingOperationBase & {
    kind: 'preventive.create';
    payload: {
      patientId: number;
      data: {
        type: PreventiveCareType;
        name: string;
        performed_date: string;
        next_due_date: string | null;
        inventory_id: number | null;
        batch_number: string;
        notes: string;
      };
    };
  })
  | (MobilePendingOperationBase & {
    kind: 'hospitalization.log';
    payload: {
      stayId: number;
      data: Partial<HospitalizationLog>;
    };
  })
  | (MobilePendingOperationBase & {
    kind: 'photo.upload';
    payload: {
      patientId: number;
      category: string;
      description: string;
      photo_name: string;
      photo_mime_type: string;
    };
  });

type NewMobilePendingOperation =
  | Omit<Extract<MobilePendingOperation, { kind: 'appointment.create' }>, 'status' | 'attempts' | 'lastError'>
  | Omit<Extract<MobilePendingOperation, { kind: 'preventive.create' }>, 'status' | 'attempts' | 'lastError'>
  | Omit<Extract<MobilePendingOperation, { kind: 'hospitalization.log' }>, 'status' | 'attempts' | 'lastError'>
  | Omit<Extract<MobilePendingOperation, { kind: 'photo.upload' }>, 'status' | 'attempts' | 'lastError'>;

interface OfflineSnapshot {
  savedAt: string;
  value: unknown;
}

interface OfflineState {
  version: 1;
  snapshots: Record<string, OfflineSnapshot>;
  operations: MobilePendingOperation[];
  lastSyncAt: string | null;
}

interface OfflineVaultPlugin {
  read(): Promise<{ value: string | null }>;
  write(options: { value: string }): Promise<void>;
  writePhoto(options: { operationId: string; base64: string }): Promise<void>;
  readPhoto(options: { operationId: string }): Promise<{ base64: string | null }>;
  deletePhoto(options: { operationId: string }): Promise<void>;
}

const offlineVault = registerPlugin<OfflineVaultPlugin>('OfflineVault');
const EMPTY_STATE: OfflineState = { version: 1, snapshots: {}, operations: [], lastSyncAt: null };
let writeTail: Promise<void> = Promise.resolve();

export function isAndroidOfflineStoreAvailable(): boolean {
  return Capacitor.getPlatform() === 'android';
}

export function createMobileOperationId(): string {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('Este dispositivo no puede generar identificadores seguros para sincronizar.');
  }
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hexadecimal = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hexadecimal.slice(0, 8),
    hexadecimal.slice(8, 12),
    hexadecimal.slice(12, 16),
    hexadecimal.slice(16, 20),
    hexadecimal.slice(20),
  ].join('-');
}

function isOfflineState(value: unknown): value is OfflineState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<OfflineState>;
  return state.version === 1
    && Boolean(state.snapshots && typeof state.snapshots === 'object')
    && Array.isArray(state.operations)
    && state.operations.every(isMobilePendingOperation)
    && (state.lastSyncAt === null || typeof state.lastSyncAt === 'string');
}

function isMobilePendingOperation(value: unknown): value is MobilePendingOperation {
  if (!value || typeof value !== 'object') return false;
  const operation = value as Partial<MobilePendingOperation>;
  return typeof operation.id === 'string'
    && typeof operation.ownerId === 'number'
    && typeof operation.createdAt === 'string'
    && (operation.status === 'pending' || operation.status === 'needs_attention')
    && typeof operation.attempts === 'number'
    && Boolean(operation.payload && typeof operation.payload === 'object')
    && ['appointment.create', 'preventive.create', 'hospitalization.log', 'photo.upload'].includes(String(operation.kind));
}

async function readStateUnlocked(): Promise<OfflineState> {
  if (!isAndroidOfflineStoreAvailable()) return EMPTY_STATE;
  const result = await offlineVault.read();
  if (!result.value) return { ...EMPTY_STATE, snapshots: {}, operations: [] };

  let parsed: unknown;
  try {
    parsed = JSON.parse(result.value);
  } catch (error) {
    throw new Error('El archivo offline no tiene un formato válido; no se modificó para proteger los datos pendientes.', { cause: error });
  }
  if (!isOfflineState(parsed)) {
    throw new Error('La versión del almacenamiento offline no es compatible; no se modificaron los datos locales.');
  }
  return parsed;
}

function serializeState(state: OfflineState): string {
  return JSON.stringify(state);
}

function notifyQueueChanged(): void {
  window.dispatchEvent(new CustomEvent('appvet:offline-queue-change'));
}

function mutateState<T>(mutator: (state: OfflineState) => T): Promise<T> {
  const task = writeTail.then(async () => {
    const state = await readStateUnlocked();
    const result = mutator(state);
    await offlineVault.write({ value: serializeState(state) });
    notifyQueueChanged();
    return result;
  });
  writeTail = task.then(() => undefined, () => undefined);
  return task;
}

export async function readOfflineSnapshot<T>(key: string): Promise<{ value: T; savedAt: string } | null> {
  if (!isAndroidOfflineStoreAvailable()) return null;
  await writeTail;
  const snapshot = (await readStateUnlocked()).snapshots[key];
  if (!snapshot) return null;
  return { value: snapshot.value as T, savedAt: snapshot.savedAt };
}

export function saveOfflineSnapshot<T>(key: string, value: T): Promise<void> {
  if (!isAndroidOfflineStoreAvailable()) return Promise.resolve();
  return mutateState((state) => {
    state.snapshots[key] = { value, savedAt: new Date().toISOString() };
  });
}

export async function getMobileOperations(): Promise<MobilePendingOperation[]> {
  if (!isAndroidOfflineStoreAvailable()) return [];
  await writeTail;
  return (await readStateUnlocked()).operations;
}

export function enqueueMobileOperation(operation: NewMobilePendingOperation): Promise<void> {
  if (!isAndroidOfflineStoreAvailable()) {
    return Promise.reject(new Error('El almacenamiento offline cifrado solo está disponible en la aplicación Android.'));
  }
  return mutateState((state) => {
    if (state.operations.some((item) => item.id === operation.id)) return;
    state.operations.push({ ...operation, status: 'pending', attempts: 0 });
  });
}

export async function enqueuePhotoOperation(
  operation: Extract<NewMobilePendingOperation, { kind: 'photo.upload' }>,
  file: File
): Promise<void> {
  if (!isAndroidOfflineStoreAvailable()) {
    throw new Error('El almacenamiento offline cifrado solo está disponible en la aplicación Android.');
  }
  if (file.size === 0 || file.size > 10 * 1024 * 1024) {
    throw new Error('La foto offline debe pesar entre 1 byte y 10 MB.');
  }

  const buffer = await file.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  const base64 = btoa(binary);

  await offlineVault.writePhoto({ operationId: operation.id, base64 });
  try {
    await enqueueMobileOperation(operation);
  } catch (error) {
    try {
      await offlineVault.deletePhoto({ operationId: operation.id });
    } catch (cleanupError) {
      console.error('No se pudo limpiar una foto cuya operación no quedó encolada.', cleanupError);
    }
    throw error;
  }
}

export async function readQueuedPhoto(operationId: string): Promise<Blob | null> {
  if (!isAndroidOfflineStoreAvailable()) return null;
  const result = await offlineVault.readPhoto({ operationId });
  if (!result.base64) return null;
  const binary = atob(result.base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes]);
}

export async function markOperationNeedsAttention(id: string, error: string): Promise<void> {
  await mutateState((state) => {
    const operation = state.operations.find((item) => item.id === id);
    if (!operation) return;
    operation.status = 'needs_attention';
    operation.attempts += 1;
    operation.lastError = error;
  });
}

export async function markOperationPending(id: string, error?: string): Promise<void> {
  await mutateState((state) => {
    const operation = state.operations.find((item) => item.id === id);
    if (!operation) return;
    operation.status = 'pending';
    operation.attempts += 1;
    operation.lastError = error;
  });
}

export async function removeSyncedOperation(id: string): Promise<void> {
  await mutateState((state) => {
    state.operations = state.operations.filter((operation) => operation.id !== id);
    state.lastSyncAt = new Date().toISOString();
  });
  try {
    await offlineVault.deletePhoto({ operationId: id });
  } catch (error) {
    console.error('La operación se sincronizó, pero no se pudo limpiar su archivo cifrado local.', error);
    window.dispatchEvent(new CustomEvent('appvet:offline-storage-error', {
      detail: 'Una foto ya sincronizada sigue ocupando almacenamiento local.',
    }));
  }
}

export async function retryOperation(id: string): Promise<void> {
  await mutateState((state) => {
    const operation = state.operations.find((item) => item.id === id);
    if (!operation) return;
    operation.status = 'pending';
    operation.lastError = undefined;
  });
}

export async function getOfflineQueueSummary(): Promise<{ pending: number; needsAttention: number; lastSyncAt: string | null }> {
  if (!isAndroidOfflineStoreAvailable()) return { pending: 0, needsAttention: 0, lastSyncAt: null };
  await writeTail;
  const state = await readStateUnlocked();
  return {
    pending: state.operations.filter((operation) => operation.status === 'pending').length,
    needsAttention: state.operations.filter((operation) => operation.status === 'needs_attention').length,
    lastSyncAt: state.lastSyncAt,
  };
}
