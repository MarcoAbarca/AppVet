# Requisitos: AppVet Android híbrida

**Estado:** shell, módulos y persistencia offline integrados; APK debug API 37 compilada y firma verificada. Falta instalar y probar en un dispositivo Android real.

## Alcance del MVP

- Priorizar Android para teléfonos y tablets; iOS queda fuera.
- Mantener el ingreso rápido móvil actual como inicio/pestaña propia. Agregar navegación para los módulos móviles completos sin reemplazar ese acceso.
- Perfiles de la app clínica móvil: ADMIN, VET y TECH. RECEPTION queda fuera del MVP móvil. El portal de tutores sigue siendo independiente y responsive; TUTOR no entra a la app clínica.
- Funciones móviles: conexión QR a la clínica, búsqueda/consulta de pacientes, lectura de fichas clínicas, agenda, seguimiento preventivo, hospitalización y captura de fotos.
- Respetar los permisos y validaciones existentes por perfil. En particular, el móvil no debe ampliar permisos de escritura preventiva ni de ficha clínica.

## Conexión y uso online

- Vincular el teléfono con la PC/backend de la clínica mediante el QR temporal existente, en la misma red Wi-Fi/LAN.
- El APK debe usar la dirección LAN obtenida por QR/API; no depender de `localhost`, una IP fija ni el servidor de desarrollo Vite.
- Mantener el emparejamiento de un solo uso y con vencimiento; mostrar errores de conexión y permitir recuperarse si la red o el servidor no están disponibles.
- La conexión HTTP dentro de la LAN no se considera segura para producción. No exponer estos servicios a Internet ni publicar la app como parte de este alcance.

## Ingreso rápido y módulos

- Conservar el acceso rápido existente a cámara/fotos, rondas de hospitalización y lista de pacientes.
- Añadir navegación táctil hacia búsqueda de pacientes/fichas, agenda, preventiva y hospitalización, manteniendo las restricciones actuales del rol activo.
- Enviar fotos a la ficha correcta y hacer visible el estado de subida o pendiente.
- No guardar valores clínicos prefijados como si fueran mediciones o acciones reales. Temperatura, dosis, tratamiento y autor deben corresponder a datos confirmados por quien registra.
- No depender de hover ni de la pantalla de PC; diseñar los controles para uso táctil en teléfono y tablet.

## Comportamiento offline y sincronización

El modo offline sigue siendo requisito del MVP. El servidor de la clínica es la fuente de verdad; la app debe identificar qué datos son caché y mostrar cuándo se actualizaron por última vez.

Sin conexión, el MVP debe permitir:

- Consultar datos de pacientes y fichas que ya estén disponibles localmente.
- Consultar y registrar citas como operaciones pendientes de sincronización.
- Consultar y registrar seguimiento preventivo como operaciones pendientes, con permisos vigentes.
- Consultar pacientes hospitalizados y guardar rondas/controles como operaciones pendientes.
- Capturar fotos y dejarlas en cola para subir al reconectar.
- No crear nuevas notas clínicas SOAP offline.

Requisitos de sincronización:

- Persistir las operaciones pendientes ante cierre/reinicio de la app y no descartarlas silenciosamente.
- Asignar identificadores idempotentes a escrituras para evitar duplicados al reintentar.
- Mostrar estados comprensibles (pendiente, sincronizando, sincronizada o requiere atención), errores y opción de reintento.
- No sobrescribir cambios del servidor ni los datos pendientes del dispositivo ante conflictos. Conservar ambos y requerir revisión manual antes de resolverlos.
- Los snapshots se separan por usuario y rol, y el perfil móvil cacheado solo se recupera con un token no vencido. El vault usa AES-GCM con clave de Android Keystore; los respaldos Android están desactivados.
- Las operaciones pendientes se conservan cifradas hasta sincronizarse o resolverse manualmente; no se borran silenciosamente al cambiar de perfil. La política de limpieza/retención al revocar un dispositivo aún debe definirse y probarse.

## Criterios de aceptación

1. Instalar la APK debug generada en un teléfono Android real y validar el flujo; probar tablet si hay dispositivo disponible. No declarar terminadas las pruebas nativas hasta validarlas en dispositivo.
2. Vincular con el QR de la PC en la misma LAN; validar token válido, vencido, ya usado y errores de conectividad sin dejar al usuario bloqueado.
3. Confirmar que el ingreso rápido sigue disponible y que cada perfil solo ve/ejecuta acciones permitidas.
4. Probar, con datos de prueba, las búsquedas y consultas de ficha, agenda, preventiva, hospitalización y fotos en modo online.
5. Interrumpir la conexión y comprobar que las operaciones offline acordadas persisten tras reiniciar la app, muestran su estado y se sincronizan al reconectar.
6. Repetir reintentos para confirmar idempotencia; provocar un conflicto controlado y verificar que no hay sobrescritura silenciosa y que se solicita revisión manual.
7. Validar estados vacíos, carga, errores, permisos de cámara, controles táctiles y pantallas pequeñas sin recortes.
8. Documentar comandos de build, instalación, conexión QR, capacidades offline reales y bloqueos pendientes. No almacenar claves de firma ni publicar en tiendas.

## Decisiones fuera de alcance

- iOS.
- Acceso de tutores a la app clínica Android; el portal existente permanece separado.
- Acceso remoto por Internet y operación offline de creación de fichas SOAP.
- Publicación en tiendas, firma de producción y promesas de seguridad de nivel producción.

## Notas técnicas y límites

- Revisar antes de implementar Capacitor, launcher, API, WebSocket, permisos, almacenamiento local y emparejamiento; reutilizar los mecanismos existentes cuando sean adecuados.
- Mantener el launcher canónico `START_HERE.bat`; `start.bat` debe seguir delegando sin duplicar la lógica.
- No regenerar ni borrar la SQLite existente; usar migraciones aditivas si fueran necesarias.
- No añadir credenciales, eludir RBAC ni desactivar TLS globalmente.
- Usar datos de prueba para validar escrituras y conflictos; no probar mediante inserciones en fichas clínicas reales.
