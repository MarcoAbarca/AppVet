export interface Tutor {
  id: number;
  name: string;
  rut_or_dni?: string;
  phone: string;
  email?: string;
  address?: string;
  created_at: string;
}

export interface Patient {
  id: number;
  tutor_id: number;
  name: string;
  species: string;
  breed?: string;
  sex: string;
  birth_date?: string;
  chip_number?: string;
  weight_kg: number;
  allergies?: string;
  notes?: string;
  photo_url?: string;
  created_at: string;
  tutor_name?: string;
  tutor_phone?: string;
  tutor_email?: string;
  tutor_address?: string;
  tutor_rut?: string;
  records?: MedicalRecord[];
  prescriptions?: Prescription[];
  photos?: PatientPhoto[];
}

export interface MedicalRecord {
  id: number;
  patient_id: number;
  date: string;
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
  vet_name: string;
  created_at: string;
}

export type PreventiveCareType = 'VACUNA' | 'DESPARASITACION' | 'CONTROL' | 'OTRO';
export type PreventiveCareDueStatus = 'VENCIDO' | 'PROXIMO' | 'PENDIENTE' | 'SIN_FECHA' | 'FECHA_INVALIDA' | 'HISTORICO';

export interface PreventiveCareRecord {
  id: number;
  patient_id: number;
  type: PreventiveCareType;
  name: string;
  performed_date: string;
  next_due_date?: string | null;
  inventory_id?: number | null;
  inventory_name?: string | null;
  product_name?: string | null;
  batch_number?: string | null;
  vet_name: string;
  notes?: string;
  created_at: string;
  is_current: boolean;
  due_status: PreventiveCareDueStatus;
  sync_status?: 'pending' | 'needs_attention';
}

export interface Prescription {
  id: number;
  medical_record_id?: number;
  patient_id: number;
  medication_name: string;
  dose: string;
  frequency_hours: number;
  duration_days: number;
  instructions?: string;
  is_retained: number; // 0 or 1
  created_at: string;
}

export type AppointmentStatus = 'SOLICITADA' | 'PROGRAMADA' | 'EN_ESPERA' | 'EN_BOX' | 'COMPLETADA' | 'CANCELADA';

export interface Appointment {
  id: number;
  patient_id?: number;
  tutor_id?: number;
  datetime: string;
  duration_minutes: number;
  reason: string;
  vet_name: string;
  status: AppointmentStatus;
  notes?: string;
  created_at: string;
  patient_name?: string;
  patient_species?: string;
  tutor_name?: string;
  tutor_phone?: string;
  sync_status?: 'pending' | 'needs_attention';
}

export type InventoryCategory = 'MEDICAMENTO' | 'VACUNA' | 'INSUMO' | 'ALIMENTO' | 'SERVICIO';

export interface InventoryItem {
  id: number;
  name: string;
  category: InventoryCategory;
  sku_barcode?: string;
  stock: number;
  min_stock: number;
  unit: string;
  price: number;
  cost: number;
  batch_number?: string;
  expiry_date?: string;
  created_at: string;
}

export interface HospitalizationStay {
  id: number;
  patient_id: number;
  cage_number: string;
  reason: string;
  entry_date: string;
  exit_date?: string;
  status: 'ACTIVO' | 'ALTA' | 'FALLECIDO';
  notes?: string;
  patient_name?: string;
  patient_species?: string;
  patient_breed?: string;
  patient_weight?: number;
  tutor_name?: string;
  tutor_phone?: string;
  logs?: HospitalizationLog[];
}

export interface HospitalizationLog {
  id: number;
  stay_id: number;
  timestamp: string;
  temperature?: number | null;
  heart_rate?: number | null;
  medication_administered?: string;
  food_water_intake?: string;
  notes?: string;
  vet_or_tech_name?: string;
  sync_status?: 'pending' | 'needs_attention';
}

export interface PatientPhoto {
  id: number;
  patient_id: number;
  file_path: string;
  category: string;
  description?: string;
  created_at: string;
}

export interface CashMovement {
  id: number;
  type: 'APERTURA' | 'INGRESO_VENTA' | 'INGRESO_EXTRA' | 'EGRESO_GASTO' | 'CIERRE';
  amount: number;
  description?: string;
  payment_method: string;
  date: string;
}

export interface ManagementReport {
  from: string;
  to: string;
  sales: {
    count: number;
    total: number;
    byPaymentMethod: Array<{ payment_method: string; count: number; total: number }>;
    topItems: Array<{ item_name: string; quantity: number; total: number }>;
  };
  appointments: {
    total: number;
    byStatus: Array<{ status: string; count: number }>;
  };
  inventory: {
    lowStock: Array<Pick<InventoryItem, 'id' | 'name' | 'category' | 'stock' | 'min_stock' | 'unit' | 'expiry_date'>>;
    expiringSoon: Array<Pick<InventoryItem, 'id' | 'name' | 'category' | 'stock' | 'min_stock' | 'unit' | 'expiry_date'>>;
  };
  preventiveCare: {
    overdue: number;
    upcoming: number;
  };
}

export interface SystemInfo {
  appName: string;
  localIp: string;
  apiPort: number;
  clientPort: number;
  apiUrl: string;
  clientUrl: string;
  status: string;
  timestamp: string;
}

export type UserRole = 'ADMIN' | 'VET' | 'TECH' | 'RECEPTION';

export interface UserProfile {
  id: number;
  name: string;
  username: string;
  role: UserRole;
  active: number;
  created_at: string;
}

export interface PairedDevice {
  id: number;
  device_name: string;
  paired_at: string;
  last_seen_at: string;
  revoked: number;
}

export interface AuditLog {
  id: number;
  user_id?: number;
  user_name?: string;
  user_role?: string;
  action: string;
  entity?: string;
  entity_id?: string;
  details?: string;
  ip_address?: string;
  created_at: string;
}
