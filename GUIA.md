# Quant Maintenance - Toledo · Instalación paso a paso (Fase 1)

Réplica de la app de Olvega (v1.7.2) adaptada a Toledo. Tiempo estimado: 45 min.
Necesario: un PC con Chrome o Edge, la cuenta de GitHub **MantToledo** y una cuenta de Google de empresa (para Firebase).

| Parte | Dónde vive |
|---|---|
| La aplicación (pantallas, PDF) | GitHub Pages · `https://manttoledo.github.io/quant-maintenance-toledo/` |
| Usuarios, solicitudes, partes, plan | Firebase **nuevo** `quant-maintenance-toledo` (separado de Olvega) |

Diferencias con Olvega en esta versión: icono con «TOLEDO» en rojo debajo del logo, solo logo Quant en los PDF, listas de material de Toledo (SETUP REV16, incluye CALIDAD), 5S oculto, registro diario de Olvega oculto (en la fase 3 se añaden los check lists Bactofugadora y Soplante).

---

## PASO 1 · Crear el repositorio en GitHub

1. https://github.com → entrar con **MantToledo** (la misma cuenta de `contadores-toledo`).
   - Es un repositorio **nuevo**: no subir estos archivos a `contadores-toledo`, que es otra app.
2. Arriba a la derecha **`+`** → **New repository**.
3. **Repository name:** `quant-maintenance-toledo` · **Description:** `Quant Maintenance - Toledo` · **Public** · marcar **Add a README file**.
4. **Create repository**.

## PASO 2 · Subir los archivos

1. Descomprimir `quant-maintenance-toledo.zip` en el PC.
2. En el repositorio: **Add file → Upload files**.
3. Abrir la carpeta descomprimida `quant-maintenance-toledo`, seleccionar **todo su contenido** (carpetas `css`, `img`, `js`, `lib` y archivos `index.html`, `manifest.json`, `firestore.rules`, `GUIA.md`, `README.md`) y arrastrarlo. Se debe ver `js/app.js`, `lib/firebase.js`…
4. **Commit changes** con el texto `Toledo 1.0.0`.

## PASO 3 · Activar GitHub Pages

1. **Settings → Pages**.
2. **Source:** `Deploy from a branch` · **Branch:** `main` · `/ (root)` → **Save**.
3. A los 1–3 min aparece **Your site is live at** `https://manttoledo.github.io/quant-maintenance-toledo/`.
4. Abrirla: sale el aviso "La aplicación aún no está conectada a Firebase". **Probar en modo demostración** ya funciona (`supervisor` / `demo`).

## PASO 4 · Crear el proyecto Firebase (nuevo, solo Toledo)

> No use el proyecto Firebase de **contadores-toledo**: en el paso 6 se sustituyen las reglas de Firestore y la app de contadores dejaría de funcionar.


1. https://console.firebase.google.com (cuenta de Google de empresa) → **Crear un proyecto**.
2. Nombre: `quant-maintenance-toledo` → Google Analytics desactivado → **Crear proyecto**.
   - Si Firebase añade un sufijo al ID (ej. `quant-maintenance-toledo-1a2b3`), **anótelo**: hay que ponerlo en las macros de las Excel (fases 2–4).
3. Icono **`</>`** (Web) → apodo `Quant Maintenance - Toledo` → sin Hosting → **Registrar app**.
4. Copiar a un bloc de notas el bloque `firebaseConfig` (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId).

## PASO 5 · Activar el inicio de sesión

1. **Build → Authentication → Comenzar**.
2. **Sign-in method → Correo electrónico/contraseña** → activar el primer interruptor → **Guardar**.
3. **Settings → Dominios autorizados → Agregar dominio** → `manttoledo.github.io`.

## PASO 6 · Crear Firestore y pegar las reglas

1. **Firestore Database → Crear base de datos** → ubicación `eur3 (europe-west)` → **modo de producción** → **Crear**.
2. Pestaña **Reglas**: borrar todo, pegar el contenido completo de `firestore.rules` → **Publicar**.

## PASO 7 · Conectar la app con Firebase

1. En GitHub: `js` → `config.js` → lápiz (**Edit this file**).
2. Sustituir cada `"PEGAR_AQUI"` por el valor del paso 4 (mantener comillas y comas). **No** cambiar `DOMINIO_USUARIOS = 'toledo-quant.app'`.
3. **Commit changes**. Esperar 1–2 min y recargar la app (Ctrl+F5).

## PASO 8 · Crear el primer supervisor

En la pantalla de entrada: **Configuración inicial → Crear primer supervisor** → nombre, usuario (ej. `rsouza`), contraseña (mín. 6) → **Crear y entrar**. Solo se puede hacer una vez.

## PASO 9 · Dar de alta a los técnicos

**Más → Usuarios → Añadir técnico o supervisor.**

Nombres que figuran como SOLICITANTE en la Excel de solicitudes (propuesta; revise antes de crearlos):

| SOLICITANTE en la Excel | Nombre en la app (propuesta) | Usuario propuesto |
|---|---|---|
| CAMILO | Camilo + apellido | `camilo…` |
| DAVID | David + apellido | `david…` |
| JUAN CARLOS | Juan Carlos + apellido | `jcarlos…` |

- Al importar una solicitud de la app, la Excel usa el **nombre** del técnico como SOLICITANTE; si no existe en la lista lo añade. Para que coincida con el histórico, conviene que el nombre empiece igual que en la Excel.
- En **Código Máximo** de cada usuario ponga su usuario de Máximo (necesario para el plan semanal de la fase 4).
- En **Destino de los envíos** ponga el correo y WhatsApp del supervisor y el correo de soporte.

Contraseña olvidada: Firebase → Authentication → Usuarios → buscar `usuario@toledo-quant.app` → **Eliminar cuenta** → volver a crearlo en la app con el mismo usuario.

## PASO 10 · Instalar en los móviles

- **Android (Chrome):** abrir la dirección → ⋮ → **Instalar aplicación**.
- **iPhone (Safari):** **Compartir → Añadir a pantalla de inicio**.

El icono de Toledo lleva «TOLEDO» en rojo debajo del logo; el de Olvega, no.

## Comprobación de la fase 1

- Entrar como supervisor: Inicio muestra RCA, Material, Parte de turno, Supervisor.
- Supervisor muestra: Solicitudes de los técnicos, RCA, Planificar Partes, Cierre de semana.
- Material → nueva solicitud: los centros de coste empiezan por `LT-` / `LG-` (Toledo).

## Fases siguientes

2. Excel SOLICITUDES TOLEDO REV17 (fusión REV1 + REV16) con los botones de la app.
3. Registro diario: check list Bactofugadora y Soplante (app + 2 Excel con importación y PDF).
4. Seguimiento Programación - TOLEDO (Excel + Planificar Partes + Cierre de semana).
5. Paquete completo de instalación.
