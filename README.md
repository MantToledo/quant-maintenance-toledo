# Quant Maintenance - Toledo

Aplicación web (PWA) de mantenimiento de la planta de Toledo (réplica de Quant Maintenance - Olvega v1.7.2):

- **RCA**: análisis de causa raíz con PDF.
- **Material**: solicitud de material con fotos, enlazada con la Excel SOLICITUDES TOLEDO.
- **Parte de turno**: planificado por el supervisor, PDF para firmar; Cierre de semana con el plan de Máximo.
- 5S y registro diario de Olvega desactivados (constantes `MOD_5S` y `MOD_REGISTRO_OLVEGA` en `js/app.js`).

Instalación: ver [GUIA.md](GUIA.md). Prueba sin Firebase: añadir `?demo=1` a la dirección.
