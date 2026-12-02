import { Capacitor } from '@capacitor/core';
import { useState, useEffect, useRef } from 'react';
import { Navbar, type ActiveTab } from './components/Navbar';
import { QRModal } from './components/QRModal';
import { PatientsView } from './components/PatientsView';
import { AppointmentsView } from './components/AppointmentsView';
import { HospitalizationView } from './components/HospitalizationView';
import { InventoryView } from './components/InventoryView';
import { POSView } from './components/POSView';
import { MobileAppShell } from './components/MobileAppShell';
import { ProfileSelectorModal } from './components/ProfileSelectorModal';
import { AdminSecurityView } from './components/AdminSecurityView';
import { ReportsView } from './components/ReportsView';
import { TutorPortalView } from './components/TutorPortalView';
import { MobileConnectionSetup } from './components/MobileConnectionSetup';
import {
  api,
  authStorage,
  cacheMobileUserProfile,
  getCachedMobileUserProfile,
  NetworkUnavailableError,
} from './services/api';
import { socketService } from './services/socket';
import { canViewTab, getDefaultTabForRole } from './config/permissions';
import type { SystemInfo, UserProfile } from './types';

export function App() {
  const isTutorPortalMode = new URLSearchParams(window.location.search).get('mode') === 'tutor';
  const isNativeMobileMode = Capacitor.isNativePlatform() && !isTutorPortalMode;
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return Capacitor.isNativePlatform() || params.get('mode') === 'mobile' ? 'movil' : 'pacientes';
  });
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [showQRModal, setShowQRModal] = useState<boolean>(false);
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Bootstrap authentication & optional QR pairing exchange
  useEffect(() => {
    let mounted = true;
    const bootstrapAuth = async () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('mode') === 'tutor') {
        setAuthReady(true);
        return;
      }
      const pairingToken = params.get('pairing_token');
      const isMobileMode = params.get('mode') === 'mobile';

      if (pairingToken) {
        try {
          const ua = navigator.userAgent.includes('Android')
            ? 'Android LAN'
            : navigator.userAgent.includes('iPhone')
            ? 'iPhone LAN'
            : 'Celular LAN';
          const result = await api.exchangePairingToken(pairingToken, ua);
          if (!mounted) return;
          setCurrentUser(result.user);
          await cacheMobileUserProfile(result.user);
          setActiveTab('movil');
          // Clean pairing_token from URL so refresh won't re-submit it
          params.delete('pairing_token');
          params.delete('api_url');
          const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
          window.history.replaceState({}, '', cleanUrl);
          socketService.reconnectWithAuth();
        } catch (err) {
          if (!mounted) return;
          setPairingError(err instanceof Error ? err.message : 'No se pudo vincular el celular');
          if (!isMobileMode) setShowProfileModal(true);
        } finally {
          if (mounted) setAuthReady(true);
        }
        return;
      }

      if (authStorage.getToken()) {
        try {
          const me = await api.getMe();
          if (!mounted) return;
          setCurrentUser(me.user);
          await cacheMobileUserProfile(me.user);
          setActiveTab((prev) => (canViewTab(me.user.role, prev) ? prev : getDefaultTabForRole(me.user.role)));
          socketService.reconnectWithAuth();
        } catch (error) {
          if (!mounted) return;
          if (isNativeMobileMode && error instanceof NetworkUnavailableError) {
            try {
              const cachedUser = await getCachedMobileUserProfile();
              if (!mounted) return;
              if (cachedUser) {
                setCurrentUser(cachedUser);
                setActiveTab('movil');
              } else {
                setPairingError('No hay un perfil móvil guardado para esta sesión. Conéctate a la red de la clínica para validar el acceso.');
              }
            } catch (cacheError) {
              console.error('No se pudo recuperar el perfil móvil cifrado.', cacheError);
              setPairingError(cacheError instanceof Error
                ? cacheError.message
                : 'No se pudo abrir el perfil móvil guardado.');
            }
          } else {
            authStorage.clearToken();
            setCurrentUser(null);
            setShowProfileModal(true);
          }
        } finally {
          if (mounted) setAuthReady(true);
        }
        return;
      }

      if (isNativeMobileMode) {
        setAuthReady(true);
        return;
      }

      if (mounted) {
        setAuthReady(true);
        setShowProfileModal(true);
      }
    };

    bootstrapAuth();
    return () => {
      mounted = false;
    };
  }, [isNativeMobileMode]);

  // Listen for unauthorized / revoked sessions globally
  useEffect(() => {
    const handleUnauthorized = () => {
      socketService.disconnect();
      setCurrentUser(null);
      setShowProfileModal(true);
    };
    window.addEventListener('vet:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('vet:unauthorized', handleUnauthorized);
    };
  }, []);

  // Fetch local server info
  useEffect(() => {
    api.getSystemInfo()
      .then(info => setSystemInfo(info))
      .catch(() => {
        setSystemInfo({
          appName: 'VetCore',
          localIp: window.location.hostname,
          apiPort: 4000,
          clientPort: 5173,
          apiUrl: `http://${window.location.hostname}:4000`,
          clientUrl: `http://${window.location.hostname}:5173`,
          status: 'online',
          timestamp: new Date().toISOString(),
        });
      });
  }, []);

  // Subscribe to WebSocket events (preventing memory leaks)
  useEffect(() => {
    const triggerToast = (msg: string) => {
      setLiveToast(msg);
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setLiveToast(null);
        toastTimerRef.current = null;
      }, 4000);
    };

    const unsubStatus = socketService.subscribe('CONNECTION_STATUS', (data: unknown) => {
      const payload = data as { connected: boolean };
      setWsConnected(payload.connected);
    });
    const unsubPhoto = socketService.subscribe('PHOTO_UPLOADED', () => {
      triggerToast('📸 ¡Nueva foto recibida en tiempo real desde el celular!');
    });
    const unsubRecord = socketService.subscribe('RECORD_CREATED', () => {
      triggerToast('🩺 Ficha médica SOAP registrada exitosamente.');
    });
    const unsubHsp = socketService.subscribe('HOSPITALIZATION_LOG_ADDED', () => {
      triggerToast('🏥 Ronda médica: Nuevo control de signos/dosis registrado.');
    });
    const unsubSale = socketService.subscribe('SALE_COMPLETED', () => {
      triggerToast('💵 Venta registrada en caja y stock actualizado.');
    });
    const unsubDeviceRevoked = socketService.subscribe('DEVICE_REVOKED', () => {
      triggerToast('🔒 Dispositivo móvil revocado desde administración.');
    });

    return () => {
      unsubStatus();
      unsubPhoto();
      unsubRecord();
      unsubHsp();
      unsubSale();
      unsubDeviceRevoked();
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  const handleUserSelected = (user: UserProfile) => {
    setCurrentUser(user);
    void cacheMobileUserProfile(user);
    setShowProfileModal(false);
    setPairingError(null);
    setActiveTab((prev) => (canViewTab(user.role, prev) ? prev : getDefaultTabForRole(user.role)));
    socketService.reconnectWithAuth();
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm font-medium text-slate-500">
        Verificando sesión segura...
      </div>
    );
  }

  if (isTutorPortalMode) {
    return <TutorPortalView />;
  }

  if (isNativeMobileMode && !currentUser) {
    return <MobileConnectionSetup onConnected={handleUserSelected} initialError={pairingError || undefined} />;
  }

  if (pairingError && !currentUser) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-red-200 shadow-lg max-w-md w-full p-6 text-center space-y-4">
          <div className="text-red-600 font-bold text-lg">Error de Vinculación QR</div>
          <p className="text-sm text-slate-600">{pairingError}</p>
          <button
            onClick={() => {
              setPairingError(null);
              setShowProfileModal(true);
            }}
            className="px-4 py-2 bg-vet-600 hover:bg-vet-700 text-white text-sm font-semibold rounded-lg"
          >
            Seleccionar Perfil Manualmente
          </button>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-50">
        <ProfileSelectorModal
          currentUser={null}
          deviceToken={authStorage.getDeviceToken()}
          onSelect={handleUserSelected}
        />
      </div>
    );
  }

  // Dedicated Mobile View (when accessing via ?mode=mobile or 'movil' tab)
  if (activeTab === 'movil' && canViewTab(currentUser.role, 'movil')) {
    return (
      <>
        <MobileAppShell
          key={currentUser.id}
          currentUser={currentUser}
          onSwitchUser={() => setShowProfileModal(true)}
          onExitMobile={!isNativeMobileMode ? () => setActiveTab(getDefaultTabForRole(currentUser.role)) : undefined}
        />

        {showProfileModal && (
          <ProfileSelectorModal
            currentUser={currentUser}
            deviceToken={authStorage.getDeviceToken()}
            allowClose
            onSelect={handleUserSelected}
            onClose={() => setShowProfileModal(false)}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-800">
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenQR={() => setShowQRModal(true)}
        onSwitchUser={() => setShowProfileModal(true)}
        currentUser={currentUser}
        wsConnected={wsConnected}
      />

      {/* Real-time Notification Toast */}
      {liveToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-vet-900 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-xl border border-vet-700 animate-in slide-in-from-bottom duration-300 flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-vet-400 animate-ping" />
          <span>{liveToast}</span>
        </div>
      )}

      {/* Main View Container */}
      <main className="flex-1 pb-16 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {activeTab === 'pacientes' && canViewTab(currentUser.role, 'pacientes') && (
          <PatientsView key={currentUser.id} userRole={currentUser.role} userName={currentUser.name} />
        )}
        {activeTab === 'agenda' && canViewTab(currentUser.role, 'agenda') && (
          <AppointmentsView key={currentUser.id} userRole={currentUser.role} userName={currentUser.name} />
        )}
        {activeTab === 'hospital' && canViewTab(currentUser.role, 'hospital') && (
          <HospitalizationView userRole={currentUser.role} />
        )}
        {activeTab === 'inventario' && canViewTab(currentUser.role, 'inventario') && (
          <InventoryView userRole={currentUser.role} />
        )}
        {activeTab === 'pos' && canViewTab(currentUser.role, 'pos') && (
          <POSView userRole={currentUser.role} />
        )}
        {activeTab === 'reportes' && canViewTab(currentUser.role, 'reportes') && (
          <ReportsView />
        )}
        {activeTab === 'admin' && canViewTab(currentUser.role, 'admin') && (
          <AdminSecurityView />
        )}
      </main>

      {/* QR Pairing Modal */}
      {showQRModal && (
        <QRModal
          systemInfo={systemInfo}
          onClose={() => setShowQRModal(false)}
        />
      )}

      {/* Quick Profile Switcher Modal */}
      {showProfileModal && (
        <ProfileSelectorModal
          currentUser={currentUser}
          deviceToken={authStorage.getDeviceToken()}
          allowClose
          onSelect={handleUserSelected}
          onClose={() => setShowProfileModal(false)}
        />
      )}
    </div>
  );
}

export default App;
