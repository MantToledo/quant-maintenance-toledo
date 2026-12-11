# Actualizar Toledo a v1.0.8 · Almacén (incluye también Permisos de Trabajo)
Paquete acumulado: sirve aunque no se haya subido la versión anterior.
1. GitHub (MantToledo / quant-maintenance-toledo) → subir index.html, firestore.rules y las carpetas js, css, img, lib, permisos y docs (o los 4 lotes por separado). js/config.js no va incluido.
2. Firebase (quant-maintenance-toledo) → Firestore Database → Reglas → borrar todo → pegar firestore.rules → Publicar. OBLIGATORIO (colecciones almacen, almacenValor, almacenMov y permisos).
3. Esperar 1-2 min. Móvil: cerrar y abrir la app → Más → versión 1.0.8. En la portada aparece «Almacén».
4. Supervisor: Almacén → Registro nuevo → Importar desde Excel → elegir la plantilla rellenada. Después: Etiquetas QR → imprimir y pegar en las gavetas.
5. Prueba técnico: Almacén → Movimiento → Escanear QR → OT y equipo → Guardar.
