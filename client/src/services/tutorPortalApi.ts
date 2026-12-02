const BASE_URL = '/api/portal';
const TOKEN_KEY = 'vet_tutor_session';

export interface PortalTutor {
  id: number;
  name: string;
  email: string;
}

export interface PortalPatient {
  id: number;
  tutor_id: number;
  name: string;
  species: string;
  breed?: string;
  sex?: string;
  birth_date?: string;
  weight_kg: number;
  allergies?: string;
}

export interface PortalAppointment {
  id: number;
  patient_id: number;
  datetime: string;
  reason: string;
  status: string;
  patient_name?: string;
}

export interface PortalPatientDetail {
  patient: PortalPatient & { notes?: string };
  records: Array<{
    id: number;
    date: string;
    reason: string;
    assessment: string;
    plan: string;
    vet_name: string;
  }>;
  prescriptions: Array<{
    id: number;
    medication_name: string;
    dose: string;
    instructions?: string;
    created_at: string;
  }>;
  preventiveCare: Array<{
    id: number;
    type: string;
    name: string;
    performed_date: string;
    next_due_date?: string | null;
    due_status: string;
  }>;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  if (response.status === 401) {
    localStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent(new CustomEvent('vet:tutor-unauthorized'));
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'No se pudo completar la solicitud.');
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export const tutorPortalApi = {
  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  },
  setToken(token: string): void {
    localStorage.setItem(TOKEN_KEY, token);
  },
  clearToken(): void {
    localStorage.removeItem(TOKEN_KEY);
  },
  requestCode(email: string): Promise<{ message: string }> {
    return request('/auth/request-code', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },
  verifyCode(email: string, code: string): Promise<{ token: string; tutor: PortalTutor }> {
    return request('/auth/verify-code', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
  },
  getTutor(): Promise<PortalTutor> {
    return request('/me');
  },
  getPatients(): Promise<PortalPatient[]> {
    return request('/patients');
  },
  getPatient(id: number): Promise<PortalPatientDetail> {
    return request(`/patients/${id}`);
  },
  getAppointments(): Promise<PortalAppointment[]> {
    return request('/appointments');
  },
  requestAppointment(patient_id: number, datetime: string, reason: string): Promise<PortalAppointment> {
    return request('/appointments', {
      method: 'POST',
      body: JSON.stringify({ patient_id, datetime, reason }),
    });
  },
  logout(): Promise<void> {
    return request('/auth/session', { method: 'DELETE' });
  },
};
