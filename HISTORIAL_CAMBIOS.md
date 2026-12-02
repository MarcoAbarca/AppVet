# Historial de cambios y avances

Registro cronológico para que futuros agentes entiendan qué se modificó, dónde y con qué validación. Complementa [GESTION_PROYECTO.md](./GESTION_PROYECTO.md): ese archivo contiene el estado vigente; este conserva hitos anteriores.

## Cómo usar este historial

- No reemplaza `git log`, `git diff` ni los commits. Al consultarlo, confirmar el estado real con `git status`.
- Los hitos previos no tienen fecha verificable en el contexto disponible; se conserva su orden conocido y se marca la fecha como no registrada.
- Registrar cambios importantes con objetivo, archivos/áreas, verificaciones y pendientes. No incluir logs completos, secretos ni datos clínicos.

## Hitos

### Fecha no registrada — Skills para agentes

- Se agregaron diez skills de dominio y trabajo para AppVet: `veterinary-domain`, `architecture-guardian`, `database-integrity`, `clinical-records`, `ui-ux-review`, `bug-investigation`, `code-refactoring`, `security-audit`, `testing-qa` y `documentation`.
- Archivos: `.github/skills/<skill>/SKILL.md`; índice en `GESTION_PROYECTO.md`.
- Verificación registrada en el trabajo: diez archivos con estructura y frontmatter válidos.

### Fecha no registrada — Seguimiento preventivo, campos numéricos y navegación

- Se hicieron visibles los errores HTTP de seguimiento preventivo, se separaron los estados de carga y guardado y se añadió reintento de carga.
- Se corrigió la edición de controles numéricos para permitir borrar el valor sin que reaparezca un cero durante la escritura; se conserva el default al guardar o salir vacío.
- Se reajustó la barra superior para anchos estrechos, con navegación compacta y controles accesibles.
- Archivos principales: `client/src/services/api.ts`, `client/src/components/PreventiveCareSection.tsx`, `client/src/utils/numericInput.ts`, `client/src/components/PatientsView.tsx`, `client/src/components/InventoryView.tsx`, `client/src/components/HospitalizationView.tsx`, `client/src/components/POSView.tsx` y `client/src/components/Navbar.tsx`.
- Validación registrada: build y lint del cliente, pruebas existentes del servidor y revisión visual en 1440, 1024, 768 y 390 px.
- Hallazgo operativo: se detectó un backend local antiguo que devolvía 404 para la ruta preventiva existente en el código actual. Tras reiniciarlo, la ruta respondió 401 sin credenciales, como corresponde. No registrar esto como prueba autenticada del flujo clínico.

### Fecha no registrada — Requisitos y arquitectura móvil

- Se acordó Android primero; perfiles ADMIN/VET/TECH; RECEPTION fuera del MVP móvil y tutores en su portal independiente.
- Se conserva el ingreso rápido y se agrega navegación a pacientes/fichas, agenda, preventiva y hospitalización.
- Offline: consultar información descargada y encolar citas, preventiva, rondas y fotos; no crear fichas SOAP offline. La sincronización debe ser idempotente y los conflictos requieren revisión manual, sin sobrescritura silenciosa.
- Requisitos y criterios: `docs/goals/android-hibrido.md`; resumen vigente: `GESTION_PROYECTO.md`.

### Fecha no registrada — Shell Android y sincronización offline

- Se integró shell móvil con navegación adaptable a teléfono/tablet, estado de conexión y cola: `client/src/components/MobileAppShell.tsx`.
- Se agregaron vistas móviles para preventiva y configuración de conexión; se integraron en `client/src/App.tsx`.
- Se adaptaron el ingreso rápido, agenda, hospitalización, pacientes/fichas y preventiva; se eliminaron mediciones y acciones clínicas prefijadas: `MobileAssistantView.tsx`, `AppointmentsView.tsx`, `HospitalizationView.tsx`, `PatientsView.tsx`, `PreventiveCareSection.tsx` y `MobileConnectionSetup.tsx`. `client/index.html` configura idioma, título y safe areas.
- Se implementó persistencia cifrada AES-GCM con Android Keystore para snapshots, cola y fotos: `client/src/services/mobileOffline.ts`, `client/src/services/mobileSync.ts` y `client/android/app/src/main/java/cl/appvet/mobile/OfflineVaultPlugin.java`.
- Se desactivaron los respaldos Android y se registró el plugin nativo: `client/android/app/src/main/AndroidManifest.xml`, `client/android/app/src/main/java/cl/appvet/mobile/MainActivity.java`.
- API y servidor: cache delimitada por usuario/rol, cola offline, IDs idempotentes, validaciones y migraciones aditivas en `client/src/services/api.ts`, `server/src/mobileSync.js`, `server/src/db.js` y `server/src/index.js`; pruebas en `server/test/mobileSync.test.js`.
- Se quitaron valores clínicos prefijados de formularios móviles para no registrar observaciones no confirmadas.
- Validación posterior: build y lint del cliente, 12 pruebas del servidor y `cap:sync` pasan. La compilación no sustituye pruebas de cámara, QR, roles ni desconexión en un teléfono.

### 2026-12-02 — SDK Android y APK debug

- Con autorización del usuario se instaló Android SDK API 37 y se configuró `ANDROID_HOME` para futuras compilaciones.
- `npm.cmd --prefix client run cap:sync` y `client/android/gradlew.bat assembleDebug` finalizaron correctamente.
- Artefacto local: `client/android/app/build/outputs/apk/debug/app-debug.apk`; paquete `cl.appvet.mobile`, mínimo API 26, target API 37, tamaño 28.4 MB.
- `aapt dump badging` confirmó metadatos y `apksigner verify` confirmó firma debug válida (esquema v2). SHA-256: `25DE80CCDF7D7D4A5FD4B421F78AFF5CF0F39E48B17A927DF29C5EE7FA5AA75F`.
- No se detectó teléfono con `adb devices`; la APK se generó, pero todavía no se instaló ni se probó en un dispositivo. La clave debug es solo para pruebas, no para publicar.

### 2026-12-02 — Corrección del formato del token QR

- Causa raíz del error “El QR no contiene un token de vinculación válido”: el servidor genera 24 bytes (48 caracteres hexadecimales), mientras el parser Android exigía 64.
- `client/src/utils/serverConnection.ts` ahora acepta tokens hexadecimales de 48 o 64 caracteres; no se modificó el servidor ni se cambió su flujo de tokens de un solo uso.
- Pasaron lint, build web, `cap:sync` y `assembleDebug`; el APK del apartado anterior fue regenerado. Falta instalar esta versión y probar con un QR nuevo, dentro de sus cinco minutos de vigencia.
- El APK actualizado pesa 28.7 MB y `apksigner verify` confirma firma válida (esquema v2). SHA-256 actual: `723BFD536460D293DE111F9AB09F1F6C4042A7D7733E3B4611AEAE561499E21C`.
- Aunque el usuario conectó el teléfono, `adb devices` desde este entorno no lo muestra todavía; no se pudo instalar ni observar el flujo directamente.

### 2026-12-02 — Modelo de despliegue PC/nube en evaluación

- El usuario está considerando comprar un dominio y alojar API/datos en la nube para que el PC deje de ser el servidor.
- El dominio sería la entrada a la web; PC y Android funcionarían como clientes. La base no debe exponerse ni recibir conexiones directas desde los clientes: el acceso debe pasar por una API segura.
- Es una alternativa por evaluar, no una decisión aprobada ni un cambio implementado. Antes de comprar, desplegar o empaquetar, comparar servidor local y nube, y definir clínica única o multi-clínica, autenticación, TLS, respaldos, disponibilidad sin Internet y conexión con Android.

### 2026-12-02 — Revisión de documentación

- README ahora indica instalar dependencias antes de ejecutar el lanzador; la lectura de los scripts confirma que `START_HERE.bat` contiene el inicio de ambos servicios y que `start.bat` lo delega.
- Se corrigió la frase de la APK: ADB no detectó un teléfono durante la última validación; no se afirma que el usuario no lo haya conectado.
- Se revisó el benchmark contra las páginas oficiales enlazadas y se limitó la tabla a funciones que esas páginas anuncian. No es una prueba independiente.
- Se comprobaron los enlaces Markdown internos de los 16 archivos de documentación; todos resuelven. La APK local conserva el SHA-256 registrado arriba.

### 2026-12-02 — Propuesta para el sitio público y el portal de tutores

- El usuario propone evaluar un sitio bajo el dominio para información, descarga del instalador y acceso al portal de tutores.
- Es una propuesta, no una arquitectura aprobada. Para acceso remoto, el portal requeriría una API accesible por HTTPS; no debe depender de exponer la base ni el PC local a Internet.

### 2026-12-02 — Alcance propuesto del portal de tutores

- Se documentó una propuesta de piloto enfocada en consulta simple, registros disponibles, solicitudes de hora claras y avisos opcionales; funciones como compartir con terceros, chat y reserva automática quedan para validar.
- Se registraron límites de la revisión de foros: muestra anecdótica, mayoritariamente en inglés, y lectura directa de Reddit bloqueada en este entorno.
- Al contrastar la propuesta con el código se observó que la API de detalle devuelve campos que la pantalla no muestra (incluye notas del paciente y campos subjetivos/objetivos). Reducir la respuesta a los campos autorizados antes de publicar el portal.
- Documento: `docs/goals/portal-tutores.md`. No se implementaron cambios funcionales en esta tarea.

### 2026-12-02 — Minimización de datos del portal de tutores

- Se restringieron las respuestas de mascotas, detalle clínico y citas a los campos utilizados en la interfaz; se excluyeron notas internas y campos clínicos/administrativos no mostrados.
- Se alinearon los tipos del cliente y se añadieron pruebas para verificar que campos adicionales no se filtren en las proyecciones de respuesta.

## Referencia Git al crear este registro

- El historial visible tenía el commit `aa31f2f` (`first commit`, 2026-12-01).
- Los hitos anteriores describen trabajo registrado en sesiones y estado local; no implican que exista un commit individual para cada uno. Confirmar siempre commits y cambios pendientes con Git.
