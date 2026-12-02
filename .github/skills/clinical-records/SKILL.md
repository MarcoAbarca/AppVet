---
name: clinical-records
description: Usar al cambiar fichas de pacientes, notas SOAP, exámenes, diagnósticos, recetas, fotos clínicas o historial de atención.
---

# Fichas clínicas

- Antes de cambiar el comportamiento de la ficha, revisa `client/src/types/index.ts`, `client/src/components/PatientsView.tsx`, `client/src/services/api.ts` y las rutas/esquema correspondientes del servidor.
- Conserva la estructura SOAP: subjetivo, hallazgos objetivos, evaluación y plan; separa las mediciones y sus unidades de las notas narrativas.
- Mantén intactos la identidad del paciente, la fecha de atención, el profesional responsable y los vínculos entre fichas y recetas.
- Trata las alergias y el peso como contexto clínico importante; no los omitas silenciosamente en ediciones, resúmenes o exportaciones.
- Distingue la información ausente, inválida e histórica; no presentes valores desconocidos como hallazgos normales.
- Mantén separados el historial preventivo y los registros de hospitalización de las consultas, salvo que el producto defina explícitamente un vínculo.
- No generes ni recomiendes diagnósticos, dosis o decisiones terapéuticas. No reescribas silenciosamente el contenido clínico registrado.
- Agrega pruebas específicas para persistencia, asociación entre ficha y paciente, y campos nuevos; usa únicamente datos ficticios.
