---
name: database-integrity
description: Usar al cambiar esquemas SQLite, consultas, migraciones, relaciones, transacciones o flujos de datos persistidos.
---

# Integridad de datos

- Antes de cambiar tablas, revisa la inicialización del esquema en `server/src/db.js` y los inicializadores específicos de cada módulo.
- Sigue cada campo persistido por su ruta de API y tipo del cliente; conserva las respuestas existentes salvo que la tarea requiera un cambio coordinado.
- Mantén las claves foráneas y el ciclo de vida de tutores, pacientes, fichas clínicas, citas, recetas, inventario y registros relacionados.
- Usa consultas parametrizadas de `better-sqlite3`. Agrupa escrituras relacionadas en una transacción cuando completarlas parcialmente genere inconsistencias.
- Valida las entradas en el servidor; la validación del cliente no garantiza integridad de datos.
- Haz que los cambios de esquema sean compatibles con bases existentes. Nunca borres, regeneres ni uses `server/data/vet_database.sqlite` real en pruebas.
- Prefiere pruebas SQLite aisladas en memoria, como `server/test/preventiveCare.test.js`; cubre relaciones y referencias inválidas cuando corresponda.
- Considera los valores nulos heredados y los registros existentes al agregar restricciones o cambiar consultas.
