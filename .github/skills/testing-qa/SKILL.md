---
name: testing-qa
description: Usar al agregar o cambiar pruebas, validar una corrección o comprobar regresiones en AppVet.
---

# Pruebas y QA

- Antes de agregar un patrón de prueba nuevo, inspecciona las pruebas y scripts existentes. Las pruebas del servidor usan `node:test` y `assert` de Node.
- Ubica las pruebas de regresión del servidor en `server/test/`; usa datos aislados o en memoria, no la base clínica local.
- Cubre resultados visibles y límites importantes, como entradas inválidas, relaciones ausentes, permisos denegados y datos vacíos cuando corresponda.
- Mantén los datos de prueba ficticios y deterministas; evita servicios externos, credenciales reales y dependencias de red.
- Ejecuta primero la prueba específica. `npm run lint` ejecuta Oxlint del cliente y las pruebas del servidor; `npm run build` verifica y compila el cliente.
- Para cambios de interfaz, verifica estados de carga, vacío, error y éxito, además del caso normal.
- No cambies el comportamiento esperado solo para hacer pasar una prueba; investiga si el error está en la prueba o en la implementación.
- Indica exactamente qué comandos ejecutaste y distingue las verificaciones aprobadas de las no realizadas.
