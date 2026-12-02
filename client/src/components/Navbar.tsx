import { 
  Stethoscope, Calendar, Bed, Package, 
  CreditCard, Smartphone, QrCode, Shield, UserCheck, BarChart3,
  type LucideIcon
} from 'lucide-react';
import { APP_CONFIG } from '../config/brand';
import {
  canViewTab,
  canGenerateQR,
  ROLE_BADGE_STYLES,
  type AppTab,
} from '../config/permissions';
import type { UserProfile } from '../types';

export type ActiveTab = AppTab;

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
  onSwitchUser: () => void;
  currentUser: UserProfile;
  wsConnected: boolean;
}

export const Navbar = ({
  activeTab,
  onTabChange,
  onOpenQR,
  onSwitchUser,
  currentUser,
  wsConnected,
}: NavbarProps) => {
  const allTabs: NavTab[] = [
    { id: 'pacientes', label: 'Pacientes & SOAP', icon: Stethoscope },
    { id: 'agenda', label: 'Agenda & Citas', icon: Calendar },
    { id: 'hospital', label: 'Hospitalización', icon: Bed },
    { id: 'inventario', label: 'Inventario & Farmacia', icon: Package },
    { id: 'pos', label: 'Caja & POS', icon: CreditCard },
    { id: 'reportes', label: 'Reportes', icon: BarChart3 },
    { id: 'movil', label: 'Asistente Celular', icon: Smartphone, highlight: true },
    { id: 'admin', label: 'Seguridad', icon: Shield },
  ];

  const tabs = allTabs.filter((tab) => canViewTab(currentUser.role, tab.id));

  return (
    <header className="bg-white border-b border-vet-100 shadow-sm sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-16 items-center justify-between gap-3">
          {/* Brand Logo & Name */}
          <div className="flex shrink-0 items-center space-x-3 cursor-pointer" onClick={() => onTabChange('pacientes')}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-vet-700 to-vet-500 flex items-center justify-center text-white shadow-md shadow-vet-500/20">
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-xl text-slate-800 tracking-tight">
                  {APP_CONFIG.appName}
                </span>
                <span className="bg-vet-100 text-vet-800 text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider">
                  PC Server
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block">
                {APP_CONFIG.shortTagline}
              </p>
            </div>
          </div>

          {/* Right Controls: User Profile, QR Modal & Live Server Status */}
          <div className="flex shrink-0 items-center space-x-2">
            {/* Active User Switcher */}
            <button
              onClick={onSwitchUser}
              className="flex items-center space-x-2 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-vet-300 hover:bg-vet-50/50 transition-colors text-left"
              title="Cambiar perfil de usuario"
            >
              <UserCheck className="w-4 h-4 text-vet-700 shrink-0" />
              <div className="hidden lg:block leading-tight">
                <div className="text-xs font-semibold text-slate-800 max-w-[120px] truncate">{currentUser.name}</div>
              </div>
              <span className={`hidden sm:inline-flex text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${ROLE_BADGE_STYLES[currentUser.role]}`}>
                {currentUser.role}
              </span>
            </button>

            {/* Live Connection Dot */}
            <div 
              className={`hidden sm:flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                wsConnected 
                ? 'bg-green-50 text-green-700 border-green-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
              title={wsConnected ? 'Conectado a WebSocket Local' : 'Reconectando WebSocket...'}
            >
              <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-green-500 animate-pulse' : 'bg-amber-500'}`} />
              <span className="hidden xl:inline">{wsConnected ? 'LAN Sincronizada' : 'Conectando'}</span>
            </div>

            {/* QR Button */}
            {canGenerateQR(currentUser.role) && (
              <button
                onClick={onOpenQR}
                className="flex items-center space-x-1.5 bg-vet-50 hover:bg-vet-100 text-vet-800 border border-vet-200 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-xs transition-colors"
              >
                <QrCode className="w-4 h-4 text-vet-700" />
                <span className="hidden sm:inline">Conectar Celular</span>
              </button>
            )}
          </div>
        </div>
        <nav aria-label="Navegación principal" className="hidden min-w-0 items-center justify-center gap-1 overflow-x-auto py-2 md:flex lg:gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                aria-label={tab.label}
                title={tab.label}
                className={`flex shrink-0 items-center gap-0 whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vet-500 focus-visible:ring-offset-2 xl:gap-2 xl:px-3 ${
                  isActive
                    ? 'bg-vet-600 text-white shadow-sm'
                    : tab.highlight
                    ? 'text-vet-700 hover:bg-vet-50 font-semibold'
                    : 'text-slate-600 hover:text-vet-700 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : tab.highlight ? 'text-vet-600' : 'text-slate-500'}`} />
                <span className="hidden xl:inline">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Mobile Sub-Navigation Bar for Small Screens */}
      <nav aria-label="Navegación móvil" className="md:hidden border-t border-slate-100 bg-slate-50 px-2 py-1 flex justify-around overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id as ActiveTab)}
              className={`flex flex-col items-center py-1.5 px-2.5 rounded-lg text-xs font-medium ${
                isActive ? 'text-vet-700 font-bold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="text-[10px] whitespace-nowrap">{tab.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
};
