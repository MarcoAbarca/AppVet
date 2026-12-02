# AppVet

Aplicación veterinaria en desarrollo: cliente React/Vite, API Express, SQLite y WebSocket. El uso actual está pensado para una clínica en red local; no es un despliegue público.

## Inicio rápido en Windows

1. Instala Node.js y npm.
2. Desde la raíz del repositorio, instala las dependencias:

   ```powershell
   npm.cmd ci --prefix server
   npm.cmd ci --prefix client
   ```

3. Ejecuta `START_HERE.bat` desde la raíz. `start.bat` es un acceso alternativo que lo invoca.
4. Abre <http://localhost:5173>.

El lanzador abre el backend en `4000` y el frontend en `5173`. Después de instalar las dependencias, también puedes iniciarlos manualmente en terminales separadas:

```powershell
npm.cmd run server
npm.cmd run client
```

Si PowerShell bloquea `npm.ps1`, usa `npm.cmd`.

## Portal de tutores

- Dirección local: <http://localhost:5173/?mode=tutor>.
- **Entrar a vista previa** muestra información ficticia y simula solicitudes; no lee ni modifica la base clínica. Solo aparece en desarrollo desde `localhost`.
- Para autenticación real, configura SMTP en `server/.env` (`SMTP_HOST`, `SMTP_PORT`, `TUTOR_EMAIL_FROM`; `SMTP_USER` y `SMTP_PASSWORD` se configuran juntos si aplica). El correo debe corresponder a un tutor registrado; las reservas quedan pendientes de confirmación por la clínica.
- En esta copia de trabajo, `server/.env` habilita un modo local opcional que muestra el código de acceso en la consola del backend. Es un archivo ignorado por Git; no copies credenciales ni habilites ese modo en producción. La plantilla está en `server/.env.example`.

## Android

La app conserva el ingreso rápido y agrega navegación a pacientes/fichas, agenda, preventiva y hospitalización. El trabajo offline está integrado en el código: snapshots, cola de operaciones y fotos se cifran con AES-GCM y Android Keystore; las escrituras tienen IDs idempotentes. SOAP no se guarda offline y los cambios pendientes deben revisarse cuando el servidor los rechaza.

**APK debug generada:** `client/android/app/build/outputs/apk/debug/app-debug.apk` (paquete `cl.appvet.mobile`, target API 37). Está firmada con la clave debug de Android; sirve para pruebas, no para publicar. La firma y los metadatos se verificaron, pero `adb devices` no detectó un dispositivo durante la última validación; por eso esta versión no se ha instalado ni probado en un teléfono. Validar QR, roles, offline y cámara con datos sintéticos.

Con Android SDK API 37 y Java compatibles instalados:

```powershell
npm.cmd run cap:sync --prefix client
Push-Location .\client\android
.\gradlew.bat assembleDebug
Pop-Location
```

La APK de depuración se genera en `client/android/app/build/outputs/apk/debug/app-debug.apk`. La conexión LAN actual permite HTTP: úsala solo en una red confiable; no expongas el backend a Internet ni uses datos clínicos reales.

## Verificación

```powershell
npm.cmd run lint
npm.cmd run build
```

El lint del repositorio ejecuta Oxlint y las pruebas del servidor.

## Seguridad y documentación

El selector actual de perfiles no autentica individualmente a las personas. RBAC no sustituye autenticación: no expongas esta aplicación ni sus registros reales en Internet. Antes de un uso público hacen falta autenticación individual, HTTPS/WSS, despliegue seguro y una revisión de datos/respaldos.

- [Gestión del proyecto y próximos pasos](./GESTION_PROYECTO.md)
- [Guía del cliente](./client/README.md)
