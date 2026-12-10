# Actualizar Toledo a v1.0.7 · Permisos de Trabajo TGT
1. GitHub (MantToledo / quant-maintenance-toledo) → Add file → Upload files → arrastrar index.html, firestore.rules y las carpetas js, css, docs, lib, permisos e img → Commit changes. (js/config.js no va incluido: no se toca.)
2. Firebase (quant-maintenance-toledo) → Firestore Database → Reglas → borrar todo → pegar firestore.rules → Publicar. OBLIGATORIO: sin esta regla no se pueden guardar los permisos (colección permisos).
3. Esperar 1-2 min. Móvil: cerrar y abrir la app → Más → versión 1.0.7. En la portada aparece «Permisos de Trabajo».
4. Prueba: técnico → Permisos de Trabajo → Trabajos en caliente → rellenar → Generar PDF de inicio → enviar. Mis permisos abiertos → abrirlo → apartado 5 → PDF de finalización. Supervisor → Permisos de trabajo → Ver.
