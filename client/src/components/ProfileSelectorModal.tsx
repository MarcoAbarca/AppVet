import { useEffect, useState } from 'react';
import { ShieldCheck, Stethoscope, UserCog, ClipboardList, HeartPulse, X } from 'lucide-react';
import { api } from '../services/api';
import { APP_CONFIG } from '../config/brand';
import { ROLE_LABELS, ROLE_BADGE_STYLES } from '../config/permissions';
import type { UserProfile, UserRole } from '../types';

interface ProfileSelectorModalProps {
  currentUser: UserProfile | null;
  deviceToken?: string | null;
  allowClose?: boolean;
  onSelect: (user: UserProfile) => void;
  onClose?: () => void;
}

const ROLE_ICON: Record<UserRole, typeof ShieldCheck> = {
  ADMIN: UserCog,
  VET: Stethoscope,
  TECH: HeartPulse,
  RECEPTION: ClipboardList,
};

export const ProfileSelectorModal = ({
  currentUser,
  deviceToken,
  allowClose = false,
  onSelect,
  onClose,
}: ProfileSelectorModalProps) => {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectingId, setSelectingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.getAuthProfiles()
      .then((data) => {
        if (!active) return;
        const filtered = deviceToken
          ? data.filter((p) => p.role === 'ADMIN' || p.role === 'VET' || p.role === 'TECH')
          : data;
        setProfiles(filtered);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Error al cargar perfiles');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [deviceToken]);

  const handleChoose = async (profile: UserProfile) => {
    setSelectingId(profile.id);
    setError(null);
    try {
      const res = await api.selectProfile(profile.id, deviceToken);
      onSelect(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión');
    } finally {
      setSelectingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-vet-100 overflow-hidden">
        <div className="bg-gradient-to-r from-vet-800 to-vet-600 px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-vet-100" />
            </div>
            <div>
              <h2 className="font-bold text-lg leading-tight">{APP_CONFIG.appName} — Acceso de Personal</h2>
              <p className="text-xs text-vet-100/90">
                Selecciona tu perfil clínico para operar con tus permisos (acceso rápido sin clave)
              </p>
            </div>
          </div>
          {allowClose && onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-white/20 transition-colors"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-3 py-2.5 rounded-xl">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">Cargando perfiles de la clínica...</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {profiles.map((p) => {
                const Icon = ROLE_ICON[p.role];
                const isCurrent = currentUser?.id === p.id;
                const isBusy = selectingId === p.id;
                return (
                  <button
                    key={p.id}
                    disabled={isBusy}
                    onClick={() => handleChoose(p)}
                    className={`text-left p-4 rounded-xl border-2 transition-all flex flex-col justify-between space-y-3 ${
                      isCurrent
                        ? 'border-vet-500 bg-vet-50/70 shadow-sm'
                        : 'border-slate-200 hover:border-vet-400 hover:bg-vet-50/30 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="w-9 h-9 rounded-lg bg-vet-100 text-vet-700 flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${ROLE_BADGE_STYLES[p.role]}`}>
                        {p.role}
                      </span>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800 text-sm">{p.name}</div>
                      <div className="text-xs text-slate-500">{ROLE_LABELS[p.role]}</div>
                    </div>
                    <div className="text-[11px] font-medium text-vet-700">
                      {isBusy ? 'Iniciando sesión...' : isCurrent ? '● Perfil activo' : 'Ingresar →'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
