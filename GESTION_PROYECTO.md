# Gestión del proyecto AppVet

Documento de estado y decisiones vigentes. Para instalación y uso diario, consulta el [README](./README.md); para el detalle cronológico de cambios, consulta el [Historial de cambios](./HISTORIAL_CAMBIOS.md). Este archivo evita duplicar instrucciones y prompts extensos: actualizar solo el estado afectado y no pegar logs completos.

## Estado actual

| Área | Estado | Límites importantes |
| --- | --- | --- |
| Clínica PC | Pacientes/tutores, ficha SOAP, agenda, hospitalización, inventario, POS/caja y permisos están implementados en el código existente. | Selector de perfiles no equivale a autenticación individual. |
| Medicina preventiva | Implementada: historial, tipo, producto/lote opcional, próxima fecha, alertas y reprogramación. | No descuenta inventario ni prescribe dosis. |
| Reportes | Implementados: resumen administrativo de ventas, citas, inventario y seguimiento preventivo. | Endpoint restringido a ADMIN. |
| Portal de tutores | Acceso por código de un solo uso, sesiones revocables, datos limitados a las mascotas del tutor y solicitudes de cita. | SMTP real pendiente; la clínica debe confirmar las solicitudes. La vista previa local usa datos ficticios. |
| Android/LAN | Shell móvil, módulos y persistencia offline integrados; APK debug API 37 compilada y firma verificada. | Falta instalar/probar en teléfono. No declarar offline, QR ni cámara validados en dispositivo. |
| Producción | No está listo para Internet ni para datos clínicos reales. | Falta autenticación individual y HTTPS/WSS; Android permite HTTP en la LAN actual. |

## Mapa rápido de código

| Módulo | Puntos de entrada |
| --- | --- |
| Ficha y pacientes | `client/src/components/PatientsView.tsx`, `client/src/services/api.ts`, `server/src/index.js` |
| Preventiva | `client/src/components/PreventiveCareSection.tsx`, `server/src/preventiveCare.js`, `server/test/preventiveCare.test.js` |
| Reportes | `client/src/components/ReportsView.tsx`, `server/src/reports.js`, `server/test/reports.test.js` |
| Portal de tutores | `client/src/components/TutorPortalView.tsx`, `client/src/services/tutorPortalApi.ts`, `server/src/tutorPortal.js`, `server/src/tutorEmail.js`, `server/test/tutorPortal.test.js` |
| Android/QR | `client/capacitor.config.ts`, `client/src/components/MobileConnectionSetup.tsx`, `client/src/utils/serverConnection.ts`, `client/android/` |
| Skills para agentes | `.github/skills/<nombre>/SKILL.md` (dominio veterinario, arquitectura, datos, ficha clínica, UX, bugs, refactorización, seguridad, QA y documentación) |

## Trabajo reciente

- **Portal:** el botón “Entrar a vista previa” se muestra solo en desarrollo desde `localhost`; usa datos ficticios y no consulta ni modifica la base. En esta copia local, `server/.env` habilita opcionalmente códigos OTP por consola, limitados a solicitudes loopback. `server/.env` está ignorado por Git; la plantilla compartible es `server/.env.example`.
- **Android:** se agregó navegación responsive para inicio rápido, pacientes/fichas, agenda, preventiva y hospitalización. Los datos offline se guardan cifrados en Android Keystore/AES-GCM y separados por usuario/rol; citas, preventiva, rondas y fotos usan cola idempotente. SOAP no se encola offline.
- **Android:** `npm.cmd run cap:sync --prefix client` y `gradlew assembleDebug` pasan. APK debug local en `client/android/app/build/outputs/apk/debug/app-debug.apk` (28.7 MB, paquete `cl.appvet.mobile`, target API 37); `aapt` y `apksigner` verificaron metadatos y firma. El parser móvil ahora acepta los tokens QR de 48 hexadecimales emitidos por el servidor. ADB aún no detecta un teléfono, así que el flujo QR y otras funciones nativas siguen pendientes de prueba.
- **Requisitos Android móvil:** MVP para ADMIN/VET/TECH; RECEPTION fuera y tutores en portal separado. Los conflictos no se resuelven ni sobrescriben automáticamente. Alcance completo en `docs/goals/android-hibrido.md`.
- **Seguimiento preventivo y UX MVP:** el cliente conserva los mensajes HTTP, separa errores de carga/guardado y permite reintentar la carga. Los campos numéricos permiten borrar y editar sin reinsertar `0` durante la escritura; la barra principal se adapta a pantallas estrechas.
- **Documentación:** README contiene los pasos de ejecución y límites de seguridad; esta gestión conserva estado, decisiones y pendientes.

## Verificación más reciente

- `npm.cmd --prefix client run lint`: pasa.
- `npm.cmd --prefix client run build`: pasa TypeScript y Vite; Vite mantiene una advertencia de bundle principal mayor a 500 kB.
- `npm.cmd --prefix server test`: 12 pruebas pasan.
- `npm.cmd --prefix client run cap:sync`: copia assets y sincroniza Capacitor correctamente.
- `client/android/gradlew.bat assembleDebug`: pasa con Android SDK API 37.
- `aapt dump badging`: confirma `cl.appvet.mobile`, SDK mínimo 26 y target 37.
- `apksigner verify --verbose --print-certs`: firma debug válida (esquema v2).
- Tras reiniciar el backend local, `GET /api/patients/1/preventive-care` devuelve HTTP 401 sin credenciales (ruta registrada y protegida, en vez del 404 de la versión antigua). No se creó ningún registro clínico durante la validación.

## Prioridades

1. **MVP Android:** instalar la APK debug en un teléfono conectado a la LAN y validar QR, roles, offline, sincronización, cámara y persistencia tras reinicio con datos sintéticos. Definir limpieza/retención de datos locales al revocar un dispositivo.
2. **Portal real:** configurar SMTP fuera del repositorio y probar envío con cuentas/datos de prueba. Mantener la vista previa sin conexión a registros reales.
3. **Seguridad antes de compartir:** autenticación individual, HTTPS/WSS, revisión de permisos, datos, respaldos y archivos publicados.
4. **Experiencia móvil:** validar adaptación en teléfono/tablet y corregir hallazgos visuales o de dispositivo; no afirmar disponibilidad offline hasta probarla en Android.
5. **Backlog de producto:** presupuestos conectados al POS, integración tributaria chilena y mejoras hospitalarias. Priorizar el flujo `reserva → atención → receta/presupuesto → cobro → seguimiento`; referencias en el [benchmark veterinario](./docs/benchmark-veterinaria.md).

## Decisiones y límites

- Preservar todos los cambios locales existentes. Antes de editar, revisar `git status`; no usar reset, checkout destructivo ni regenerar la SQLite local.
- No guardar secretos en Git. `server/.env` es configuración local ignorada; usar `server/.env.example` como plantilla.
- La vista previa del portal es solo demostrativa. El acceso a datos reales debe seguir usando autenticación; no agregar botones de bypass ni usar la vista previa para operaciones.
- El portal real envía códigos por SMTP; si no hay SMTP, el modo de desarrollo opcional imprime el código solo en la consola y debe permanecer fuera de producción.
- La conexión móvil actual usa HTTP dentro de la LAN. No abrir túneles ni publicar la app como parte de las tareas locales.
- La comparación competitiva fue una revisión de funciones publicadas por proveedores, no una prueba independiente ni una afirmación de paridad funcional.

## Guía breve para agentes

1. Leer primero este estado y el README; después abrir solo los archivos del módulo solicitado.
2. Confirmar las rutas, permisos y pruebas existentes antes de duplicar mecanismos.
3. Mantener las modificaciones acotadas; actualizar el estado aquí y agregar al [historial](./HISTORIAL_CAMBIOS.md) una entrada breve con qué cambió, qué pruebas corrieron y qué sigue pendiente.
4. No copiar prompts completos, logs ni el historial entero a este archivo.
