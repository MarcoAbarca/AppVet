---
name: architecture-guardian
description: Usar antes de cambios entre módulos o si una solicitud puede afectar los límites entre cliente, API, base de datos y Android.
---

# Guardián de arquitectura

- Lee primero `GESTION_PROYECTO.md` y `README.md`; inspecciona solo los módulos implicados en la solicitud.
- AppVet usa un cliente React/TypeScript/Vite, un servidor Express/Node, SQLite mediante `better-sqlite3`, WebSockets y un cliente Android con Capacitor.
- Mantén la interfaz en `client/src/components/`, la integración HTTP en `client/src/services/`, los contratos compartidos en `client/src/types/` y la lógica del servidor en módulos enfocados de `server/src/`.
- Sigue las importaciones y flujos existentes; revisa cliente y servidor al cambiar un contrato de API.
- Reutiliza los mecanismos existentes de permisos, conexión y acceso a datos; no crees mecanismos paralelos.
- El selector de perfiles no es autenticación individual. No declares que la app está lista para producción: el proyecto documenta que faltan autenticación individual y HTTPS/WSS.
- Evita reescrituras amplias, dependencias nuevas y cambios de formato no relacionados. Conserva los cambios locales y la SQLite local.
- Ejecuta primero las verificaciones específicas y luego `npm run lint` o `npm run build` si el límite afectado lo requiere.
