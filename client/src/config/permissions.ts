import type { UserRole } from '../types';

export type AppTab = 'pacientes' | 'agenda' | 'hospital' | 'inventario' | 'pos' | 'reportes' | 'movil' | 'admin';

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrador / Dirección',
  VET: 'Médico Veterinario',
  TECH: 'Técnico / Enfermería',
  RECEPTION: 'Recepción / Caja',
};

export const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  ADMIN: 'bg-vet-900 text-vet-100 border-vet-700',
  VET: 'bg-vet-100 text-vet-800 border-vet-300',
  TECH: 'bg-teal-100 text-teal-800 border-teal-300',
  RECEPTION: 'bg-sky-100 text-sky-800 border-sky-300',
};

const TAB_PERMISSIONS: Record<AppTab, UserRole[]> = {
  pacientes: ['ADMIN', 'VET', 'TECH', 'RECEPTION'],
  agenda: ['ADMIN', 'VET', 'TECH', 'RECEPTION'],
  hospital: ['ADMIN', 'VET', 'TECH'],
  inventario: ['ADMIN', 'VET', 'TECH', 'RECEPTION'],
  pos: ['ADMIN', 'RECEPTION'],
  reportes: ['ADMIN'],
  movil: ['ADMIN', 'VET', 'TECH'],
  admin: ['ADMIN'],
};

export function canViewTab(role: UserRole, tab: AppTab): boolean {
  return TAB_PERMISSIONS[tab].includes(role);
}

export function getDefaultTabForRole(role: UserRole): AppTab {
  if (role === 'RECEPTION') return 'agenda';
  if (role === 'TECH') return 'hospital';
  return 'pacientes';
}

export function canCreateOrEditPatient(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'VET' || role === 'RECEPTION';
}

export function canCreateSOAP(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'VET';
}

export function canUploadPhotos(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'VET' || role === 'TECH';
}

export function canManageAppointments(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'VET' || role === 'RECEPTION';
}

export function canManageInventory(role: UserRole): boolean {
  return role === 'ADMIN';
}

export function canAdmitOrDischargeHospital(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'VET';
}

export function canLogHospitalRonda(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'VET' || role === 'TECH';
}

export function canUsePOS(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'RECEPTION';
}

export function canCloseCash(role: UserRole): boolean {
  return role === 'ADMIN';
}

export function canGenerateQR(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'VET';
}

export function canManageAdmin(role: UserRole): boolean {
  return role === 'ADMIN';
}
