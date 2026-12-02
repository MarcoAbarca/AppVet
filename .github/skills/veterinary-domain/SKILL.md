---
name: veterinary-domain
description: Usar al implementar o revisar flujos veterinarios, datos de pacientes y tutores, citas, tratamientos o conceptos clínicos.
---

# Dominio veterinario

- Lee `GESTION_PROYECTO.md` y los tipos relevantes antes de modificar un flujo.
- Distingue al tutor (persona responsable) del paciente (animal); un tutor puede tener varios pacientes.
- Trata las citas, fichas clínicas, recetas, eventos preventivos y hospitalizaciones como conceptos diferentes, cada uno con su propio ciclo de vida.
- Reutiliza los campos existentes de paciente, tutor, cita y ficha en vez de crear fuentes de datos superpuestas.
- Conserva el contexto clínico, como fechas, unidades, alergias y profesional responsable. Haz claras las unidades y validaciones en la interfaz.
- No inventes diagnósticos, tratamientos, dosis ni afirmaciones de eficacia. Las decisiones clínicas corresponden a profesionales veterinarios calificados.
- Antes de cambiar el significado de un campo, revisa su uso en el cliente, la API, la base de datos y los reportes.
- Usa datos de prueba verosímiles pero ficticios; no copies registros reales de tutores o pacientes en pruebas o documentación.
