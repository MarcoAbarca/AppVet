---
name: code-refactoring
description: Usar al simplificar o reestructurar código de AppVet conservando el comportamiento y las interfaces existentes.
---

# Refactorización de código

- Antes de reestructurar, establece el comportamiento actual y las interfaces públicas; inspecciona los llamadores y pruebas relevantes.
- Limita el cambio al módulo solicitado y conserva las respuestas de API, semántica de datos, permisos y comportamiento visible.
- Prefiere los helpers y patrones existentes; extrae lógica compartida solo si elimina duplicación real sin dificultar el flujo.
- Mantén explícitos los tipos TypeScript y la validación de entradas del servidor; evita conversiones inseguras y fallbacks implícitos.
- No combines la refactorización con funciones no relacionadas, cambios de esquema, actualizaciones de dependencias ni reformateos amplios.
- Agrega pruebas solo para proteger comportamiento afectado; no cambies pruebas únicamente para adaptarlas a una implementación nueva.
- Ejecuta las pruebas relevantes y `npm run build` o `npm run lint` para el código afectado.
- Resume el comportamiento conservado y las verificaciones; señala aparte cualquier cambio intencional de comportamiento.
