import { useState, useEffect } from 'react';
import { Navbar, type ActiveTab } from './components/Navbar';
import { QRModal } from './components/QRModal';
import { PatientsView } from './components/PatientsView';
import { AppointmentsView } from './components/AppointmentsView';
import { HospitalizationView } from './components/HospitalizationView';
import { InventoryView } from './components/InventoryView';
import { POSView } from './components/POSView';
import { MobileAssistantView } from './components/MobileAssistantView';
import { api } from './services/api';
import { socketService } from './services/socket';
import type { SystemInfo } from './types';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'mobile' ? 'movil' : 'pacientes';
  });
  const [showQRModal, setShowQRModal] = useState<boolean>(false);
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [liveToast, setLiveToast] = useState<string | null>(null);

  // Fetch local server info
  useEffect(() => {
    api.getSystemInfo()
      .then(info => setSystemInfo(info))
      .catch(() => {
        // Fallback info if API is starting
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

  // Initialize WebSocket and subscribe to events (preventing memory leaks)
  useEffect(() => {
    socketService.connect();

    const unsubStatus = socketService.subscribe('CONNECTION_STATUS', (data: unknown) => {
      const payload = data as { connected: boolean };
      setWsConnected(payload.connected);
    });

    const triggerToast = (msg: string) => {
      setLiveToast(msg);
      window.setTimeout(() => setLiveToast(null), 4000);
    };

    const unsubPhoto = socketService.subscribe('PHOTO_UPLOADED', () => {
      triggerToast('📸 ¡Nueva foto recibida en tiempo real desde el celular!');
    });

    const unsubRecord = socketService.subscribe('RECORD_CREATED', () => {
      triggerToast('🩺 Ficha médica SOAP registrada exitosamente.');
    });

    const unsubHsp = socketService.subscribe('HOSPITALIZATION_LOG_ADDED', () => {
      triggerToast('🏥 Ronda médica: Nuevo control de signos/dosis registrado en el paciente.');
    });

    const unsubSale = socketService.subscribe('SALE_COMPLETED', () => {
      triggerToast('💵 Venta registrada en caja y stock actualizado.');
    });

    // Cleanup listeners on unmount (memory leak prevention)
    return () => {
      unsubStatus();
      unsubPhoto();
      unsubRecord();
      unsubHsp();
      unsubSale();
    };
  }, []);

  // Dedicated Mobile View (when accessing via ?mode=mobile or 'movil' tab)
  if (activeTab === 'movil') {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col justify-between">
        <MobileAssistantView />

        {/* Floating toggle back to Desktop view for testing */}
        <div className="fixed bottom-3 right-3 z-50">
          <button
            onClick={() => setActiveTab('pacientes')}
            className="bg-slate-900/80 hover:bg-slate-900 text-white text-[11px] font-semibold px-3 py-1.5 rounded-full shadow-lg backdrop-blur-xs transition-colors"
          >
            ← Volver a Vista PC
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-800">
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenQR={() => setShowQRModal(true)}
        wsConnected={wsConnected}
      />

      {/* Real-time Notification Toast */}
      {liveToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-900 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-xl border border-emerald-700 animate-in slide-in-from-bottom duration-300 flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>{liveToast}</span>
        </div>
      )}

      {/* Main View Container */}
      <main className="flex-1 pb-16">
        {activeTab === 'pacientes' && <PatientsView />}
        {activeTab === 'agenda' && <AppointmentsView />}
        {activeTab === 'hospital' && <HospitalizationView />}
        {activeTab === 'inventario' && <InventoryView />}
        {activeTab === 'pos' && <POSView />}
      </main>

      {/* QR Pairing Modal */}
      {showQRModal && (
        <QRModal
          systemInfo={systemInfo}
          onClose={() => setShowQRModal(false)}
        />
      )}
    </div>
  );
}

export default App;
