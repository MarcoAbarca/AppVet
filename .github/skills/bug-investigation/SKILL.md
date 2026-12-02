---
name: bug-investigation
description: Usar cuando una función se comporte de forma inesperada, falle una prueba o aún se desconozca la causa de un defecto en AppVet.
---

# Investigación de errores

- Reproduce el comportamiento informado y registra los pasos mínimos confiables antes de cambiar código.
- Lee `GESTION_PROYECTO.md`, revisa `git status` y conserva las modificaciones locales no relacionadas.
- Sigue el flujo afectado desde el componente hasta el servicio del cliente, la ruta Express, la operación de base de datos y el evento WebSocket, según corresponda.
- Compara el resultado esperado con el real, revisa las pruebas existentes e identifica la causa raíz en vez de ocultar el síntoma.
- Aplica la corrección segura más pequeña; no agregues valores predeterminados silenciosos ni capturas amplias que aparenten éxito.
- Agrega una prueba de regresión concreta que falle con el comportamiento reportado y verifique el resultado esperado.
- Ejecuta primero la prueba o verificación específica y luego el comando de lint/build pertinente.
- Informa brevemente la causa, el cambio, las verificaciones realizadas y cualquier incertidumbre pendiente.
