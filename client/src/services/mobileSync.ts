import { api, NetworkUnavailableError } from './api';
import {
  getMobileOperations,
  isAndroidOfflineStoreAvailable,
  markOperationNeedsAttention,
  markOperationPending,
  readQueuedPhoto,
  removeSyncedOperation,
  retryOperation,
  type MobilePendingOperation,
} from './mobileOffline';

let syncing = false;

export interface MobileSyncResult {
  state: 'synced' | 'idle' | 'offline' | 'attention' | 'busy' | 'unavailable';
  synced: number;
  pending: number;
  needsAttention: number;
  message?: string;
}

function operationErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo sincronizar la operación.';
}

async function syncOperation(operation: MobilePendingOperation): Promise<void> {
  switch (operation.kind) {
    case 'appointment.create':
      await api.createAppointment(operation.payload, { operationId: operation.id, queueIfOffline: false });
      return;
    case 'preventive.create':
      await api.createPreventiveCare(
        operation.payload.patientId,
        operation.payload.data,
        { operationId: operation.id, queueIfOffline: false }
      );
      return;
    case 'hospitalization.log':
      await api.addHospitalizationLog(
        operation.payload.stayId,
        operation.payload.data,
        { operationId: operation.id, queueIfOffline: false }
      );
      return;
    case 'photo.upload': {
      const photo = await readQueuedPhoto(operation.id);
      if (!photo) {
        throw new Error('No se encontró el archivo cifrado de esta foto pendiente.');
      }
      const file = new File([photo], operation.payload.photo_name, {
        type: operation.payload.photo_mime_type,
      });
      await api.uploadPatientPhoto(
        operation.payload.patientId,
        file,
        operation.payload.category,
        operation.payload.description,
        { operationId: operation.id, queueIfOffline: false }
      );
    }
  }
}

function buildResult(
  state: MobileSyncResult['state'],
  synced: number,
  pending: number,
  needsAttention: number,
  message?: string
): MobileSyncResult {
  const result = { state, synced, pending, needsAttention, message };
  window.dispatchEvent(new CustomEvent('appvet:sync-state', { detail: result }));
  return result;
}

export async function syncPendingMobileOperations(currentUserId: number): Promise<MobileSyncResult> {
  if (!isAndroidOfflineStoreAvailable()) {
    return buildResult('unavailable', 0, 0, 0, 'La sincronización offline está disponible en la app Android.');
  }
  if (!navigator.onLine) {
    const operations = await getMobileOperations();
    return buildResult(
      'offline',
      0,
      operations.filter((operation) => operation.status === 'pending').length,
      operations.filter((operation) => operation.status === 'needs_attention').length,
      'Sin conexión a Internet o a la red local de la clínica.'
    );
  }
  if (syncing) return buildResult('busy', 0, 0, 0);

  syncing = true;
  window.dispatchEvent(new CustomEvent('appvet:sync-state', { detail: { state: 'syncing' } }));
  let synced = 0;
  let failureMessage: string | undefined;
  try {
    const session = await api.getMe();
    if (session.user.id !== currentUserId) {
      return buildResult('attention', 0, 0, 0, 'El perfil activo no coincide con la sesión autenticada.');
    }

    const operations = await getMobileOperations();
    const pending = operations.filter((operation) => operation.status === 'pending');
    for (const operation of pending) {
      if (operation.ownerId !== session.user.id) {
        const message = 'Esta operación fue registrada con otro perfil. Vuelve a ese perfil para sincronizarla.';
        await markOperationNeedsAttention(operation.id, message);
        failureMessage = message;
        continue;
      }

      try {
        await syncOperation(operation);
        await removeSyncedOperation(operation.id);
        synced += 1;
      } catch (error) {
        const message = operationErrorMessage(error);
        if (error instanceof NetworkUnavailableError) {
          await markOperationPending(operation.id, message);
          failureMessage = message;
          break;
        }
        await markOperationNeedsAttention(operation.id, message);
        failureMessage = message;
      }
    }

    const remaining = await getMobileOperations();
    const pendingCount = remaining.filter((operation) => operation.status === 'pending').length;
    const attentionCount = remaining.filter((operation) => operation.status === 'needs_attention').length;
    if (attentionCount > 0) {
      return buildResult('attention', synced, pendingCount, attentionCount, failureMessage || 'Hay operaciones que requieren revisión.');
    }
    return buildResult(
      pendingCount > 0 ? 'offline' : synced > 0 ? 'synced' : 'idle',
      synced,
      pendingCount,
      attentionCount,
      failureMessage
    );
  } catch (error) {
    if (error instanceof NetworkUnavailableError) {
      const operations = await getMobileOperations();
      return buildResult(
        'offline',
        synced,
        operations.filter((operation) => operation.status === 'pending').length,
        operations.filter((operation) => operation.status === 'needs_attention').length,
        error.message
      );
    }
    throw error;
  } finally {
    syncing = false;
  }
}

export async function retryMobileOperation(id: string, userId: number): Promise<MobileSyncResult> {
  await retryOperation(id);
  return syncPendingMobileOperations(userId);
}
