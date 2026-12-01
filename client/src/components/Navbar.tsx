import { 
  Stethoscope, Calendar, Bed, Package, 
  CreditCard, Smartphone, QrCode,
  type LucideIcon
} from 'lucide-react';
import { APP_CONFIG } from '../config/brand';

export type ActiveTab = 'pacientes' | 'agenda' | 'hospital' | 'inventario' | 'pos' | 'movil';

interface NavTab {
  id: ActiveTab;
  label: string;
  icon: LucideIcon;
  highlight?: boolean;
}

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenQR: () => void;
  wsConnected: boolean;
}

export const Navbar = ({
  activeTab,
  onTabChange,
  onOpenQR,
  wsConnected,
}: NavbarProps) => {
  const tabs: NavTab[] = [
    { id: 'pacientes', label: 'Pacientes & SOAP', icon: Stethoscope },
    { id: 'agenda', label: 'Agenda & Citas', icon: Calendar },
    { id: 'hospital', label: 'Hospitalización', icon: Bed },
    { id: 'inventario', label: 'Inventario & Farmacia', icon: Package },
    { id: 'pos', label: 'Caja & POS', icon: CreditCard },
    { id: 'movil', label: 'Asistente Celular', icon: Smartphone, highlight: true },
  ];

  return (
    <header className="bg-white border-b border-emerald-100 shadow-sm sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo & Name */}
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => onTabChange('pacientes')}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-700 to-emerald-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-xl text-slate-800 tracking-tight">
                  {APP_CONFIG.appName}
                </span>
                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider">
                  PC Server
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block">
                {APP_CONFIG.shortTagline}
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="hidden md:flex space-x-1 lg:space-x-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id as ActiveTab)}
                  className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : tab.highlight
                      ? 'text-emerald-700 hover:bg-emerald-50 font-semibold'
                      : 'text-slate-600 hover:text-emerald-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : tab.highlight ? 'text-emerald-600' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Controls: QR Modal & Live Server Status */}
          <div className="flex items-center space-x-3">
            {/* Live Connection Dot */}
            <div 
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                wsConnected 
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
              title={wsConnected ? 'Conectado a WebSocket Local' : 'Reconectando WebSocket...'}
            >
              <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
              <span className="hidden sm:inline">{wsConnected ? 'LAN Sincronizada' : 'Conectando'}</span>
            </div>

            {/* QR Button */}
            <button
              onClick={onOpenQR}
              className="flex items-center space-x-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <QrCode className="w-4 h-4 text-emerald-700" />
              <span className="hidden sm:inline">Conectar Celular</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Sub-Navigation Bar for Small Screens */}
      <div className="md:hidden border-t border-slate-100 bg-slate-50 px-2 py-1 flex justify-around overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id as ActiveTab)}
              className={`flex flex-col items-center py-1.5 px-2.5 rounded-lg text-xs font-medium ${
                isActive ? 'text-emerald-700 font-bold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="text-[10px] whitespace-nowrap">{tab.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
