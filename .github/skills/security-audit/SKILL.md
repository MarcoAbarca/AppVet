---
name: security-audit
description: Usar para revisar defensivamente autenticación, autorización, validación, privacidad, secretos y exposición de datos en AppVet.
---

# Auditoría de seguridad

- Limita el trabajo a una revisión defensiva de la aplicación local; no sondees sistemas externos ni expongas datos clínicos reales.
- Lee las notas de seguridad de `README.md` y `GESTION_PROYECTO.md` antes de evaluar el estado de preparación.
- Revisa por separado autenticación y autorización por rol. El proyecto advierte que el selector de perfiles no autentica a cada persona y que la app no está lista para publicarse.
- Comprueba middleware y permisos en rutas, validación en servidor, consultas SQL parametrizadas, carga de archivos y acceso a datos de tutores/pacientes.
- Verifica que los secretos no aparezcan en el control de versiones ni en logs; documenta configuración mediante `server/.env.example`, nunca con credenciales reales.
- Evita filtrar datos personales o clínicos en errores, logs, reportes, URL o datos de prueba.
- Trata la vista previa del portal como demostración ficticia; no debilites la validación de sesiones reales ni agregues bypasses de autenticación.
- Informa los hallazgos con archivos afectados, impacto práctico y una corrección defensiva mínima. No afirmes garantías que las pruebas no demuestren.
