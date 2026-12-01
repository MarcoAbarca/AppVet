import type { 
  Tutor, Patient, MedicalRecord, Prescription, 
  Appointment, AppointmentStatus, InventoryItem, 
  HospitalizationStay, HospitalizationLog, CashMovement, 
  SystemInfo 
} from '../types';

const BASE_URL = '/api';

export const api = {
  // System Info & QR
  async getSystemInfo(): Promise<SystemInfo> {
    const res = await fetch(`${BASE_URL}/system/info`);
    if (!res.ok) throw new Error('Error al obtener información de red del sistema');
    return res.json();
  },

  // Tutors
  async getTutors(): Promise<Tutor[]> {
    const res = await fetch(`${BASE_URL}/tutors`);
    if (!res.ok) throw new Error('Error al cargar tutores');
    return res.json();
  },

  async createTutor(data: Partial<Tutor>): Promise<Tutor> {
    const res = await fetch(`${BASE_URL}/tutors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al crear tutor');
    }
    return res.json();
  },

  // Patients
  async getPatients(): Promise<Patient[]> {
    const res = await fetch(`${BASE_URL}/patients`);
    if (!res.ok) throw new Error('Error al cargar pacientes');
    return res.json();
  },

  async getPatient(id: number): Promise<Patient> {
    const res = await fetch(`${BASE_URL}/patients/${id}`);
    if (!res.ok) throw new Error('Error al cargar detalle del paciente');
    return res.json();
  },

  async createPatient(data: Partial<Patient>): Promise<Patient> {
    const res = await fetch(`${BASE_URL}/patients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al registrar paciente');
    }
    return res.json();
  },

  async updatePatient(id: number, data: Partial<Patient>): Promise<Patient> {
    const res = await fetch(`${BASE_URL}/patients/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al actualizar paciente');
    return res.json();
  },

  // Medical Record (SOAP)
  async createMedicalRecord(
    patientId: number, 
    data: {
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
      vet_name?: string;
      prescriptions?: Array<{
        medication_name: string;
        dose: string;
        frequency_hours: number;
        duration_days: number;
        instructions: string;
        is_retained: boolean;
      }>;
      inventory_deductions?: Array<{
        inventory_id: number;
        quantity: number;
      }>;
    }
  ): Promise<{ record: MedicalRecord; prescriptions: Prescription[] }> {
    const res = await fetch(`${BASE_URL}/patients/${patientId}/records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al guardar ficha clínica SOAP');
    }
    return res.json();
  },

  // Patient Photos (Mobile Upload)
  async uploadPatientPhoto(patientId: number, file: File, category = 'EVOLUCION', description = ''): Promise<void> {
    const formData = new FormData();
    formData.append('photo', file);
    formData.append('category', category);
    formData.append('description', description);

    const res = await fetch(`${BASE_URL}/patients/${patientId}/photos`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw new Error('Error al subir foto médica');
  },

  // Appointments
  async getAppointments(): Promise<Appointment[]> {
    const res = await fetch(`${BASE_URL}/appointments`);
    if (!res.ok) throw new Error('Error al cargar agenda de citas');
    return res.json();
  },

  async createAppointment(data: Partial<Appointment>): Promise<Appointment> {
    const res = await fetch(`${BASE_URL}/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al agendar cita');
    }
    return res.json();
  },

  async updateAppointmentStatus(id: number, status: AppointmentStatus): Promise<Appointment> {
    const res = await fetch(`${BASE_URL}/appointments/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error('Error al actualizar estado de la cita');
    return res.json();
  },

  // Inventory
  async getInventory(): Promise<InventoryItem[]> {
    const res = await fetch(`${BASE_URL}/inventory`);
    if (!res.ok) throw new Error('Error al cargar inventario');
    return res.json();
  },

  async createInventoryItem(data: Partial<InventoryItem>): Promise<InventoryItem> {
    const res = await fetch(`${BASE_URL}/inventory`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al crear ítem de inventario');
    return res.json();
  },

  async updateStock(id: number, delta?: number, newStock?: number): Promise<InventoryItem> {
    const res = await fetch(`${BASE_URL}/inventory/${id}/stock`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delta, new_stock: newStock }),
    });
    if (!res.ok) throw new Error('Error al actualizar stock');
    return res.json();
  },

  // Hospitalization
  async getHospitalization(): Promise<HospitalizationStay[]> {
    const res = await fetch(`${BASE_URL}/hospitalization`);
    if (!res.ok) throw new Error('Error al cargar pacientes internados');
    return res.json();
  },

  async createHospitalizationStay(data: { patient_id: number; cage_number: string; reason: string; notes?: string }): Promise<HospitalizationStay> {
    const res = await fetch(`${BASE_URL}/hospitalization`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al ingresar paciente a hospitalización');
    return res.json();
  },

  async addHospitalizationLog(stayId: number, data: Partial<HospitalizationLog>): Promise<HospitalizationLog> {
    const res = await fetch(`${BASE_URL}/hospitalization/${stayId}/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al registrar signos vitales/medicamento');
    return res.json();
  },

  async dischargePatient(stayId: number): Promise<void> {
    const res = await fetch(`${BASE_URL}/hospitalization/${stayId}/discharge`, {
      method: 'PATCH',
    });
    if (!res.ok) throw new Error('Error al dar de alta al paciente');
  },

  // POS Sales & Cash
  async getCashStatus(): Promise<{ balance: number; total_in: number; total_out: number; movements: CashMovement[] }> {
    const res = await fetch(`${BASE_URL}/cash/status`);
    if (!res.ok) throw new Error('Error al cargar estado de caja');
    return res.json();
  },

  async processSale(data: {
    tutor_id?: number;
    items: Array<{ inventory_id?: number; item_name: string; quantity: number; unit_price: number }>;
    payment_method: string;
  }): Promise<{ saleId: number; total: number }> {
    const res = await fetch(`${BASE_URL}/sales`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al procesar venta');
    }
    return res.json();
  },

  async addCashMovement(data: { type: string; amount: number; description?: string; payment_method?: string }): Promise<CashMovement> {
    const res = await fetch(`${BASE_URL}/cash/movements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al registrar movimiento de caja');
    return res.json();
  }
};
