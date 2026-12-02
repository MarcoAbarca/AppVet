# Benchmark de gestión veterinaria

Resumen de funciones anunciadas en las páginas oficiales consultadas el 2026-12-02. Es una referencia de producto, no una prueba independiente; la disponibilidad puede depender del país o plan.

| Proveedor | Funciones anunciadas relevantes | Fuente |
| --- | --- | --- |
| ACVet | Ficha clínica, agenda y reservas, registro de vacunas, recordatorios por WhatsApp y correo, hospitalización, inventario, ventas y métricas. | [ACVet](https://www.acvet.app/) |
| Wirevet | Ficha clínica, agenda, recordatorios por WhatsApp y facturación electrónica SII; sus páginas de hospital y tutores también describen hospitalización, cirugía, laboratorio, imagenología, multisucursal y app para tutores. | [Wirevet](https://www.wirevet.cl/) · [Hospitales](https://www.wirevet.cl/software-hospital-veterinario) · [App tutores](https://www.wirevet.cl/apps-tutores) |
| GVET | Agenda y sala de espera, historia clínica, ventas, caja e inventario, recordatorios por WhatsApp o correo, app de tutores, telemedicina, asistente de IA y facturación electrónica según país. | [GVET](https://g.vet/es/) |
| OkVet | Historias clínicas, gestión de clientes y mascotas, agenda, comunicación y notificaciones, ventas e inventario. | [OkVet](https://okvet.co/) |
| Provet | Sistema de gestión clínica, reservas en línea, pagos, mensajería, informes, planes de salud, hojas de tratamiento para hospitalizados y funciones de IA. | [Provet](https://provet.com/) |

## Implicaciones para AppVet

- Priorizar el flujo completo de una clínica independiente: `reserva → atención → receta/presupuesto → cobro → seguimiento`.
- Medicina preventiva, agenda, inventario/POS, hospitalización y reportes ya tienen implementación local; sus límites vigentes están en [GESTION_PROYECTO.md](../GESTION_PROYECTO.md).
- Pendientes de producto: autenticación individual, comunicación/recordatorios, presupuesto conectado al POS e integración tributaria chilena. Evitar afirmar paridad con los proveedores sin validación funcional.
