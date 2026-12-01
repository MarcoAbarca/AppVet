// Configuración centralizada de marca y parámetros clínicos
// El nombre de la aplicación es 100% dinámico y parametrizable

export interface AppConfig {
  appName: string;
  shortTagline: string;
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicEmail: string;
  defaultVetName: string;
  defaultVetRegistration: string;
  currencySymbol: string;
  currencyCode: string;
}

export const APP_CONFIG: AppConfig = {
  // Variable parametrizada: se lee de import.meta.env o fallback
  appName: (import.meta.env.VITE_APP_NAME as string) || "VetCore",
  shortTagline: "Sistema de Control y Gestión Veterinaria",
  clinicName: "Centro Veterinario Integral",
  clinicAddress: "Av. Principal 1234, Box 1",
  clinicPhone: "+56 9 8765 4321",
  clinicEmail: "contacto@clinicavet.com",
  defaultVetName: "Dr. Médico Veterinario",
  defaultVetRegistration: "Reg. Colmevet 4512",
  currencySymbol: "$",
  currencyCode: "CLP",
};
