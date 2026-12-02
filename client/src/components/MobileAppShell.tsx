import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  CalendarDays,
  ClipboardList,
  Home,
  PawPrint,
  RefreshCw,
  ShieldPlus,
  UserRound,
} from 'lucide-react';
import { AppointmentsView } from './AppointmentsView';
import { HospitalizationView } from './HospitalizationView';
import { MobileAssistantView } from './MobileAssistantView';
import { MobilePreventiveView } from './MobilePreventiveView';
import { PatientsView } from './PatientsView';
import { ROLE_LABELS, canViewTab } from '../config/permissions';
import { getMobileOperations, isAndroidOfflineStoreAvailable } from '../services/mobileOffline';
import {
  retryMobileOperation,
  syncPendingMobileOperations,
  type MobileSyncResult,
} from '../services/mobileSync';
import type { MobilePendingOperation } from '../services/mobileOffline';
import type { UserProfile } from '../types';

type MobileSection = 'inicio' | 'pacientes' | 'agenda' | 'preventiva' | 'hospital';
type MobileSyncState = MobileSyncResult['state'] | 'syncing';

interface MobileAppShellProps {
  currentUser: UserProfile;
  onSwitchUser: () => void;
  onExitMobile?: () => void;
}

const SECTION_ITEMS = [
  { id: 'inicio', label: 'Inicio', icon: Home, permission: 'movil' },
  { id: 'pacientes', label: 'Pacientes', icon: PawPrint, permission: 'pacientes' },
  { id: 'agenda', label: 'Agenda', icon: CalendarDays, permission: 'agenda' },
  { id: 'preventiva', label: 'Preventiva', icon: ShieldPlus, permission: 'pacientes' },
  { id: 'hospital', label: 'Hospital', icon: Activity, permission: 'hospital' },
] as const;

const OPERATION_LABELS: Record<MobilePendingOperation['kind'], string> = {
  'appointment.create': 'Cita',
  'preventive.create': 'Atención preventiva',
  'hospitalization.log': 'Control hospitalario',
  'photo.upload': 'Foto clínica',
};

function isMobileSyncState(value: unknown): value is MobileSyncState {
  return value === 'syncing'
    || value === 'synced'
    || value === 'idle'
    || value === 'offline'
    || value === 'attention'
    || value === 'busy'
    || value === 'unavailable';
}

export function MobileAppShell({
  currentUser,
  onSwitchUser,
  onExitMobile,
}: MobileAppShellProps) {
  const [activeSection, setActiveSection] = useState<MobileSection>('inicio');
  const [online, setOnline] = useState(() => navigator.onLine);
  const [syncState, setSyncState] = useState<MobileSyncState>('idle');
  const [syncMessage, setSyncMessage] = useState('');
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);
  const [operations, setOperations] = useState<MobilePendingOperation[]>([]);
  const [queueError, setQueueError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [cacheMessage, setCacheMessage] = useState('');
  const offlineAvailable = isAndroidOfflineStoreAvailable();

  const refreshQueue = useCallback(async () => {
    try {
      const allOperations = await getMobileOperations();
      setOperations(allOperations.filter((operation) => operation.ownerId === currentUser.id));
      setQueueError('');
    } catch (error) {
      console.error('No se pudo leer la cola offline cifrada.', error);
      setQueueError(error instanceof Error ? error.message : 'No se pudo leer la cola offline.');
    }
  }, [currentUser.id]);

  const syncNow = useCallback(async () => {
    if (!offlineAvailable || syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const result = await syncPendingMobileOperations(currentUser.id);
      setSyncState(result.state);
      setSyncMessage(result.message || (
        result.state === 'synced' ? 'Cambios sincronizados con la clínica.' : ''
      ));
      if (result.synced > 0) {
        window.dispatchEvent(new CustomEvent('appvet:mobile-sync-complete'));
      }
      await refreshQueue();
    } catch (error) {
      console.error('No se pudo iniciar la sincronización móvil.', error);
      setSyncState('attention');
      setSyncMessage(error instanceof Error ? error.message : 'No se pudo sincronizar.');
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [currentUser.id, offlineAvailable, refreshQueue]);

  useEffect(() => {
    const handleNetworkChange = () => {
      const isOnline = navigator.onLine;
      setOnline(isOnline);
      if (isOnline) {
        setCacheMessage('');
        void syncNow();
      }
    };
    const handleQueueChange = () => void refreshQueue();
    const handleCacheUsed = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (!detail || typeof detail !== 'object') return;
      const savedAt = (detail as { savedAt?: unknown }).savedAt;
      if (typeof savedAt !== 'string') return;
      const savedDate = new Date(savedAt);
      if (Number.isNaN(savedDate.getTime())) return;
      setCacheMessage(`Mostrando datos guardados el ${savedDate.toLocaleString('es-CL')}.`);
    };
    const handleStorageError = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      setStorageError(typeof detail === 'string' ? detail : 'Error del almacenamiento cifrado local.');
    };
    const handleSyncState = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (!detail || typeof detail !== 'object') return;
      const state = (detail as { state?: unknown }).state;
      const message = (detail as { message?: unknown }).message;
      if (isMobileSyncState(state)) setSyncState(state);
      if (typeof message === 'string') setSyncMessage(message);
    };

    window.addEventListener('online', handleNetworkChange);
    window.addEventListener('offline', handleNetworkChange);
    window.addEventListener('appvet:offline-queue-change', handleQueueChange);
    window.addEventListener('appvet:sync-state', handleSyncState);
    window.addEventListener('appvet:offline-cache-used', handleCacheUsed);
    window.addEventListener('appvet:offline-storage-error', handleStorageError);
    void refreshQueue();
    if (navigator.onLine) void syncNow();

    return () => {
      window.removeEventListener('online', handleNetworkChange);
      window.removeEventListener('offline', handleNetworkChange);
      window.removeEventListener('appvet:offline-queue-change', handleQueueChange);
      window.removeEventListener('appvet:sync-state', handleSyncState);
      window.removeEventListener('appvet:offline-cache-used', handleCacheUsed);
      window.removeEventListener('appvet:offline-storage-error', handleStorageError);
    };
  }, [refreshQueue, syncNow]);

  const handleRetry = async (operationId: string) => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const result = await retryMobileOperation(operationId, currentUser.id);
      setSyncState(result.state);
      setSyncMessage(result.message || 'Se revisó la operación.');
      if (result.synced > 0) {
        window.dispatchEvent(new CustomEvent('appvet:mobile-sync-complete'));
      }
      await refreshQueue();
    } catch (error) {
      console.error('No se pudo reintentar la operación móvil.', error);
      setSyncMessage(error instanceof Error ? error.message : 'No se pudo reintentar la operación.');
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  };

  const destinations = SECTION_ITEMS.filter((item) => canViewTab(currentUser.role, item.permission));

  return (
    <div className="min-h-[100dvh] bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-vet-950 bg-vet-900 text-white">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 py-2">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold">{'AppVet Móvil'}</h1>
            <p className="truncate text-xs text-vet-100">{currentUser.name} · {ROLE_LABELS[currentUser.role]}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-white/20 px-2.5 py-1 text-xs sm:inline-flex">
              <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-300' : 'bg-amber-300'}`} />
              {online ? 'Con red' : 'Sin red'}
            </span>
            <button
              type="button"
              onClick={onSwitchUser}
              aria-label={`Cambiar perfil, actualmente ${currentUser.name}`}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <UserRound className="h-5 w-5" />
              <span className="hidden max-w-28 truncate sm:inline">{currentUser.name}</span>
            </button>
            {onExitMobile && (
              <button
                type="button"
                onClick={onExitMobile}
                className="hidden min-h-12 rounded-xl px-3 text-sm font-semibold hover:bg-white/10 md:inline-flex md:items-center"
              >
                Vista PC
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto min-h-[calc(100dvh-4rem)] max-w-7xl md:flex">
        <nav
          aria-label="Navegación principal móvil"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:sticky md:top-16 md:h-[calc(100dvh-4rem)] md:w-24 md:shrink-0 md:border-r md:border-t-0 md:pb-0"
        >
          <div className="grid grid-cols-5 gap-1 px-1 pt-1 md:flex md:flex-col md:gap-2 md:px-2 md:pt-3">
            {destinations.map((item) => {
              const Icon = item.icon;
              const selected = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => setActiveSection(item.id)}
                  className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vet-700 md:min-h-20 md:w-full md:px-2 ${
                    selected
                      ? 'bg-vet-50 text-vet-900'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="max-w-full truncate text-[10px] font-semibold leading-3 md:text-[11px]">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <main className="min-w-0 flex-1 px-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-5 md:px-7 md:pb-8 md:pt-6">
          <section aria-label="Estado de conexión y sincronización" className="mb-5 border-b border-slate-200 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <span className={`h-2.5 w-2.5 rounded-full ${online ? 'bg-emerald-600' : 'bg-amber-500'}`} />
                  {online ? 'Conexión disponible' : 'Trabajando sin conexión'}
                  {offlineAvailable && operations.length > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                      {operations.length} pendiente{operations.length === 1 ? '' : 's'}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-600" role="status" aria-live="polite">
                  {queueError || storageError || syncMessage || (
                    !offlineAvailable
                      ? 'La cola cifrada offline está disponible solo en la app Android.'
                      : syncState === 'syncing'
                        ? 'Sincronizando cambios…'
                        : operations.length > 0
                          ? 'Los cambios guardados se enviarán al recuperar la conexión.'
                          : 'Los cambios están sincronizados.'
                  )}
                </p>
                {cacheMessage && (
                  <p className="mt-1 text-xs text-amber-900" role="status">{cacheMessage}</p>
                )}
              </div>
              {offlineAvailable && (
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  disabled={!online || syncing}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Sincronizando' : 'Sincronizar'}
                </button>
              )}
            </div>

            {offlineAvailable && operations.length > 0 && (
              <details className="mt-3">
                <summary className="inline-flex min-h-12 cursor-pointer items-center gap-2 text-sm font-semibold text-vet-900 underline underline-offset-4">
                  <ClipboardList className="h-4 w-4" />
                  Revisar operaciones pendientes
                </summary>
                <ul className="mt-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                  {operations.map((operation) => (
                    <li key={operation.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800">
                          {OPERATION_LABELS[operation.kind]}
                          {operation.status === 'needs_attention' && (
                            <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">
                              Requiere revisión
                            </span>
                          )}
                        </p>
                        <p className="mt-1 break-words text-xs text-slate-600">
                          {operation.lastError || new Date(operation.createdAt).toLocaleString('es-CL')}
                        </p>
                      </div>
                      {operation.status === 'needs_attention' && online && (
                        <button
                          type="button"
                          disabled={syncing}
                          onClick={() => void handleRetry(operation.id)}
                          className="min-h-12 shrink-0 rounded-lg border border-red-300 px-3 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60"
                        >
                          Reintentar
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          {activeSection === 'inicio' && <MobileAssistantView />}
          {activeSection === 'pacientes' && (
            <PatientsView userRole={currentUser.role} userName={currentUser.name} />
          )}
          {activeSection === 'agenda' && (
            <AppointmentsView userRole={currentUser.role} userName={currentUser.name} />
          )}
          {activeSection === 'preventiva' && <MobilePreventiveView userRole={currentUser.role} />}
          {activeSection === 'hospital' && <HospitalizationView userRole={currentUser.role} />}
        </main>
      </div>
    </div>
  );
}
