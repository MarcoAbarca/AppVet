# Benchmark de gestión veterinaria

Resumen de funciones anunciadas públicamente por proveedores. Es una referencia de producto, no una prueba independiente; la disponibilidad puede depender del país o plan.

| Proveedor | Funciones anunciadas relevantes | Fuente |
| --- | --- | --- |
| ACVet | Fichas, vacunas, recetas, agenda/reservas, recordatorios, hospitalización, inventario, ventas y métricas. | [ACVet](https://www.acvet.app/) |
| Wirevet | Facturación SII, reservas/pagos, app de tutores, hospitalización, cirugía, laboratorio, imagenología y multisucursal. | [Wirevet](https://www.wirevet.cl/) · [Hospitales](https://www.wirevet.cl/software-hospital-veterinario) · [App tutores](https://www.wirevet.cl/apps-tutores) |
| GVET | Agenda, sala de espera, ficha, ventas, recordatorios, app de tutores, telemedicina, IA y multisucursal. | [GVET](https://g.vet/es/) |
| OkVet | Historia clínica, agenda, notificaciones, ventas/inventario, hospitalización y app para clientes. | [OkVet](https://okvet.co/) |
| Provet | Presupuestos, pagos, comunicación, informes y asistencia clínica con IA. | [Provet](https://provet.com/) |

## Implicaciones para AppVet

- Priorizar el flujo completo de una clínica independiente: `reserva → atención → receta/presupuesto → cobro → seguimiento`.
- Medicina preventiva, agenda, inventario/POS, hospitalización y reportes ya tienen implementación local; sus límites vigentes están en [GESTION_PROYECTO.md](../GESTION_PROYECTO.md).
- Pendientes de producto: autenticación individual, comunicación/recordatorios, presupuesto conectado al POS e integración tributaria chilena. Evitar afirmar paridad con los proveedores sin validación funcional.
