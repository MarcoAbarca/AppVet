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

export type AppointmentStatus = 'PROGRAMADA' | 'EN_ESPERA' | 'EN_BOX' | 'COMPLETADA' | 'CANCELADA';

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
  temperature?: number;
  heart_rate?: number;
  medication_administered?: string;
  food_water_intake?: string;
  notes?: string;
  vet_or_tech_name?: string;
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
