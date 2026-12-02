# Alcance del portal de tutores

**Estado:** propuesta de producto para un piloto; debe validarse con los primeros usuarios antes de ampliar funciones. No implica que el portal esté listo para producción.

## Objetivo

Que el tutor encuentre información útil de sus mascotas y gestione solicitudes sencillas sin instalar otra aplicación ni recibir comunicaciones innecesarias. El portal muestra información registrada por la clínica; no reemplaza la atención veterinaria ni permite modificar fichas clínicas.

## Estado actual en AppVet

- El tutor solicita acceso con el correo asociado a su ficha y un código de seis dígitos, de un solo uso, que vence en diez minutos. Las sesiones pueden revocarse y el servidor limita solicitudes/reintentos.
- El servidor solo devuelve pacientes asociados al tutor autenticado.
- La vista actual permite consultar mascotas, alergias, historial de atenciones, medicina preventiva y recetas. También muestra citas y solicitudes.
- El tutor puede pedir una hora indicando mascota, fecha/hora y motivo. Se registra con estado `SOLICITADA`; la clínica debe confirmarla. No es una reserva automática de cupos disponibles.
- La vista previa local usa datos ficticios y no guarda solicitudes.
- El envío real del código por SMTP todavía debe configurarse y probarse.

### Datos expuestos por la API

Las respuestas de mascotas, detalle clínico y citas se limitaron a los campos que el portal utiliza. El detalle ya no incluye notas del paciente, campos subjetivos ni mediciones objetivas que no se muestran; tampoco se envían campos internos o auxiliares de recetas, preventiva o citas. Esta lista de campos debe revisarse si se agregan nuevas funciones a la interfaz.

## Señales de usuarios consultadas

Consulta exploratoria de comentarios públicos indexados el 2026-12-02. La muestra es pequeña, mayoritariamente en inglés y no representa a tutores chilenos. Reddit bloqueó la lectura automatizada directa de los hilos; se contrastaron resultados públicos indexados, por lo que estos puntos son señales para validar, no requisitos demostrados.

- En [r/Pets: “How do you all keep track of your pets' vaccines & vet visits?”](https://www.reddit.com/r/Pets/comments/1nlc4zm/how_do_you_all_keep_track_of_your_pets_vaccines/) se mencionan dificultades para ordenar vacunas, medicamentos, visitas y documentos. Algunas respuestas valoran el portal de su veterinaria o sus avisos.
- En [r/VetTech: “Do existing systems really help with client communication?”](https://www.reddit.com/r/VetTech/comments/1nal7zi/do_existing_systems_really_help_with_client/) aparecen opiniones mixtas: algunas personas consideran que las apps son utilizables; otra comenta que los recordatorios de vacunas pueden ser incorrectos o confusos.
- En [r/Veterinary: “App for clients”](https://www.reddit.com/r/Veterinary/comments/dzoexl/app_for_clients/) una clínica móvil buscaba facilitar el acceso de clientes a sus registros. En las respuestas también surgió preocupación por la privacidad de la ficha.
- En [r/dogs: “Vet won't provide my pet's records when I request them”](https://www.reddit.com/r/dogs/comments/vwewcr/vet_wont_provide_my_pets_records_when_i_request/) se describe una demora para obtener antecedentes necesarios para un trámite de seguro.

## Alcance propuesto para el piloto

### Mantener y mejorar

1. **Acceso simple desde la web responsive:** no exigir instalar una app nativa al tutor.
2. **Resumen por mascota:** identificar con claridad qué mascota se está consultando y mostrar solo datos útiles aprobados por la clínica.
3. **Consulta de información clínica:** historial, preventiva y recetas en modo lectura, con fechas y profesional cuando esté disponible. La ficha de la clínica sigue siendo la fuente de verdad.
4. **Solicitudes de hora transparentes:** conservar el flujo actual y distinguir siempre entre solicitud recibida y hora confirmada.
5. **Acceso a documentos:** validar con los tutores si descargar/compartir recetas o registros es prioritario. Si se implementa, permitir obtener solo documentos autorizados de sus mascotas.
6. **Recordatorios opcionales:** evaluar avisos de citas o preventiva únicamente con fechas confirmadas por la clínica, consentimiento explícito y una forma sencilla de desactivarlos. No enviar marketing ni duplicar avisos ya configurados por la clínica.

### Dejar para después de validar

- Compartir temporalmente información con familiares, cuidadores, peluquerías u otras clínicas.
- Registrar una nota o foto del tutor para preparar una consulta.
- Reserva automática con disponibilidad en tiempo real.
- Chat o mensajería continua con la clínica.

Estas funciones pueden exigir controles de acceso, disponibilidad operativa o trabajo adicional para el equipo; no se incluyen en el primer alcance sin comprobar que los tutores y la clínica las necesitan.

## Límites de producto y privacidad

- El piloto puede posponer cobros, planes y administración multi-clínica de un SaaS; eso **no** significa quitar el acceso autenticado del portal. Mantener el código de un solo uso y la autorización por tutor.
- No mostrar notas internas ni campos clínicos que la clínica no haya aprobado expresamente para tutores.
- No permitir editar ni borrar registros clínicos desde el portal.
- No generar diagnósticos, dosis ni recomendaciones terapéuticas.
- No presentar el portal como canal de urgencias ni prometer tiempos de respuesta.
- No usar notificaciones por defecto para publicidad ni enviar recordatorios cuya fecha/origen no se pueda explicar.
- Si se publica bajo el dominio, el cliente debe comunicarse con la API mediante HTTPS. Nunca conectar el navegador directamente a la base ni exponer el PC local a Internet.

## Validación antes de ampliar

Conversar con los primeros tutores y personal de la clínica usando tareas concretas:

- ¿Qué dato o documento necesitas encontrar después de una atención y dónde lo buscas hoy?
- ¿Qué aviso te sirve, con cuánta anticipación y por qué canal? ¿Cuáles serían molestos?
- ¿Necesitas descargar o compartir un registro? ¿Con quién y para qué?
- ¿Qué información no esperarías ver en el portal?
- ¿La solicitud de hora pendiente de confirmación queda suficientemente clara?

Registrar respuestas como observaciones, separadas de decisiones de producto. No interpretar una opinión aislada como una necesidad general.

## Criterios para el piloto

1. El tutor entra solo con el correo registrado y ve únicamente las mascotas asociadas a su cuenta.
2. La API entrega solamente los campos clínicos aprobados para el portal; los datos de vista previa siguen siendo ficticios.
3. Las solicitudes aparecen como pendientes hasta que la clínica las confirme.
4. Si se habilitan recordatorios, requieren consentimiento, usan datos confirmados y se pueden desactivar.
5. El flujo funciona en navegador móvil y escritorio y presenta claramente estados de carga, vacío y error.
6. El acceso real por correo funciona con SMTP configurado; el modo de desarrollo por consola no se usa en producción.

## Decisiones aún abiertas

- Qué documentos se podrán descargar y si requieren autorización de la clínica.
- Qué tipos de recordatorio y canales se ofrecerán, si los primeros usuarios confirman que los quieren.
- Si se permitirá compartir información con terceros y con qué vencimiento/permisos.
- Dónde se alojarán la API y los datos para que el portal funcione fuera de la red local.
