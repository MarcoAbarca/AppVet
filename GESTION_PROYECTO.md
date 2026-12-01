# Gestión de Proyecto: [APP_NAME_PENDING] (Software de Control y Gestión Veterinaria)

> **Nombre del Proyecto:** Variable por determinar (`APP_NAME_PENDING`) hasta la entrega del MVP.  
> **Objetivo:** Construir una solución integral de gestión clínica veterinaria de alto rendimiento que sintetice las mejores fortalezas de los sistemas líderes del mercado (ACVet, Wirevet, OkVet, GVET, Provet Cloud y OpenVPM).

---

## 1. Benchmark & Fortalezas Clave Sintetizadas

| Módulo | Plataformas de Referencia | Ventaja Competitiva Implementada |
| :--- | :--- | :--- |
| **Atención Médica (Box)** | ACVet, OpenVPM | Registro SOAP ultrarrápido (<2 min), plantillas de diagnóstico, recetas automáticas con cálculo de dosis según peso y recetas retenidas con firma digital. |
| **Agenda y Pacientes** | Wirevet, ACVet | Multiagenda por profesional y box, recordatorios automáticos (WhatsApp/Email), detección de inasistencias y gestión del historial por tutor/mascota. |
| **Punto de Venta y Caja (POS)** | Wirevet, GVET | Cobro directo desde la consulta, flujo de caja diario (apertura/cierre/arqueo), desglose por medios de pago y compatibilidad con facturación. |
| **Hospitalización y Quirófano** | OkVet, Provet Cloud | Pizarra digital interactiva de pacientes ingresados, cronograma horario de administración de fármacos y monitoreo de signos vitales. |
| **Inventario y Farmacia** | GVET, OkVet | Descuento automático de insumos al registrar atenciones/cirugías, control estricto de lotes, alertas de vencimiento y stock mínimo. |
| **Portal del Tutor / Fidelización** | OkVet (OkPet) | Ficha resumen accesible para el dueño con historial de vacunas, próximas citas y alertas preventivas. |

---

## 2. Arquitectura de Ecosistema (PC Server + App Móvil)

```
       +-------------------------------------------------------------+
       |                     PC PRINCIPAL (Servidor Local)           |
       |  - Aplicación de Escritorio (Desktop)                       |
       |  - Servidor API Local (Node.js / SQLite o PostgreSQL local) |
       |  - Generador de QR de emparejamiento automático en LAN      |
       +------------------------------+------------------------------+
                                      |
                      Red Local Wi-Fi | (HTTP / WebSockets en LAN)
                                      |
       +------------------------------v------------------------------+
       |               APP MÓVIL (Android / Celular)                 |
       |  - Escaneo de QR para conexión instantánea con el PC        |
       |  - Cámara: Foto de lesiones, carnet y escaneo de códigos    |
       |  - Rondas de hospitalización a pie de jaula                 |
       |  - Sincronización en tiempo real vía WebSockets             |
       +-------------------------------------------------------------+
```

### Roles y Complementariedad:
- **PC (Estación Central / Recepción / Box):** Pantalla amplia para gestión de agenda global, redacción detallada de fichas SOAP, reportes financieros, control de stock maestro y emisión/impresión de recetas y boletas.
- **Celular (Asistente Clínico Operativo):**
  - **Cámara integrada:** Tomar fotos de pacientes, heridas o exámenes y asociarlas a la ficha clínica en un toque.
  - **Escaneo de códigos:** Lectura de códigos de barras en medicamentos e insumos para descuento directo de inventario.
  - **Ronda de Hospitalización:** Checklist móvil al pie de jaula para marcar dosis aplicadas y signos vitales en tiempo real.
  - **Firma digital del tutor:** El dueño puede firmar consentimientos informados directamente en la pantalla del celular.

### Stack Tecnológico Recomendado para Máxima Reutilización de Código:
- **Capa Base Compartida (Frontend):** React + TypeScript + Tailwind CSS (100% de la lógica y componentes reutilizables).
- **Desktop (PC):** Empaquetado nativo vía **Electron** (permite correr el servidor backend y la base de datos local embebida sin instalaciones complejas).
- **Móvil (Celular):** Empaquetado vía **Capacitor** (convierte la app web directamente en APK Android nativo con acceso total a cámara y Wi-Fi local).
- **Base de Datos & Backend Local:** **Node.js + SQLite / Prisma** (archivos de base de datos locales en tu PC, cero dependencia de servidores en la nube y privacidad total).

### Reglas de Diseño e Identidad:
- **Nombre desacoplado:** Variable centralizada (`APP_NAME = process.env.VITE_APP_NAME || "VetCore"`).
- **Identidad Visual:** Paleta "Verde Vet" clínica moderna (tonos esmeralda/forest `#059669`, `#047857`, `#10b981`, acentos menta y fondos neutros pulcros `#f8fafc`).
- **Arquitectura Desacoplada:** Separación estricta entre capa de datos/lógica de negocio y presentación.
- **Control de Memoria:** Prevención activa de fugas en suscripciones reactivas, timers de recordatorios y listeners de eventos.
- **Calidad de Código:** Cero errores y warnings de linter, compilación limpia en producción.

---

## 3. Roadmap de Fases (Plan MVP)

- [x] **Fase 0: Definición de Arquitectura, Setup y Configuración Base** ✅
  - [x] Stack inicializado: React 19 + TypeScript + Vite + Tailwind CSS v4 (cliente), Node.js + Express + SQLite (servidor).
  - [x] Configuración de marca centralizada con `APP_CONFIG` (nombre 100% desacoplado).
  - [x] TypeScript estricto, `oxlint` configurado (0 errores / 0 warnings).
  - [x] Paleta Verde Vet implementada en `index.css` (#059669, #047857, #10b981).

- [x] **Fase 1: Núcleo de Pacientes, Tutores y Ficha Médica (SOAP)** ✅
  - [x] CRUD completo de Tutores y Pacientes (especie, raza, peso, chip, alergias).
  - [x] Motor de Ficha Clínica SOAP (Subjetivo, Objetivo, Análisis, Plan).
  - [x] Calculadora automática de dosis basada en el peso del paciente.
  - [x] Generación de Recetas Médicas en PDF (con soporte para Receta Retenida).
  - [x] Galería de imágenes médicas adjuntas a la ficha (sincronizada con celular).

- [x] **Fase 2: Agenda Inteligente y Flujo de Atención** ✅
  - [x] Tablero Kanban de citas con 5 estados: Programada → En Espera → En Box → Completada → Cancelada.
  - [x] Filtro por fecha e interacción de un clic para transición de estados.
  - [x] Alta de citas con selección de paciente, médico y duración estimada.

- [x] **Fase 3: Inventario, Farmacia y Punto de Venta (POS)** ✅
  - [x] Catálogo con trazabilidad de lotes y fechas de vencimiento.
  - [x] Alertas de stock crítico (stock ≤ stock mínimo).
  - [x] Ajuste rápido de stock (+1/-1) desde la tabla de inventario.
  - [x] Terminal de venta POS con carrito, selección de tutor, 4 métodos de pago y descuento automático de stock.
  - [x] Control de Caja: apertura, ingresos, egresos y balance en tiempo real.

- [x] **Fase 4: Pizarra de Hospitalización y Signos Vitales** ✅
  - [x] Pizarra digital de pacientes internados con jaula/canil asignada.
  - [x] Registro horario de temperatura, frecuencia cardíaca y fármacos administrados.
  - [x] Alta médica de pacientes con confirmación.

- [x] **Fase 5: Ecosistema PC + Móvil (LAN)** ✅
  - [x] Backend escucha en 0.0.0.0 (accesible desde toda la red LAN).
  - [x] Vite `--host` expone el frontend en la red LAN.
  - [x] QR de emparejamiento dinámico generado con IP real de la máquina.
  - [x] Asistente Móvil con 3 modos: Cámara Clínica, Ronda de Hospitalización y Consulta de Fichas.
  - [x] Upload directo de fotos del celular a la ficha del paciente.
  - [x] WebSocket tiempo real: toasts de notificación en el PC al recibir eventos del móvil.

- [x] **Fase 6: Calidad, Build y Scripts de Arranque** ✅
  - [x] Lint: `oxlint` → 0 errores, 0 warnings.
  - [x] TypeScript: `tsc --noEmit` → 0 errores.
  - [x] Build de producción Vite → 100% limpio.
  - [x] Scripts de arranque: `START_HERE.bat`, `start-server.bat`, `start-client.bat`.

